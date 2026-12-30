// This standalone suite never uses an existing cluster or external network.
import {start} from '../tests/helpers/open-api.mjs';
import {randomUUID,randomBytes} from 'node:crypto';
import {createServer} from 'node:net';
import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {execFileSync} from 'node:child_process';
import {mkdtempSync,rmSync,readFileSync,existsSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {createReplica} from '../src/platform/database/postgres-ledger.js';
import {createStore} from '../src/ledger-store.js';
import projection from '../src/ledger-projection.js';
const {Pool}=createRequire(import.meta.url)('pg');

test('D09 isolated PostgreSQL replica and SQLite parity',async t=>{
  const dir=mkdtempSync('/tmp/xerp-pg-'),data=join(dir,'cluster');
  const host='127.0.0.1',probe=createServer();
  await new Promise((resolve,reject)=>probe.on('error',reject).listen(0,host,resolve));
  const port=probe.address().port;
  await new Promise(resolve=>probe.close(resolve));
  const passwords={owner:randomBytes(32).toString('hex')};
  writeFileSync(join(dir,'pw'),passwords.owner+'\n',{mode:0o600});
  const run=(name,...args)=>execFileSync(join(process.env.XERP_PG_BIN,name),args,{
    env:{PATH:process.env.PATH,LANG:'C'},encoding:'utf8',timeout:30000});
  const pools=[];
  let started=false;
  t.after(async()=>{
    await Promise.all(pools.map(pool=>pool.end()));
    if(started)run('pg_ctl','stop','-w','-m','fast','-D',data);
    if(!started&&existsSync(join(dir,'pg.log')))t.diagnostic(readFileSync(join(dir,'pg.log'),'utf8'));
    rmSync(dir,{recursive:true,force:true});
  });
  run('initdb','-U','owner','-A','scram-sha-256','--pwfile',join(dir,'pw'),'--no-locale','-E','UTF8','-D',data);
  function boot(){
    run('pg_ctl','start','-D',data,'-w','-l',join(dir,'pg.log'),'-o',
      `-k '' -p ${port} -h ${host}`);
    started=true;
  }
  boot();
  function connect(user,database){
    const pool=new Pool({host,user,database,port,password:passwords[user],ssl:false,max:5,connectionTimeoutMillis:5000});
    pools.push(pool);
    return pool;
  }
  const root=connect('owner','postgres');
  t.diagnostic((await root.query('SELECT version()')).rows[0].version);
  for(const name of ['company_a','company_b']){
    passwords[name]=randomBytes(32).toString('hex');
    await root.query('CREATE ROLE '+name+` LOGIN PASSWORD '${passwords[name]}'`);
    await root.query('CREATE DATABASE '+name+' OWNER '+name);
    await root.query('REVOKE CONNECT ON DATABASE '+name+' FROM PUBLIC');
  }
  await assert.rejects(connect('company_b','company_a').query('SELECT 1'),{code:'42501'});
  const pool=connect('company_a','company_a');
  await assert.rejects(createReplica(pool,'company_b').install(),/mismatch/);
  const a=createReplica(pool,'company_a'),b=createReplica(connect('company_b','company_b'),'company_b');
  await Promise.all([a.install(),a.install(),b.install()]);
  const db=new DatabaseSync(':memory:');
  t.after(()=>db.close());
  db.exec('CREATE TABLE docs(col TEXT,id TEXT PRIMARY KEY,data TEXT)');
  projection.install(db,createStore(db).tx);
  const save=v=>db.prepare("INSERT INTO docs VALUES('glVouchers',?,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data")
    .run(v.id,JSON.stringify(v));
  const voucher=(id,n)=>({id,no:'JV-'+id,version:3,status:'posted',date:'2026-12-28',currency:'CNY',
    bookId:'book',periodId:'dec',lines:[
      {id:'d',subjectCode:'1001',debitCents:n,creditCents:0,aux:{department:'装配'}},
      {id:'c',subjectCode:'4001',debitCents:0,creditCents:n}]});
  const first=voucher('v1',12345),second=voucher('v2',Number.MAX_SAFE_INTEGER);
  save(first);save(second);
  const runs=await Promise.all(Array.from({length:20},()=>a.importBatch([first,second])));
  assert.equal(runs.filter(n=>n===2).length,1);
  assert.equal(runs.filter(n=>n===0).length,19);
  assert.equal(await b.importBatch([voucher('v1',99)]),1);
  assert.equal((await b.entries('book')).items[0].debit_minor,99);
  assert.equal((await a.entries('book')).items[0].debit_minor,12345);
  const parity=async options=>assert.deepEqual(await a.entries('book',options),projection.entries(db,'book',options));
  await parity({});
  await parity({limit:1});
  await parity({after:JSON.parse((await a.entries('book',{limit:1})).nextCursor),limit:2});
  await parity({subject:'4001',from:'2026-12-28',to:'2026-12-28',offset:1});
  await parity({subject:"' OR 1=1 --"});
  assert.deepEqual((await a.entries('other')).items,[]);
  await assert.rejects(a.importBatch([voucher('v1',12346)]),/conflicting/);
  const broken=voucher('z',1);
  broken.lines[1].id='d';
  await assert.rejects(a.importBatch([voucher('temp',50),broken]),{code:'23505'});
  assert.equal((await pool.query('SELECT count(*) n FROM xerp.vouchers')).rows[0].n,'2');
  await parity({});
  const invalid=voucher('invalid',31);
  invalid.lines[0].debitCents++;
  assert.throws(()=>a.importBatch([invalid]),/balance/);
  const unposted={...first,version:4,status:'draft'};
  save(unposted);
  await a.importBatch([unposted]);
  await assert.rejects(a.importBatch([first]),/Stale/);
  await parity({});
  await Promise.all(pools.splice(0).map(pool=>pool.end()));
  run('pg_ctl','stop','-w','-m','fast','-D',data);
  started=false;
  boot();
  const again=createReplica(connect('company_a','company_a'),'company_a');
  await again.install();
  assert.deepEqual(await again.entries('book'),projection.entries(db,'book'));
  assert.equal(await again.importBatch([second,unposted]),0);

  // Verify the public HTTP API's real voucher shape, including generated fields and audit metadata.
  const h=await start('server',{env:{XERP_GL_PROJECTION:'1'}});
  t.after(()=>h.close());
  const write=(url,body)=>h.ok('POST',url,{...body,idempotencyKey:randomUUID()});
  await h.ok('PUT','/api/settings',{modules:['inventory','products','finance']});
  const date='2026-12-01';
  const book=await write('/api/accounting/books',{code:'pg',name:'隔离比对',startDate:date,independentReview:false});
  const path='/api/accounting/books/'+book.id;
  await write(path+'/periods',{start:date,end:'2026-12-31'});
  let v=await write(path+'/vouchers',{date,lines:first.lines});
  for(const action of ['approve','post','unpost']){
    v=await write('/api/accounting/vouchers/'+v.id+'/actions/'+action,{version:v.version});
    assert.equal(await again.importBatch([v]),1);
    const page=await again.entries(book.id);
    assert.deepEqual(page,await h.ok('GET',path+'/entries'));
    assert.equal(page.items.length,action==='post'?2:0);
  }
});

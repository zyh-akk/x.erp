import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {once} from 'node:events';
import {copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {backup, DatabaseSync} from 'node:sqlite';
import {pathToFileURL} from 'node:url';
import {extractCommitSrc} from './helpers/legacy-source.mjs';
import {start} from './helpers/open-api.mjs';

const date='2025-12-01', amount=12345;
const projection={XERP_GL_PROJECTION:'1'};
const key=body=>({...body,idempotencyKey:randomUUID()});

function sandbox(t){
  const folder=mkdtempSync(join(tmpdir(),'xerp-recovery-'));
  let server;
  t.after(async()=>{
    if(server && server.child.exitCode===null && !server.child.signalCode)await server.close(false);
    rmSync(folder,{recursive:true,force:true});
  });
  return {folder,async boot(dir,env,launch=start){
    server=await launch('server',{dir,env});
    return server;
  }};
}

async function approve(h){
  await h.ok('PUT','/api/settings',{modules:['inventory','products','finance']});
  const write=(url,body)=>h.ok('POST',url,key(body));
  const book=await write('/api/accounting/books',{name:'中断恢复',code:'recovery',startDate:date,independentReview:false});
  const root='/api/accounting/books/'+book.id;
  await write(root+'/periods',{start:date,end:'2025-12-31'});
  const v=await write(root+'/vouchers',{kind:'opening',date,lines:[
    {subjectCode:'1002',debitCents:amount},{subjectCode:'4001',creditCents:amount}
  ]});
  const actions='/api/accounting/vouchers/'+v.id+'/actions/';
  const approved=await write(actions+'approve',{version:v.version});
  return {root,id:v.id,url:actions+'post',command:key({version:approved.version})};
}

function inspect(dir,id,posted,migrated=true){
  const db=new DatabaseSync(join(dir,'erp.db'),{readOnly:true});
  try{
    assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check,'ok');
    assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[]);
    const rows=db.prepare("SELECT data FROM docs WHERE col='glVouchers'").all();
    assert.equal(rows.length,1);
    const v=JSON.parse(rows[0].data);
    assert.equal(v.id,id);
    assert.equal(v.status,posted?'posted':'approved');
    assert.equal(db.prepare(`SELECT count(*) n FROM docs WHERE col='gapRequests'
      AND data->>'$.result.id'=? AND data->>'$.result.status'='posted'`).get(id).n,Number(posted));
    assert.equal(db.prepare("SELECT count(*) n FROM sqlite_master WHERE name='gl_entry_projection'").get().n,Number(migrated));
    if(migrated){
      assert.equal(db.prepare("SELECT count(*) n FROM erp_schema_migrations WHERE version='ledger.entries.v1'").get().n,1);
      const lines=db.prepare('SELECT voucher_id,subject_code,debit_minor,credit_minor FROM gl_entry_projection ORDER BY ordinal').all();
      assert.deepEqual(lines.map(r=>Object.values(r)),posted?[[id,'1002',amount,0],[id,'4001',0,amount]]:[]);
    }
    return v;
  }finally{db.close();}
}

async function reports(h,root,legacy=false){
  const report=await h.ok('GET',root+'/report');
  const statements=await h.ok('GET',root+'/statements?from=2025-12-01&to=2025-12-31');
  assert.equal(report.debitCents,amount);
  assert.equal(report.creditCents,amount);
  assert.equal(report.trialBalanceCents,0);
  assert.equal(statements.balance.totalAssetsCents,amount);
  assert.equal(statements.balance.totalEquityCents,amount);
  assert.equal(statements.cashflow.endingCashCents,amount);
  // The old release misclassified opening cash. Preserve the ledger, verify the correction.
  assert.equal(statements.cashflow.openingCashCents,legacy?0:amount);
  assert.equal(statements.cashflow.netCashIncreaseCents,legacy?amount:0);
  if(!legacy)assert.equal((await h.ok('GET',root+'/projection/check')).ok,true);
  return {report,statements};
}

for(const timing of ['before','after'])test('K18 • SIGKILL '+timing+' posting COMMIT, recover and replay once',async t=>{
  const {folder,boot}=sandbox(t),dir=join(folder,'data');
  const fault=join(folder,'interrupt.cjs');
  // Inject only in this test's child process. Target the transaction that first
  // sees the posted lines. No timeout race and no fault hook in shipped code.
  writeFileSync(fault,`
    const {DatabaseSync}=require('node:sqlite');
    const exec=DatabaseSync.prototype.exec;
    DatabaseSync.prototype.exec=function(sql,...rest){
      if(sql==='COMMIT' && this.prepare("SELECT 1 FROM sqlite_master WHERE name='gl_entry_projection'").get()
        && this.prepare("SELECT count(*) n FROM gl_entry_projection").get().n===2){
        if(process.env.INTERRUPT_POINT==='after')exec.call(this,sql,...rest);
        process.kill(process.pid,'SIGKILL');
      }
      return exec.call(this,sql,...rest);
    };
  `);
  const h=await boot(dir,{...projection,NODE_OPTIONS:'--require '+JSON.stringify(fault),INTERRUPT_POINT:timing});
  const {root,id,url,command}=await approve(h);
  const exited=once(h.child,'exit');
  await assert.rejects(h.ok('POST',url,command),/fetch failed/);
  const [,signal]=await exited;
  assert.equal(signal,'SIGKILL');
  inspect(dir,id,timing==='after');
  const recovered=await boot(dir,projection);
  const saved=await recovered.ok('POST',url,command);
  assert.equal(saved.id,id);
  assert.equal(saved.status,'posted');
  assert.deepEqual(await recovered.ok('POST',url,command),saved);
  assert.equal((await recovered.admin('POST',url,{...command,version:command.version+1})).status,409);
  await reports(recovered,root);
  await recovered.close(false);
  assert.deepEqual(inspect(dir,id,true),saved);
});

test('K19 • fb47dc6 SQLite backup, live upgrade, cold rollback and second upgrade',async t=>{
  const {folder,boot}=sandbox(t);
  const old=join(folder,'old'),dir=join(folder,'data'),restored=join(folder,'restored');
  mkdirSync(join(old,'tests','helpers'),{recursive:true});
  extractCommitSrc('fb47dc6',old);
  const helper=join(old,'tests','helpers','open-api.mjs');
  copyFileSync(new URL('./helpers/open-api.mjs',import.meta.url),helper);
  const legacy=(await import(pathToFileURL(helper))).start;
  const first=await boot(dir,{},legacy);
  const {root,id,url,command}=await approve(first);
  await first.ok('POST',url,command);
  const before=await reports(first,root,true);
  const original=inspect(dir,id,true,false);
  mkdirSync(restored);
  const db=new DatabaseSync(join(dir,'erp.db'),{readOnly:true});
  try{await backup(db,join(folder,'snapshot.db'));}finally{db.close();}
  await first.close(false);
  async function upgrade(path){
    const next=await boot(path,projection);
    const after=await reports(next,root);
    assert.deepEqual(after.report,before.report);
    await next.close(false);
    assert.deepEqual(inspect(path,id,true),original);
    return after;
  }
  const upgraded=await upgrade(dir);
  copyFileSync(join(folder,'snapshot.db'),join(restored,'erp.db'));
  const rollback=await boot(restored,{},legacy);
  assert.deepEqual(await reports(rollback,root,true),before);
  await rollback.close(false);
  assert.deepEqual(inspect(restored,id,true,false),original);
  assert.deepEqual(await upgrade(restored),upgraded);
});

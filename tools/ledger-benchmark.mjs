// Node 24. No caller-supplied path: this benchmark never opens an application DB.
import {DatabaseSync} from 'node:sqlite';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {install,entries,verify} from '../src/ledger-projection.js';

const count=process.argv.includes('--large')?500000:10000;
const dir=mkdtempSync(join(tmpdir(),'ledger-benchmark-'));
const file=join(dir,'temporary.db');
const db=new DatabaseSync(file),writer=new DatabaseSync(file);
function tx(fn){
  db.exec('BEGIN IMMEDIATE');
  try{const v=fn();db.exec('COMMIT');return v;}
  catch(e){db.exec('ROLLBACK');throw e;}
}
const elapsed=start=>Math.round((performance.now()-start)*1000)/1000;
try{
  db.exec('PRAGMA journal_mode=WAL; CREATE TABLE docs(col TEXT,id TEXT,data TEXT,PRIMARY KEY(col,id))');
  const insert=db.prepare("INSERT INTO docs VALUES('glVouchers',?,?)");
  tx(()=>{
    for(let i=0;i<count;i++){
      const id=String(i).padStart(7,'0');
      insert.run(id,JSON.stringify({id,bookId:'b',periodId:'p',date:'2025-12-01',no:id,version:1,currency:'CNY',status:'posted',
        lines:[{subjectCode:'1001',debitCents:100,creditCents:0},{subjectCode:'4001',debitCents:0,creditCents:100}]}));
    }
  });
  const start=performance.now();
  let batches=0;
  install(db,tx,{onBatch:()=>batches++});
  const migrateMs=elapsed(start);
  assert.equal(verify(db).ok,true);
  assert.equal(batches,Math.ceil(count/250));
  const durations=[];
  let debit=0,credit=0,after=null;
  for(let offset=0;offset<count*2;offset+=100){
    const t=performance.now(),page=entries(db,'b',{after,limit:100});
    assert.equal(page.items[0].voucher_id,String(offset/2).padStart(7,'0'));
    after=JSON.parse(page.nextCursor);
    durations.push(elapsed(t));
    assert.equal(page.items.length,100);
    for(const row of page.items){debit+=row.debit_minor;credit+=row.credit_minor;}
  }
  assert.equal(debit,count*100);
  assert.equal(credit,debit);
  durations.sort((a,b)=>a-b);
  const percentile=p=>durations[Math.ceil(p*durations.length)-1];
  db.exec('BEGIN IMMEDIATE');
  writer.exec('PRAGMA busy_timeout=40');
  const before=performance.now();
  assert.throws(()=>writer.exec('BEGIN IMMEDIATE'),/locked/);
  const blockedWriterMs=elapsed(before);
  db.exec('ROLLBACK');
  writer.exec('BEGIN IMMEDIATE;ROLLBACK');
  console.log(JSON.stringify({rows:count*2,batches,migrateMs,read100Ms:{p50:percentile(.5),p95:percentile(.95),p99:percentile(.99)},
    peakRssKiB:process.resourceUsage().maxRSS,blockedWriterMs,debit,credit}));
}finally{writer.close();db.close();rmSync(dir,{recursive:true,force:true});}

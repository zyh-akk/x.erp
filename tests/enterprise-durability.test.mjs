import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {install,verify,installEvents,drain} from '../src/ledger-projection.js';

function fixture(t){
  const db=new DatabaseSync(':memory:');
  t.after(()=>db.close());
  db.exec('CREATE TABLE docs(col TEXT,id TEXT,data TEXT,PRIMARY KEY(col,id))');
  function tx(fn){
    db.exec('BEGIN IMMEDIATE');
    try{
      const result=fn();
      db.exec('COMMIT');
      return result;
    }catch(e){db.exec('ROLLBACK');throw e;}
  }
  const add=(col,body)=>db.prepare('INSERT INTO docs VALUES(?,?,?)').run(col,body.id,JSON.stringify(body));
  return {db,tx,add};
}
test('D02 • interrupted migration resumes at the last committed voucher; earlier inserts are not lost',t=>{
  const {db,tx,add}=fixture(t);
  function seed(id){
    add('glVouchers',{id,bookId:'b',periodId:'p',date:'2026-01-01',no:id,version:1,currency:'CNY',status:'posted',
      lines:[{subjectCode:'1001',debitCents:100,creditCents:0},{subjectCode:'4001',debitCents:0,creditCents:100}]});
  }
  for(const id of ['b','c','d'])seed(id);
  assert.throws(()=>install(db,tx,{size:1,onBatch(){throw Error('stop');}}),/stop/);
  assert.equal(db.prepare('SELECT last_id FROM erp_backfill').get().last_id,'b');
  seed('a');
  const resumed=[];
  install(db,tx,{size:1,onBatch:id=>resumed.push(id)});
  assert.deepEqual(resumed,['c','d']);
  assert.equal(verify(db).ok,true);
  assert.equal(db.prepare('SELECT count(*) AS n FROM gl_entry_projection').get().n,8);
  db.exec("UPDATE erp_schema_migrations SET checksum='changed'");
  assert.throws(()=>install(db,tx),/checksum/);
});
test('D03 • enqueue rolls back, consumer stops at failed sequence, honours delay and replays without regression',t=>{
  const {db,tx,add}=fixture(t);
  install(db,tx);
  const emit=n=>add('glEvents',{id:'id'+n,sourceKey:'sale:1',revision:n,hash:'v'+n,snapshot:{active:n===1}});
  emit(1);
  installEvents(db,tx);
  installEvents(db,tx);
  assert.throws(()=>tx(()=>{emit(2);throw Error('rollback');}),/rollback/);
  assert.equal(db.prepare('SELECT count(*) n FROM erp_outbox').get().n,1);
  emit(2);
  db.exec("CREATE TRIGGER fault BEFORE INSERT ON erp_consumed BEGIN SELECT RAISE(ABORT,'stop'); END");
  const failed=drain(db,tx,{now:1});
  assert.equal(failed.attempts,1);
  assert.equal(failed.processed,0);
  assert.equal(db.prepare('SELECT count(*) n FROM erp_source_head').get().n,0);
  db.exec('DROP TRIGGER fault');
  assert.equal(drain(db,tx,{now:1000}).processed,0);
  assert.equal(drain(db,tx,{now:1001}).processed,2);
  assert.equal(drain(db,tx).processed,0);
  db.exec("DELETE FROM erp_consumed WHERE event_id='id1'");
  assert.equal(drain(db,tx).processed,1);
  const head=db.prepare('SELECT * FROM erp_source_head').get();
  assert.equal(head.revision,2);
  assert.equal(head.active,0);
  db.exec('DELETE FROM docs');
  for(const table of ['erp_consumed','erp_outbox','erp_source_head'])
    assert.equal(db.prepare('SELECT count(*) n FROM '+table).get().n,0);
});

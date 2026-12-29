import {createStore} from '../src/ledger-store.js';
import {DatabaseSync} from 'node:sqlite';
import assert from 'node:assert/strict';
import test from 'node:test';
test('D01 transaction boundaries and ledger isolation',t=>{
  function company(){
    const db=new DatabaseSync(':memory:');
    t.after(()=>db.close());
    db.exec('CREATE TABLE docs(col TEXT,id TEXT,data TEXT,PRIMARY KEY(col,id))');
    return {...createStore(db),add:id=>db.prepare('INSERT INTO docs VALUES(?,?,?)').run('x',String(id),JSON.stringify({id}))};
  }
  const a=company(),b=company();
  a.tx(()=>{a.add(1);a.add(2);});
  assert.throws(()=>a.tx(()=>{a.add(3);a.add(1);}),/UNIQUE/);
  assert.throws(()=>a.tx(()=>{a.add(4);return Promise.resolve();}),/Async/);
  assert.throws(()=>a.tx(async()=>a.add(5)),/synchronous/);
  assert.throws(()=>a.tx(()=>{a.add(6);a.tx(()=>a.add(7));}),/transaction/);
  assert.deepEqual(a.list('x'),[{id:2},{id:1}]);
  assert.equal(b.get('x',1),null);
  assert.deepEqual(a.tx(()=>a.get('x',1)),{id:1});
});

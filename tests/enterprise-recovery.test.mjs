import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { start } from './helpers/open-api.mjs';

test('S0 • posted journal, period and control totals survive restore and process restart', async t => {
  let h = await start();
  t.after(() => h.close());
  await h.ok('PUT','/api/settings',{modules:['inventory','products','finance']});
  const post = (path, data) => h.ok('POST', '/api/accounting/'+path, {idempotencyKey:randomUUID(), ...data});
  const date = '2025-01-01';
  const book = await post('books',{name:'恢复测试',code:'restore',startDate:date,independentReview:false});
  const root = 'books/'+book.id;
  const period = await post(root+'/periods',{start:date,end:'2025-01-31'});
  const v = await post(root+'/vouchers',{date,kind:'opening',lines:[
    {subjectCode:'1002',debitCents:12345},{subjectCode:'4001',creditCents:12345}
  ]});
  const actions = 'vouchers/'+v.id+'/actions/';
  const approved = await post(actions+'approve',{version:v.version});
  await post(actions+'post',{version:approved.version});
  await post('periods/'+period.id+'/close',{version:period.version});
  const read = () => h.ok('GET','/api/accounting/'+root+'/report');
  const expected = await read();
  assert.equal(expected.debitCents,12345);
  assert.equal(expected.creditCents,12345);
  const backup = await h.ok('GET','/api/backup');
  await post(root+'/periods',{start:'2025-02-01',end:'2025-02-28'});
  await h.ok('POST','/api/restore',backup);
  const dir = h.dir;
  await h.close(false);
  h = await start('server',{dir});
  assert.deepEqual(await read(),expected);
  const after = await h.ok('GET','/api/backup');
  for(const key of ['glVouchers','glPeriods','glSubjects','costLayers']) {
    assert.deepEqual(after.data[key],backup.data[key],key);
  }
});

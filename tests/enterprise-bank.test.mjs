import test from 'node:test';
import assert from 'node:assert/strict';
import {setup,day,balance,key} from './helpers/audit-v2182.mjs';

test('bank: split across imports, reserve cents, undo and flag edits',async t=>{
  const h=await setup(t,false),date=day(),account=(await h.data()).accounts[0].id;
  const input={account,date,type:'income',category:'其他收入',amount:100};
  const f=await h.ok('POST','/api/finance',input);
  const upload=amount=>h.write('/api/bank-statements',{account,rows:[{date,type:'income',amount,externalId:key()}]});
  const [a,b,c]=await Promise.all([upload(40),upload(60),upload(61)]);
  const path=s=>'/api/bank-statements/'+s.id;
  const match=(s,cents)=>({rowId:s.rows[0].id,version:s.version,financeIds:[f.id],allocationCents:[cents],idempotencyKey:key()});
  const report=()=>h.ok('GET',path(a)+'/reconciliation?from='+date+'&to='+date+'&bankOpening=0&bookOpening=0');
  for(const invalid of [4000.1,-1,3999,0,'4000'])
    assert.equal((await h.admin('POST',path(a)+'/match',match(a,invalid))).status,400);
  const saved=await h.ok('POST',path(a)+'/match',match(a,4000));
  assert.equal((await report()).unmatchedBook[0].amountCents,6000);
  assert.equal((await h.ok('GET',path(b))).rows[0].candidates[0].availableCents,6000);
  assert.equal((await h.admin('POST',path(c)+'/match',match(c,6100))).status,409);
  await h.ok('POST',path(b)+'/match',match(b,6000));
  assert.deepEqual((await report()).unmatchedBook,[]);
  await h.write(path(a)+'/match',{version:saved.version,rowId:a.rows[0].id,financeIds:[]});
  assert.equal((await report()).unmatchedBook[0].amountCents,4000);
  await h.ok('PUT','/api/finance/'+f.id,{...input,amount:99});
  assert.deepEqual((await report()).review,[b.rows[0].id]);
});
test('bank: confirmed fee creates one expense and GL event, retry and unmatch preserve the source',async t=>{
  const h=await setup(t),date=day(),account=(await h.data()).accounts[0].id;
  const s=await h.write('/api/bank-statements',{account,rows:[{date,type:'expense',amount:2.01,externalId:key()}]});
  const url='/api/bank-statements/'+s.id+'/match';
  const body={version:s.version,rowId:s.rows[0].id,financeIds:[],createFee:true,idempotencyKey:key()};
  assert.equal((await h.admin('POST',url,body,(await h.user(['gl.view'])).token)).status,403);
  const saved=await h.ok('POST',url,body);
  assert.equal(saved.rows[0].matches.length,1);
  assert.deepEqual(await h.ok('POST',url,body),saved);
  const next=await h.write(url,{version:saved.version,rowId:body.rowId,financeIds:[]});
  assert.equal((await h.admin('POST',url,{...body,version:next.version,idempotencyKey:key()})).status,409);
  const flows=(await h.data()).finance;
  assert.equal(flows.length,1);
  assert.equal(flows[0].category,'银行手续费');
  const gl=await h.postAll();
  assert.equal(balance(gl,'6602'),201);
  assert.equal(gl.trialBalanceCents,0);
  assert.equal((await h.vouchers()).length,1);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {setup,day,balance,key} from './helpers/audit-v2182.mjs';

for(const purchase of [true,false])test(purchase?'K11 purchase to payment':'K12 sale to receipt',async t=>{
  const h=await setup(t),date=day(),kind=purchase?'purchase':'sales';
  const partyId=(await h.party(purchase)).id;
  const p=await h.product({stock:purchase?0:10,cost:purchase?0:60});
  const o=await h.write('/api/orders/'+kind,{date,partyId,taxMode:'inclusive',
    items:[{productId:p.id,qty:10,price:113,taxRate:13,deductible:purchase}]});
  const url='/api/orders/'+kind+'/'+o.id;
  if(purchase)await h.write(url+'/approve');
  for(const qty of [4,6])await h.write(url+(purchase?'/inbound':'/ship'),{wh:'w1',items:[{line:0,productId:p.id,qty}]});
  const root='/api/accounting/books/'+h.book.id;
  const code=purchase?'2202':'1122',sign=purchase?-1:1;
  const read=()=>h.ok('GET',root+'/open-items?asOf='+date);
  assert.equal(balance(await h.postAll(),code),sign*113000);
  await h.write('/api/invoices',{orderKind:kind,orderId:o.id,partyId,dir:purchase?'in':'out',date,amount:1130,taxRate:13});
  assert.equal(balance(await h.postAll(),code),sign*113000);
  for(const amount of [300,830]){
    await h.write(url+'/pay',{amount,date,method:'现金'});
    assert.equal(balance(await h.postAll(),code),sign*(amount===300?83000:0)||0);
    for(let i=0;i<5;i++){
      const r=await read(),rows=r.items.filter(x=>x.partyId===partyId);
      const a=rows.find(x=>x.remaining>0),b=rows.find(x=>x.remaining<0);
      if(!a||!b)break;
      const body={date,chargeId:a.id,paymentId:b.id,cents:Math.min(a.remaining,-b.remaining),
        watermark:r.watermark,idempotencyKey:key()};
      const route=root+'/settlements';
      const event=await h.ok('POST',route,body);
      assert.deepEqual(await h.ok('POST',route,body),event);
      assert.equal((await h.admin('POST',route,{...body,cents:body.cents+1})).status,409);
    }
  }
  const final=await read();
  assert.ok(final.history.length>=2);
  assert.equal(final.totals.find(x=>x.partyId===partyId).net,0);
  assert.ok(final.items.every(x=>x.remaining===0));
  assert.equal((await h.data()).products.find(x=>x.id===p.id).stock,purchase?10:0);
  const gl=await h.postAll();
  assert.equal(balance(gl,purchase?'222101':'222102'),purchase?13000:-13000);
  assert.equal(gl.trialBalanceCents,0);
});
test('A02 bank reconciliation across imports requires exact matching and finance permission',async t=>{
  const h=await setup(t,false),p=await h.product(),partyId=(await h.party()).id,date=day();
  const so=await h.write('/api/orders/sales',{date,partyId,items:[{productId:p.id,qty:10,price:10}]});
  for(const amount of [30,70])await h.write('/api/orders/sales/'+so.id+'/pay',{amount,date,method:'现金'});
  const flows=(await h.data()).finance,account=flows[0].account;
  const upload=(type,amount)=>h.write('/api/bank-statements',{account,rows:[{externalId:key(),date,type,amount}]});
  const s=await upload('income',100);
  const path='/api/bank-statements/'+s.id;
  const url=path+'/reconciliation?from='+date+'&to='+date+'&bankOpening=100&bookOpening=100';
  const read=()=>h.ok('GET',url);
  assert.equal((await read()).reconciled,false);
  assert.equal((await h.admin('GET',url,undefined,(await h.user(['gl.view'])).token)).status,403);
  await h.write(path+'/match',{rowId:s.rows[0].id,version:s.version,financeIds:flows.map(f=>f.id)});
  assert.equal((await read()).reconciled,true);
  await upload('expense',2);
  const r=await read();
  assert.equal(r.bankClosing,9900);
  assert.equal(r.bookClosing,10100);
  assert.equal(r.difference,0);
  assert.equal(r.unmatchedBank.length,1);
  assert.equal(r.reconciled,false);
  assert.equal((await h.data()).finance.length,2);
});

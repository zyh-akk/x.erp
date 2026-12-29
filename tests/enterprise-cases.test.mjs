import test from 'node:test';
import assert from 'node:assert/strict';
import {setup,day,balance} from './helpers/audit-v2182.mjs';

function ledger(report,expected){
  for(const [code,cents] of Object.entries(expected))
    assert.equal(balance(report,code),cents,code);
}
test('K01 inclusive sales, deposit offset, collection and invoice',async t=>{
  const h=await setup(t),p=await h.product({stock:10,cost:60}),partyId=(await h.party()).id;
  const date=day(),so=await h.write('/api/orders/sales',{partyId,date,deposit:300,taxMode:'inclusive',
    items:[{productId:p.id,qty:10,price:113,taxRate:13}]});
  const url='/api/orders/sales/'+so.id;
  await h.write(url+'/ship',{wh:'w1'});
  const earned={6001:-100000,222102:-13000,6401:60000,2203:0};
  ledger(await h.postAll(),{...earned,1122:83000});
  await h.write(url+'/pay',{amount:830,date,method:'现金'});
  ledger(await h.postAll(),{...earned,1122:0});
  await h.write('/api/invoices',{orderKind:'sales',orderId:so.id,partyId,dir:'out',date,amount:1130,taxRate:13});
  ledger(await h.postAll(),{...earned,1122:0});
});
test('K02 deductible purchase, partial receipts and original line return',async t=>{
  const h=await setup(t),p=await h.product({stock:0,cost:0}),partyId=(await h.party(true)).id;
  const date=day(),po=await h.write('/api/orders/purchase',{partyId,date,taxMode:'inclusive',
    items:[{productId:p.id,qty:10,price:113,taxRate:13,deductible:true}]});
  const url='/api/orders/purchase/'+po.id;
  await h.write(url+'/approve');
  for(const qty of [4,6])await h.write(url+'/inbound',{wh:'w1',items:[{productId:p.id,line:0,qty}]});
  ledger(await h.postAll(),{1405:100000,222101:13000,2202:-113000});
  const ret=await h.write('/api/orders/purchaseReturn',{partyId,date,srcId:po.id,reasonId:'rr0',wh:'w1',
    items:[{productId:p.id,srcLine:0,qty:2,price:113}]});
  await h.write('/api/orders/purchaseReturn/'+ret.id+'/post',{wh:'w1',note:'退回供应商'});
  assert.equal((await h.data()).products.find(x=>x.id===p.id).stock,8);
  ledger(await h.postAll(),{1405:80000,222101:10400,2202:-90400});
});
for(const [costMethod,issued] of [['fifo',74],['avg',77]])test('K03 layers and reversal '+costMethod,async t=>{
  const h=await setup(t,false),productId=(await h.product({stock:0,cost:0})).id;
  await h.ok('PUT','/api/settings',{costMethod});
  const check=async(qty,value)=>{
    const p=(await h.data()).products.find(x=>x.id===productId);
    assert.equal(p.stock,qty);
    assert.equal(Math.round(p.cost*p.stock*100),value*100);
  };
  for(const price of [10,12])await h.write('/api/stockdocs',{dir:'in',type:'采购入库',items:[{productId,qty:5,price}]});
  await check(10,110);
  const out=await h.write('/api/stockdocs',{dir:'out',type:'领料出库',items:[{productId,qty:7}]});
  await check(3,110-issued);
  await h.write('/api/stockdocs/'+out.id+'/void',{reason:'验收'});
  await check(10,110);
});
test('K04 straight line, no cash movement, replay and retirement',async t=>{
  const h=await setup(t,false),url='/api/fixed-assets',dep=url+'/depreciate';
  const b={name:'设备',origValue:12000,salvageRate:5,lifeMonths:12,buyDate:'2024-01-01'};
  const a=await h.write(url,b),before=await h.data();
  for(let i=1;i<=12;i++){
    const month='2024-'+String(i).padStart(2,'0');
    assert.equal((await h.write(dep,{month})).totalDep,950);
    assert.equal((await h.admin('POST',dep,{month})).status,400);
  }
  const after=await h.data();
  assert.equal(after.fixedAssets.find(x=>x.id===a.id).netValue,600);
  assert.equal(after.finance.filter(x=>x.nonCash&&x.ref.startsWith('ZJ-')).length,12);
  assert.ok(before.accounts.length);
  assert.deepEqual(after.accounts,before.accounts);
  const second=await h.write(url,{...b,name:'设备二'});
  await h.ok('PUT',url+'/'+second.id,{...b,name:'设备二',status:'已报废'});
  assert.equal((await h.admin('POST',dep,{month:'2025-01'})).status,400);
});
test('K04 multiple runs in one month, protect history, reverse all, allocate last cent',async t=>{
  const h=await setup(t,false),url='/api/fixed-assets',dep=url+'/depreciate';
  const b={name:'设备',origValue:100,salvageRate:0,lifeMonths:3,buyDate:'2024-01-01'};
  const month='2024-01';
  const first=await h.write(url,b);
  await h.write(dep,{month});
  await h.write(url,{...b,name:'设备二'});
  await h.write(dep,{month});
  const lines=async()=>(await h.data()).finance.filter(x=>x.ref==='ZJ-'+month);
  assert.equal((await lines()).length,2);
  const account=(await h.data()).accounts[0].id;
  await h.ok('PUT',dep+'/account',{month,account});
  assert.deepEqual((await lines()).map(f=>f.account),[account,account]);
  assert.equal((await h.admin('DELETE',url+'/'+first.id,{})).status,409);
  assert.equal((await h.admin('PUT',url+'/'+first.id,{...b,origValue:200})).status,409);
  assert.equal((await h.write(dep+'/undo',{month})).reversed,2);
  assert.equal((await lines()).length,0);
  for(const m of [1,2,3])assert.equal((await h.write(dep,{month:'2024-0'+m})).totalDep,m===3?66.68:66.66);
  assert.equal((await h.data()).fixedAssets.find(a=>a.id===first.id).netValue,0);
  await h.write(dep+'/undo',{month:'2024-03'});
  assert.equal((await h.data()).fixedAssets.find(a=>a.id===first.id).netValue,33.34);
});

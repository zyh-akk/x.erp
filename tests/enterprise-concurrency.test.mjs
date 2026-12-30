import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {join} from 'node:path';
import {setup,key,day} from './helpers/audit-v2182.mjs';

async function runCompany(h,qty){
  const date=day(),root='/api/accounting/books/'+h.book.id;
  const clerk=await h.user(['sales','purchase','parties','parties.all','finance','production.view','production.issue','production.others','inv.view','inv.out','inv.cost','prod.view']);
  const users=[h.token,clerk.token];
  assert.notEqual(users[0],users[1]);
  const submit=(url,body,token,method='POST')=>h.admin(method,url,{...body,idempotencyKey:key()},token);
  const race=async(url,body,expected=[200,409],method='POST')=>{
    const rs=await Promise.all(users.map((token,i)=>submit(url,typeof body==='function'?body(i):body,token,method)));
    assert.deepEqual(rs.map(r=>r.status).sort(),expected,url+' '+JSON.stringify(rs.map(r=>r.data.error)));
    return rs.find(r=>r.status===200).data;
  };
  const mat=await h.product({sku:'K20-MAT',stock:0,cost:5});
  const fin=await h.product({sku:'K20-FIN',stock:0});
  await h.ok('PUT','/api/products/'+fin.id+'/bom',{lines:[{productId:mat.id,qty:2}]});
  const partyId=(await h.party()).id;
  const supplierId=(await h.party(true)).id;
  const po=await h.write('/api/orders/purchase',{date,partyId:supplierId,items:[{productId:mat.id,qty:qty*3,price:5}]});
  const purchase='/api/orders/purchase/'+po.id;
  await h.write(purchase+'/approve');
  await h.write(purchase+'/inbound',{date,wh:'w1'});
  const [mo,so]=await Promise.all([
    h.write('/api/production-orders',{productId:fin.id,qty,date}),
    h.ok('POST','/api/orders/sales',{date,partyId,items:[{productId:mat.id,qty,price:10}]},clerk.token)
  ]);
  const sale='/api/orders/sales/'+so.id;
  const [issued,shipped]=await Promise.all([
    race('/api/production-orders/'+mo.id+'/issue',{date}),
    race(sale+'/ship',{date,wh:'w1'},[200,400])
  ]);
  assert.equal(issued.status,'生产中');
  assert.equal(shipped.status,'已发货');
  const pay={date,amount:qty*10,method:'现金',payKey:'K20-shared-receipt'};
  await Promise.all([
    race(sale+'/pay',pay,[200,200]),
    race(purchase+'/pay',{...pay,payKey:'K20-shared-disbursement',amount:qty*15},[200,200])
  ]);
  assert.equal((await submit(sale+'/pay',{...pay,amount:1},clerk.token)).status,409);
  const manual={date,lines:[{subjectCode:'1001',debitCents:qty*750},{subjectCode:'4001',creditCents:qty*750}]};
  const drafts=await Promise.all(users.map(token=>h.ok('POST',root+'/vouchers',{...manual,idempotencyKey:'K20-create-per-user'},token)));
  assert.notEqual(drafts[0].id,drafts[1].id);
  assert.notEqual(drafts[0].no,drafts[1].no);
  const vurl='/api/accounting/vouchers/'+drafts[0].id;
  const edited=await race(vurl,i=>({...manual,version:drafts[0].version,summary:'K20-'+i}),[200,409],'PUT');
  await race(root+'/generate',{},[200,200]);
  const vouchers=await h.vouchers();
  assert.equal(vouchers.length,7);
  for(const v of vouchers){
    const actions='/api/accounting/vouchers/'+v.id+'/actions/';
    const approved=await race(actions+'approve',{version:v.version});
    await race(actions+'post',{version:approved.version});
  }
  const open=()=>h.ok('GET',root+'/open-items?asOf='+date);
  const before=await open();
  const charge=before.items.find(x=>x.remaining===qty*1000),payment=before.items.find(x=>x.remaining===-qty*1000);
  assert.ok(charge&&payment);
  const settled=await race(root+'/settlements',{chargeId:charge.id,paymentId:payment.id,cents:qty*1000,date,watermark:before.watermark});
  const next=await open();
  const supplier=next.items.filter(x=>x.partyId===supplierId);
  const paid=await race(root+'/settlements',{chargeId:supplier.find(x=>x.remaining>0).id,paymentId:supplier.find(x=>x.remaining<0).id,cents:qty*1500,date,watermark:next.watermark});
  const final=await open();
  assert.equal(final.items.length,4);
  assert.ok(final.items.every(x=>x.remaining===0));
  const period='/api/accounting/periods/'+h.period.id;
  const pre=await h.ok('GET',period+'/precheck');
  assert.deepEqual(pre.blockingIssues,[]);
  await race(period+'/close',{version:h.period.version,sourceWatermark:pre.sourceWatermark});
  const report=await h.ok('GET',root+'/report');
  assert.deepEqual(Object.fromEntries(report.rows.map(r=>[r.subjectCode,r.balanceCents])),{
    1001:qty*1000,1122:0,1405:0,2202:0,4001:-qty*1500,5001:qty*1000,6001:-qty*1000,6401:qty*500
  });
  assert.equal(report.debitCents,qty*8000);
  assert.equal(report.creditCents,qty*8000);
  assert.equal(report.trialBalanceCents,0);
  const db=new DatabaseSync(join(h.dir,'erp.db'),{readOnly:true});
  try{
    const rows=col=>db.prepare('SELECT data FROM docs WHERE col=?').all(col).map(r=>JSON.parse(r.data));
    assert.equal(rows('products').find(p=>p.id===mat.id).stock,0);
    assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check,'ok');
    assert.deepEqual(rows('glBooks').map(b=>b.id),[h.book.id]);
    assert.deepEqual(rows('glPeriods').map(p=>[p.id,p.status,p.closing.sourceWatermark]),[[h.period.id,'closed',pre.sourceWatermark]]);
    assert.deepEqual(rows('sales').map(o=>o.id),[so.id]);
    assert.deepEqual(rows('purchases').map(o=>o.id),[po.id]);
    assert.deepEqual(rows('productionOrders').map(o=>[o.id,o.status,o.costs.wipCents]),[[mo.id,'生产中',qty*1000]]);
    const stock=rows('stockDocs'),money=rows('finance');
    assert.equal(stock.length,3);
    for(const [type,ref,n] of [['采购入库',po.id,qty*3],['领料出库',mo.id,qty*2],['销售出库',so.id,qty]]){
      const doc=stock.find(d=>d.type===type);
      assert.equal(doc.productionOrderId||doc.srcOrderId,ref);
      assert.deepEqual(doc.items.map(i=>[i.productId,i.qty]),[[mat.id,n]]);
    }
    assert.equal(money.length,2);
    assert.deepEqual(Object.fromEntries(money.map(f=>[f.ref,f.amount])),{[so.no]:qty*10,[po.no]:qty*15});
    assert.deepEqual(new Set(rows('glSettlements')),new Set([settled,paid]));
    const ledger=rows('glVouchers');
    assert.equal(ledger.length,7);
    assert.equal(new Set(ledger.map(v=>v.no)).size,7);
    assert.equal(ledger.find(v=>v.id===edited.id).summary,edited.summary);
    assert.deepEqual(ledger.filter(v=>v.kind==='business').map(v=>v.sourceKey).sort(),
      [...stock.map(d=>'stockDocs:'+d.id),...money.map(f=>'finance:'+f.id)].sort());
    for(const v of ledger){
      assert.equal(v.status,'posted');
      assert.equal(v.bookId,h.book.id);
      assert.equal(v.periodId,h.period.id);
      assert.deepEqual(v.auditTrail.map(a=>a.action),['approve','post']);
    }
    for(const event of rows('glSettlements')){
      assert.equal(event.bookId,h.book.id);
      assert.ok(ledger.find(v=>v.id===event.chargeVoucher).lines.some(l=>l.id===event.chargeId));
      assert.ok(ledger.find(v=>v.id===event.paymentVoucher).lines.some(l=>l.id===event.paymentId));
    }
  }finally{db.close();}
}

test('K20 • race two users per independent company through issue, shipment, receipt, review, settlement and close',async t=>{
  const [a,b]=await Promise.all([setup(t),setup(t)]);
  assert.equal((await a.admin('GET','/api/data',undefined,b.token)).status,401);
  assert.equal((await b.admin('GET','/api/data',undefined,a.token)).status,401);
  assert.notEqual(a.book.id,b.book.id);
  await Promise.all([runCompany(a,2),runCompany(b,3)]);
});

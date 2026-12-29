import test from 'node:test';
import assert from 'node:assert/strict';
import {setup,key,day,balance} from './helpers/audit-v2182.mjs';

for(const supplier of [false,true])test('A02/K20 dated '+(supplier?'payables':'receivables')+' settlement and reversal',async t=>{
  const h=await setup(t),party=(await h.party(supplier)).id,other=(await h.party(supplier)).id;
  const root='/api/accounting/books/'+h.book.id,url=root+'/settlements',date=day();
  const code=supplier?'2202':'1122';
  const read=asOf=>h.ok('GET',root+'/open-items?asOf='+asOf);
  const issue=(amount,id=party)=>{
    const n=supplier?-amount:amount;
    return h.write(root+'/vouchers',{date,lines:[
      {subjectCode:code,debitCents:Math.max(0,n),creditCents:Math.max(0,-n),dueDate:date,aux:{[supplier?'supplierId':'customerId']:id}},
      {subjectCode:'1002',creditCents:Math.max(0,n),debitCents:Math.max(0,-n)}]}).then(v=>h.post(v));
  };
  const invoice=await issue(10000),payment=await issue(-6000),foreign=await issue(-500,other);
  const before=await read(date);
  const command={chargeId:invoice.lines[0].id,paymentId:payment.lines[0].id,cents:4000,date,watermark:before.watermark};
  const attempt=(data,token)=>h.admin('POST',url,{...data,idempotencyKey:key()},token);
  assert.equal((await attempt({...command,paymentId:foreign.lines[0].id})).status,400);
  assert.equal((await attempt({...command,cents:6001})).status,409);
  assert.equal((await attempt(command,(await h.user(['gl.view'])).token)).status,403);
  const clerk=await h.user(['gl.view','gl.post']);
  const both=await Promise.all([attempt(command),attempt(command,clerk.token)]);
  assert.deepEqual(both.map(x=>x.status).sort(),[200,409]);
  const settled=both.find(x=>x.status===200).data;
  const after=await read(date);
  assert.equal(after.items.find(x=>x.id===command.chargeId).remaining,6000);
  assert.equal(after.items.find(x=>x.id===command.paymentId).remaining,-2000);
  const future=await read(new Date(Date.parse(date)+31*86400000).toISOString().slice(0,10));
  assert.equal(future.totals.find(g=>g.partyId===party).d60,6000);
  assert.equal(future.totals.find(g=>g.partyId===party).net,4000);
  assert.equal(balance(await h.ok('GET',root+'/report'),code),supplier?-3500:3500);
  const undo={date,reason:'更正',reversesId:settled.id,watermark:after.watermark};
  const reverse='/api/accounting/vouchers/'+invoice.id+'/actions/reverse';
  assert.equal((await h.admin('POST',reverse,{date,reason:'更正',version:invoice.version,idempotencyKey:key()})).status,409);
  const backup=await h.ok('GET','/api/backup');
  await h.write(url,undo);
  const undone=await read(date);
  assert.deepEqual(undone.items,before.items);
  assert.equal((await attempt({...undo,watermark:undone.watermark})).status,409);
  await h.ok('POST','/api/restore',backup);
  assert.deepEqual(await read(date),after);
  delete backup.data.glSettlements;
  assert.ok((await h.admin('POST','/api/restore',backup)).status>=400);
  assert.deepEqual(await read(date),after);
});

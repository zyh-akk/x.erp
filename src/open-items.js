'use strict';

// Settlement events allocate signed GL balances, never post cash a second time.
exports.register=function(d,bookOf,perm,date,periodFor){
  const {list,put,request,route,uid,hash,fail,str,audit}=d;
  const root='/api/accounting/books/:id/';
  const events=book=>list('glSettlements').filter(e=>e.bookId===book.id);
  function report(book,asOf){
    const history=events(book).filter(e=>e.date<=asOf),used=new Map();
    for(const e of history)for(const id of [e.chargeId,e.paymentId])
      used.set(id,(used.get(id)||0)+(e.reversesId?-e.cents:e.cents));
    const items=[],groups=new Map();
    if(book.rules.receivable===book.rules.payable)fail('Ambiguous AR/AP mapping',409);
    for(const v of list('glVouchers')){
      if(v.bookId!==book.id||v.date>asOf||v.status!=='posted')continue;
      for(const l of v.lines){
        const supplier=l.subjectCode===book.rules.payable;
        if(!supplier&&l.subjectCode!==book.rules.receivable)continue;
        const type=supplier?'supplier':'customer',partyId=l.aux?.[type+'Id']||'';
        const amount=(l.debitCents-l.creditCents)*(supplier?-1:1);
        const settled=used.get(l.id)||0;
        if(settled<0||settled>Math.abs(amount))fail('Invalid settlement balance',409);
        used.delete(l.id);
        const remaining=amount-Math.sign(amount)*settled,dueDate=l.dueDate||v.date;
        const days=(Date.parse(asOf)-Date.parse(dueDate))/86400000;
        const bucket=amount<0?'credit':days<=0?'current':days<=30?'d30':days<=60?'d60':days<=90?'d90':'over90';
        items.push({id:l.id,type,partyId,subjectCode:l.subjectCode,currency:v.currency,
          date:v.date,dueDate,voucherId:v.id,voucherNo:v.no,sourceKey:v.sourceKey,amount,settled,remaining,bucket});
        const key=JSON.stringify([type,partyId,v.currency]);
        const g=groups.get(key)||{type,partyId,currency:v.currency,current:0,d30:0,d60:0,d90:0,over90:0,credit:0,net:0,ledger:0};
        g[bucket]+=remaining;g.net+=remaining;g.ledger+=amount;
        if(![g[bucket],g.net,g.ledger].every(Number.isSafeInteger))fail('Amount overflow',409);
        groups.set(key,g);
      }
    }
    const totals=[...groups.values()];
    if(used.size||totals.some(g=>g.net!==g.ledger))fail('Unreconciled settlement',409);
    return {bookId:book.id,asOf,items,totals,history,watermark:hash([book.id,asOf,items,history])};
  }
  route('GET',root+'open-items',ctx=>report(bookOf(ctx.params.id),date(ctx.query.get('asOf'))),{perm:perm('view')});
  route('POST',root+'settlements',ctx=>request(ctx,'gl-settle:'+ctx.params.id,()=>{
    const book=bookOf(ctx.params.id),b=ctx.body,at=date(b.date);
    periodFor(book.id,at);
    const snapshot=report(book,at);
    if(snapshot.watermark!==b.watermark)fail('Stale settlement',409);
    const history=events(book);
    let {chargeId,paymentId,cents}=b;
    if(b.reversesId){
      const orig=history.find(e=>e.id===b.reversesId);
      if(!orig||orig.reversesId||orig.date>at||history.some(e=>e.reversesId===orig.id))fail('Invalid reversal',409);
      if(!str(b.reason,200))fail('Missing reason');
      ({chargeId,paymentId,cents}=orig);
    }
    if(!Number.isSafeInteger(cents)||cents<=0)fail('Invalid settlement amount');
    const a=snapshot.items.find(x=>x.id===chargeId),p=snapshot.items.find(x=>x.id===paymentId);
    if(!a||!p||a.amount<=0||p.amount>=0||!a.partyId||a.partyId!==p.partyId||a.type!==p.type||a.currency!==p.currency)
      fail('Unmatched settlement');
    if(history.some(e=>e.date>at&&(e.chargeId===chargeId||e.paymentId===paymentId)))fail('Later settlement exists',409);
    if(!b.reversesId&&cents>Math.min(a.remaining,-p.remaining))fail('Insufficient balance',409);
    const rec={id:uid(),bookId:book.id,date:at,chargeId,paymentId,cents,partyId:a.partyId,type:a.type,
      chargeVoucher:a.voucherId,paymentVoucher:p.voucherId,currency:a.currency,reversesId:b.reversesId||'',
      reason:str(b.reason,200),operatorId:ctx.user.id,createdAt:new Date().toISOString()};
    put('glSettlements',rec);
    audit(ctx,b.reversesId?'Settlement reversal':'Settlement',rec.id);
    return rec;
  }),{perm:perm('post')});
  return function protect(book,v,action){
    const linked=events(book).filter(e=>e.chargeVoucher===v.id||e.paymentVoucher===v.id);
    const reversed=new Set(linked.map(e=>e.reversesId));
    if((action==='unpost'&&linked.length)||linked.some(e=>!e.reversesId&&!reversed.has(e.id)))
      fail('Voucher linked to settlement',409);
  };
};

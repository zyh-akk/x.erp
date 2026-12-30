'use strict';

// Older rows reserve entire flows. New splits freeze both the allocation
// and original CNY value so a later edit cannot silently change a match.
exports.create = ({get,list,fail,cents,assertStoreAllowed}) => {
  function parts(row) {
    return (row.matches||[]).map((id,i)=>{
      const flow=get('finance',id);
      const total=flow?cents(flow):0;
      return {id,flow,total,amount:row.allocationCents?.[i]??total,
        changed:row.originalCents?.[i]!==undefined&&row.originalCents[i]!==total};
    });
  }
  function valid(row,account,items) {
    return items.every(p=>p.flow&&!p.flow.nonCash&&p.flow.account===account&&p.flow.type===row.type&&
      !p.changed&&Number.isSafeInteger(p.amount)&&p.amount>0&&p.amount<=p.total)&&
      items.reduce((n,p)=>n+BigInt(p.amount),0n)===BigInt(row.amountCents);
  }
  function available(account) {
    const reserved=new Map();
    for(const s of list('bankStatements')){
      if(s.account!==account)continue;
      for(const row of s.rows)for(const p of parts(row)){
        if(!reserved.has(p.id))reserved.set(p.id,{used:0,rows:new Map()});
        const entry=reserved.get(p.id);
        entry.rows.set(row.id,p);
        entry.used+=p.amount;
      }
    }
    return (id,total,rowId)=>{
      const e=reserved.get(id);
      if(!e)return total;
      for(const [other,p] of e.rows)if(other!==rowId&&p.changed)return 0;
      return Math.max(0,total-(e.used-(e.rows.get(rowId)?.amount||0)));
    };
  }
  function allocate(ctx,s,row,ids,amounts) {
    if(amounts!==undefined&&(!Array.isArray(amounts)||amounts.length!==ids.length))fail('分配笔数不正确');
    const remaining=available(s.account);
    const items=ids.map((id,i)=>{
      const flow=get('finance',id)||fail('资金流水不存在');
      assertStoreAllowed(ctx,flow.storeId,'资金流水');
      if(flow.nonCash||flow.account!==s.account||flow.type!==row.type)fail('资金账户或方向不一致');
      const total=cents(flow),amount=amounts===undefined?total:amounts[i];
      if(!Number.isSafeInteger(amount)||amount<=0)fail('请使用正整数分分配');
      if(amount>remaining(id,total,row.id))fail('资金流水可分配余额不足',409);
      return {flow,total,amount};
    });
    if(ids.length&&!valid(row,s.account,items))fail('匹配金额与渠道金额不一致');
    row.matches=ids;
    row.allocationCents=items.map(p=>p.amount);
    row.originalCents=items.map(p=>p.total);
  }
  function reconcile(bank,book,account) {
    const left=new Map(book.map(f=>[f.id,f.amountCents])),unmatchedBank=[],review=[];
    for(const row of bank){
      const items=parts(row);
      if(!items.length){unmatchedBank.push(row);continue;}
      if(!valid(row,account,items)||items.some(p=>(left.get(p.id)??0)<p.amount)){
        review.push(row.id);
        unmatchedBank.push(row);
        continue;
      }
      for(const p of items)left.set(p.id,left.get(p.id)-p.amount);
    }
    const unmatchedBook=book.filter(f=>left.get(f.id)>0).map(f=>({...f,amountCents:left.get(f.id)}));
    return {unmatchedBank,unmatchedBook,review};
  }
  return {parts,valid,available,allocate,reconcile};
};

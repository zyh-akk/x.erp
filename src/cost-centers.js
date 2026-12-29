'use strict';

// Cost centers and template versions are part of the company book backup.
// Historical voucher lines are never updated by a master-data change.
exports.register=function register(d,bookOf,perm){
  const {route,request,checkVersion,put,uid,str,fail,audit,list}=d;
  const root='/api/accounting/books/:id/';
  function center(book,id){
    return (book.costCenters||[]).find(c=>c.id===id)||fail('成本中心不存在',404);
  }
  function active(book,id){
    const c=center(book,id);
    if(!c.enabled)fail('成本中心已停用',409);
    return c;
  }
  function save(book,ctx,label,code){
    book.version++;
    put('glBooks',book);
    audit(ctx,label,book.code+' '+code);
  }
  route('POST',root+'cost-centers',ctx=>request(ctx,'gl-center:'+ctx.params.id,()=>{
    const book=bookOf(ctx.params.id),b=ctx.body;
    checkVersion(book,b);
    const nodes=book.costCenters||=[];
    const old=b.id?center(book,b.id):null;
    const code=str(b.code??old?.code,40),name=str(b.name??old?.name,80);
    if(!/^[A-Za-z0-9_-]{1,40}$/.test(code)||!name||old&&code!==old.code)
      fail('成本中心编码或名称无效');
    const id=old?.id||uid(),parentId=str(b.parentId??old?.parentId,80);
    const department=str(b.department??old?.department,80);
    if(nodes.some(c=>c.id!==id&&(c.code.toLowerCase()===code.toLowerCase()||department&&c.department===department)))
      fail('成本中心编码或部门重复',409);
    const seen=new Set([id]);
    for(let next=parentId;next;next=active(book,next).parentId){
      if(seen.has(next))fail('成本中心层级循环',409);
      seen.add(next);
    }
    if(b.enabled!==undefined&&typeof b.enabled!=='boolean')fail('成本中心状态无效');
    const enabled=b.enabled??old?.enabled??true;
    if(!enabled&&nodes.some(c=>c.enabled&&c.parentId===id))fail('请先停用下级成本中心',409);
    const rec={id,code,name,parentId,department,enabled,revision:(old?.revision||0)+1};
    if(old)nodes[nodes.indexOf(old)]=rec;
    else nodes.push(rec);
    save(book,ctx,'维护成本中心',code);
    return {center:rec,version:book.version};
  }),{perm:perm('edit')});

  route('GET',root+'cost-centers/legacy',ctx=>{
    const book=bookOf(ctx.params.id);
    const rows=new Map();
    for(const v of list('glVouchers')){
      if(v.bookId!==book.id||v.status!=='posted')continue;
      for(const line of v.lines){
        const name=line.aux?.department;
        if(!name||line.aux.costCenterId)continue;
        const c=book.costCenters?.find(x=>x.department===name&&x.enabled);
        const row=rows.get(name)||{department:name,proposedId:c?.id||null,count:0};
        row.count++;
        rows.set(name,row);
      }
    }
    return {version:book.version,rows:[...rows.values()]};
  },{perm:perm('view')});

  function dimension(book,aux,original,mode){
    const id=original?.costCenterId;
    if(mode==='reverse'&&id){
      center(book,id);
      aux.costCenterId=id;
      aux.costCenterName=original.costCenterName;
      return;
    }
    const c=id?active(book,id):mode==='write'&&aux.department&&book.costCenters?.find(x=>x.enabled&&x.department===aux.department);
    if(c){
      aux.costCenterId=c.id;
      aux.costCenterName=c.name;
    }
  }
  route('POST',root+'journal-templates',ctx=>request(ctx,'gl-template:'+ctx.params.id,()=>{
    const book=bookOf(ctx.params.id),b=ctx.body;
    checkVersion(book,b);
    if(!ctx.perms.has('finance')&&!ctx.perms.has('gl.view')&&ctx.user.role!=='admin')fail('无权限',403);
    const source=d.get('glVouchers',b.voucherId);
    if(!source||source.bookId!==book.id||source.kind!=='manual'||source.status!=='posted'||source.reversedBy)
      fail('请选择已记账的普通凭证');
    const name=str(b.name,80);
    if(!name)fail('请填写模板名称');
    const templates=book.journalTemplates||=[];
    const old=templates.find(t=>t.name===name);
    if(old&&old.revision!==b.revision)fail('记录已变化，请刷新',409);
    const template={id:old?.id||uid(),name,revision:(old?.revision||0)+1,voucherId:source.id,
      summary:source.summary,lines:source.lines.map(({subjectCode,summary,debitCents,creditCents,cashActivity,aux})=>
        ({subjectCode,summary,debitCents,creditCents,cashActivity,aux}))};
    if(old)templates[templates.indexOf(old)]=template;
    else templates.push(template);
    save(book,ctx,'维护凭证模板',name);
    return {id:template.id,revision:template.revision,version:book.version};
  }),{perm:perm('edit')});
  // Largest remainder in integer minor units. Input order breaks ties.
  function allocate(book,line){
    const shares=line.allocation;
    if(shares===undefined)return [line];
    if(!Array.isArray(shares)||shares.length<2||shares.length>100||line.aux?.costCenterId)
      fail('成本分摊格式无效');
    const dr=Number(line.debitCents??0),cr=Number(line.creditCents??0);
    if(![dr,cr].every(n=>Number.isSafeInteger(n)&&n>=0)||!!dr===!!cr)fail('成本分摊金额无效');
    const amount=BigInt(dr||cr);
    const seen=new Set();
    let total=0;
    const parts=shares.map((s,i)=>{
      if(!s||!Number.isInteger(s.bps)||s.bps<1||s.bps>10000||seen.has(s.id))fail('成本分摊比例无效');
      active(book,s.id);
      seen.add(s.id);
      total+=s.bps;
      const raw=amount*BigInt(s.bps);
      return {id:s.id,i,cents:raw/10000n,remainder:Number(raw%10000n)};
    });
    if(total!==10000)fail('成本分摊比例无效');
    const left=Number(amount-parts.reduce((n,p)=>n+p.cents,0n));
    for(const part of [...parts].sort((a,b)=>b.remainder-a.remainder||a.i-b.i).slice(0,left))part.cents++;
    const {allocation,...rest}=line;
    return parts.filter(p=>p.cents>0n).map(p=>({...rest,aux:{...line.aux,costCenterId:p.id},
      debitCents:dr?Number(p.cents):0,creditCents:cr?Number(p.cents):0}));
  }
  return {dimension,allocate};
};

import test from 'node:test';
import assert from 'node:assert/strict';
import {setup,key,day} from './helpers/audit-v2182.mjs';

test('A01 tree, department mapping, immutable snapshots, authorization and exact cent allocation',async t=>{
  const h=await setup(t),root='/api/accounting/books/'+h.book.id;
  const url=root+'/cost-centers';
  let version=h.book.version;
  const add=async data=>{
    const r=await h.write(url,{...data,version});
    version=r.version;
    return r.center;
  };
  const create=(line,amount=101)=>({date:day(),lines:[{subjectCode:'6602',debitCents:amount,...line},{subjectCode:'1002',creditCents:amount}]});
  const voucher=b=>h.write(root+'/vouchers',b);
  const bad=(path,data,token)=>h.admin('POST',path,{...data,idempotencyKey:key()},token);
  const old=await h.post(await voucher(create({aux:{department:'车间'}})));
  const viewer=await h.user(['gl.view']);
  assert.equal((await bad(url,{name:'x',code:'x',version},viewer.token)).status,403);
  const parent=await add({name:'制造',code:'M'});
  const a=await add({name:'装配',code:'A',department:'车间',parentId:parent.id});
  const b=await add({name:'检验',code:'B',parentId:parent.id});
  assert.equal((await bad(url,{id:parent.id,parentId:a.id,version})).status,409);
  assert.equal((await bad(url,{id:parent.id,enabled:false,version})).status,409);
  assert.equal((await bad(url,{id:a.id,name:'a',version:version-1})).status,409);
  assert.equal((await bad(url,{code:'C',name:'c',department:'车间',version})).status,409);
  const legacy=await h.ok('GET',url+'/legacy');
  assert.deepEqual(legacy.rows,[{department:'车间',count:1,proposedId:a.id}]);
  assert.deepEqual((await h.vouchers()).find(v=>v.id===old.id).lines,old.lines);
  const mapped=await voucher(create({aux:{department:'车间'}}));
  assert.equal(mapped.lines[0].aux.costCenterId,a.id);
  const allocation=[{id:a.id,bps:5000},{id:b.id,bps:5000}];
  const split=await h.post(await voucher(create({allocation})));
  assert.deepEqual(split.lines.map(l=>l.debitCents),[51,50,0]);
  assert.deepEqual(split.lines.slice(0,2).map(l=>l.aux.costCenterName),['装配','检验']);
  for(const part of [{id:b.id,bps:4999},{id:a.id,bps:5000},{id:b.id,bps:5000.1}]){
    assert.equal((await bad(root+'/vouchers',create({allocation:[allocation[0],part]}))).status,400);
  }
  assert.equal((await bad(root+'/vouchers',create({aux:{costCenterId:'foreign'}}))).status,404);
  await add({id:a.id,enabled:false});
  assert.equal((await bad(root+'/vouchers',create({allocation}))).status,409);
  const reverse=await h.write('/api/accounting/vouchers/'+split.id+'/actions/reverse',{version:split.version,date:day(),reason:'撤销分摊'});
  const reversed=await h.post(reverse);
  assert.equal(reversed.lines[0].creditCents,51);
  assert.equal(reversed.lines[0].aux.costCenterId,a.id);
});
test('A01 template version and book data survive restore without issuing an extra journal',async t=>{
  const h=await setup(t),root='/api/accounting/books/'+h.book.id;
  const v=await h.write(root+'/vouchers',{date:day(),lines:[{subjectCode:'6602',debitCents:120},{subjectCode:'1002',creditCents:120}]});
  const url=root+'/journal-templates';
  const save={version:h.book.version,name:'月费',voucherId:v.id};
  assert.equal((await h.admin('POST',url,{...save,idempotencyKey:key()})).status,400);
  await h.post(v);
  const template=await h.write(url,save);
  const backup=await h.ok('GET','/api/backup');
  assert.equal((await h.admin('POST',url,{...save,version:template.version,idempotencyKey:key()})).status,409);
  const next=await h.write(url,{...save,revision:1,version:template.version});
  assert.equal(next.revision,2);
  assert.equal(next.id,template.id);
  await h.ok('POST','/api/restore',backup);
  const restored=(await h.ok('GET','/api/accounting/books')).find(b=>b.id===h.book.id);
  assert.equal(restored.journalTemplates[0].revision,1);
  assert.equal(restored.journalTemplates[0].lines[0].debitCents,120);
  assert.equal((await h.vouchers()).length,1);
});

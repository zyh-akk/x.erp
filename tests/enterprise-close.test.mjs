import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {start} from './helpers/open-api.mjs';

async function setup(t){
  const h=await start();
  t.after(()=>h.close());
  await h.ok('PUT','/api/settings',{modules:['inventory','products','finance']});
  const date='2025-01-01';
  const key=data=>({...data,idempotencyKey:randomUUID()});
  const write=(path,data)=>h.ok('POST',path,key(data));
  const book=await write('/api/accounting/books',{code:'control',name:'验收',startDate:date,independentReview:false});
  const root='/api/accounting/books/'+book.id;
  const period=await write(root+'/periods',{start:date,end:'2025-01-31'});
  const path='/api/accounting/periods/'+period.id;
  const pre=()=>h.ok('GET',path+'/precheck');
  const close=watermark=>h.admin('POST',path+'/close',key({version:period.version,sourceWatermark:watermark}));
  async function post(d,c,n,kind='manual',activity){
    const v=await write(root+'/vouchers',{date,kind,lines:[
      {subjectCode:d,debitCents:n},{subjectCode:c,creditCents:n,cashActivity:activity}]});
    const actions='/api/accounting/vouchers/'+v.id+'/actions/';
    const reviewed=await write(actions+'approve',{version:v.version});
    return write(actions+'post',{version:reviewed.version});
  }
  return {h,date,root,path,pre,close,post,write,key};
}

test('F01–04 • opening, debt, unclassified account, signed differences, correction and reopening',async t=>{
  const {h,root,path,pre,close,post,write,key}=await setup(t);
  await post('1002','4001',100000,'opening');
  await write(root+'/subjects',{code:'2501',name:'长期借款'});
  await post('1002','2501',200000);
  const {cashflow}=await h.ok('GET',root+'/statements');
  assert.equal(cashflow.openingCashCents,100000);
  assert.equal(cashflow.netCashIncreaseCents,200000);
  assert.equal(cashflow.finInCents,200000);
  assert.equal(cashflow.opInCents,0);
  const s=await write(root+'/subjects',{code:'6501',name:'待分类'});
  const v=await post('6501','1002',3000);
  const check=await pre();
  assert.deepEqual(check,await pre());
  assert.equal(check.totals.trialBalanceCents,0);
  assert.equal(check.totals.balanceDifferenceCents,-3000);
  assert.deepEqual(check.snapshot.unmappedSubjects,[{code:'6501',voucherIds:[v.id]}]);
  assert.equal((await close()).status,409);
  const preview=await h.ok('GET','/api/accounting/subjects/'+s.id+'/classification-preview?reportClass=expense');
  await h.ok('PUT','/api/accounting/subjects/'+s.id,key({version:s.version,reportClass:'expense',confirmWatermark:preview.watermark}));
  const ready=await pre();
  assert.deepEqual(ready.blockingIssues,[]);
  assert.equal(ready.snapshot.income.netProfitCents,-3000);
  assert.equal(ready.snapshot.cashflow.endingCashCents,297000);
  assert.equal((await close(check.sourceWatermark)).status,409);
  const done=await close(ready.sourceWatermark);
  assert.equal(done.status,200);
  assert.equal(done.data.closing.sourceWatermark,ready.sourceWatermark);
  assert.deepEqual(await h.ok('GET',root+'/statements?from=2025-01-01&to=2025-01-31'),ready.snapshot);
  assert.equal((await h.admin('PUT','/api/accounting/subjects/'+s.id,key({version:2,reportClass:'asset'}))).status,409);
  const opened=await write(path+'/unclose',{version:done.data.version,reason:'测试'});
  assert.equal(opened.closing,undefined);
});
test('K10 • future drafts excluded, intervening draft blocks close even without watermark',async t=>{
  const {root,date,write,pre,close}=await setup(t);
  const draft=date=>write(root+'/vouchers',{date,lines:[{subjectCode:'1002',debitCents:1},{subjectCode:'6001',creditCents:1}]});
  await write(root+'/periods',{start:'2025-02-01',end:'2025-02-28'});
  await draft('2025-02-01');
  const ready=await pre();
  assert.equal(ready.blockingIssues.length,0);
  const v=await draft(date);
  assert.deepEqual((await pre()).blockingIssues[0].sampleIds,[v.id]);
  assert.equal((await close(ready.sourceWatermark)).status,409);
  assert.equal((await close()).status,409);
});
test('F05 • view role cannot close, unrelated role cannot inspect, finance can precheck',async t=>{
  const {h,path,key}=await setup(t);
  for(const [i,perms] of [['reader',['gl.view']],['other',['prod.view']],['team',['finance']]]){
    const role=await h.ok('POST','/api/roles',{name:i,perms});
    const login={username:i,password:'secret1234'};
    await h.ok('POST','/api/users',{...login,name:i,roleId:role.id});
    const {token}=await h.ok('POST','/api/login',login,null);
    assert.equal((await h.admin('GET',path+'/precheck',undefined,token)).status,i==='other'?403:200);
    assert.equal((await h.admin('POST',path+'/close',key({version:1}),token)).status,i==='team'?200:403);
  }
});
test('cash flow line override, internal transfer and stale closing race',async t=>{
  const {post,pre,root,h,date,close,key}=await setup(t);
  await post('1002','6001',9000,'manual','investing');
  await post('1001','1002',3000);
  const ready=await pre();
  assert.equal(ready.snapshot.cashflow.invInCents,9000);
  assert.equal(ready.snapshot.cashflow.opInCents,0);
  const [a,b]=await Promise.all([close(ready.sourceWatermark),h.admin('POST',root+'/vouchers',key({date,
    lines:[{subjectCode:'1002',debitCents:1},{subjectCode:'6001',creditCents:1}]}))]);
  assert.deepEqual([a.status,b.status].sort(),[200,409]);
});
test('F05 close-only operator receives status without reporting data on initial call or retry',async t=>{
  const {h,path,key}=await setup(t);
  const role=await h.ok('POST','/api/roles',{name:'closer',perms:['gl.close']});
  const login={username:'closer',password:'secret1234'};
  await h.ok('POST','/api/users',{...login,name:'closer',roleId:role.id});
  const {token}=await h.ok('POST','/api/login',login,null);
  assert.equal((await h.admin('GET',path+'/precheck',undefined,token)).status,403);
  const body=key({version:1});
  for(let i=0;i<2;i++){
    const p=await h.ok('POST',path+'/close',body,token);
    assert.equal(p.status,'closed');
    assert.equal('closing' in p,false);
  }
});
test('classification preview is read only and confirmation must match current postings',async t=>{
  const {h,root,write,key,post,pre}=await setup(t);
  const s=await write(root+'/subjects',{code:'6501',name:'待分类'});
  const path='/api/accounting/subjects/'+s.id;
  const preview=()=>h.ok('GET',path+'/classification-preview?reportClass=expense');
  const confirm=confirmWatermark=>h.admin('PUT',path,key({version:s.version,reportClass:'expense',confirmWatermark}));
  await post('6501','1002',1000);
  const a=await preview();
  assert.deepEqual(a,await preview());
  assert.equal(a.before.balanceDifferenceCents,-1000);
  assert.equal(a.after.balanceDifferenceCents,0);
  assert.equal((await pre()).snapshot.balanceDifferenceCents,-1000);
  assert.equal((await confirm()).status,409);
  assert.equal((await h.admin('POST',root+'/subjects',key({id:s.id,name:s.name,version:s.version,reportClass:'expense'}))).status,409);
  await post('6501','1002',2500);
  assert.equal((await confirm(a.watermark)).status,409);
  const b=await preview();
  assert.equal(b.voucherIds.length,2);
  const saved=await confirm(b.watermark);
  assert.equal(saved.status,200);
  assert.equal(saved.data.classificationHistory[0].watermark,b.watermark);
  assert.equal((await pre()).snapshot.income.netProfitCents,-3500);
});

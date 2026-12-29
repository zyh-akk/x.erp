// Run from the trusted x.erp checkout root with Node 24. Uses only the upstream temporary test server.
// Diagnostic for baseline 0fbe322c. Exit 1 = observed mismatch, 2 = incompatible setup or unexpected error.
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {randomUUID} from 'node:crypto';
const results=[];
function check(label, pass, actual) {results.push({label,pass,actual});}
async function run(){
  const {start}=await import(pathToFileURL(resolve('tests/helpers/open-api.mjs')).href);
  const h=await start();
  try {
    await h.ok('PUT','/api/settings',{modules:['inventory','products','sales','purchase','parties','finance']});
    const write=(url,b)=>h.ok('POST',url,{...b,idempotencyKey:randomUUID()});
    const day='2025-12-01';
    const book=await write('/api/accounting/books',{name:'模拟试算',code:'probe',startDate:day,independentReview:false});
    const root='/api/accounting/books/'+book.id;
    const period=await write(root+'/periods',{start:day,end:'2025-12-31'});
    async function post(d,c,amt,kind='manual'){
      const lines=[{subjectCode:d,debitCents:amt},{subjectCode:c,creditCents:amt}];
      const v=await write(root+'/vouchers',{kind,date:day,lines});
      const a='/api/accounting/vouchers/'+v.id+'/actions/';
      const ap=await write(a+'approve',{version:v.version});
      await write(a+'post',{version:ap.version});
      return h.ok('GET',root+'/statements?from=2025-12-01&to=2025-12-31');
    }
    const opening=(await post('1002','4001',100000,'opening')).cashflow;
    check('Opening cash is not a current-period inflow',opening.openingCashCents===100000 && opening.netCashIncreaseCents===0 && opening.finInCents===0,opening);
    await write(root+'/subjects',{code:'2501',name:'长期借款'});
    const loan=(await post('1002','2501',200000)).cashflow;
    const delta={financing:loan.finInCents-opening.finInCents,operating:loan.opInCents-opening.opInCents};
    check('Loan proceeds are financing',delta.financing===200000 && delta.operating===0,delta);
    await write(root+'/subjects',{code:'6501',name:'自定义损益测试'});
    const s=await post('6501','1002',3000);
    const r=await h.ok('GET',root+'/report?to=2025-12-31');
    const close=await h.admin('POST','/api/accounting/periods/'+period.id+'/close',{version:period.version,idempotencyKey:randomUUID()});
    check('Unbalanced reporting must block closing',s.balance.balanced ? s.income.netProfitCents===-3000 && close.status===200 : close.status===409,
      {trial:r.trialBalanceCents,balanced:s.balance.balanced,profit:s.income.netProfitCents,closeHttp:close.status,assets:s.balance.totalAssetsCents,liabilitiesAndEquity:s.balance.totalLiabilitiesCents+s.balance.totalEquityCents});
  } finally {await h.close();}
}
try {await run();process.exitCode=results.every(t=>t.pass)?0:1;}
catch(e){console.error(e.message);process.exitCode=2;}
console.log(JSON.stringify(results,null,2));

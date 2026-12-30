"""Run from repo root with Python Playwright and Chromium against isolated test data."""
import os, tempfile, subprocess, shutil, socket, time, urllib.request, json, uuid
import argparse

def chromium_path(pw):
    explicit = os.getenv('CHROMIUM_PATH')
    candidates = [explicit] if explicit else [
        pw.chromium.executable_path, shutil.which('chromium'),
        shutil.which('chromium-browser'), shutil.which('google-chrome')]
    errors = []
    for path in dict.fromkeys(filter(None, candidates)):
        try:
            result = subprocess.run([path, '--version'], check=True, capture_output=True,
                                    text=True, timeout=10)
            print('Browser:', path, result.stdout.strip(), flush=True)
            return path
        except (OSError, subprocess.SubprocessError) as exc:
            errors.append(f"{path}: {exc} {getattr(exc, 'stderr', '') or ''}")
    raise RuntimeError('No working Chromium. Set CHROMIUM_PATH.\n'+'\n'.join(errors))


def run(base, api_only):
    token = ''
    def api(path, data):
        req = urllib.request.Request(base+'/api/'+path, json.dumps(data).encode(),
            {'Content-Type':'application/json','Authorization':'Bearer '+token})
        if path=='settings':
            req.method='PUT'
        return json.load(urllib.request.urlopen(req,timeout=10))
    token = api('login',dict(username='admin',password='smoke-1234'))['token']
    api('settings',dict(modules=['products','inventory','production','bom','finance']))
    def create(path,**kw):
        return api('accounting/'+path,dict(idempotencyKey=str(uuid.uuid4()),**kw))
    b=create('books',code='smoke',name='浏览器验收',independentReview=False,startDate='2025-01-01')
    period = create('books/'+b['id']+'/periods',start='2025-01-01',end='2025-01-31')
    voucher = create('books/'+b['id']+'/vouchers', date='2025-01-01', kind='opening',
                     lines=[dict(subjectCode='1002',debitCents=12345),dict(subjectCode='4001',creditCents=12345)])
    for action in ('approve','post'):
        voucher = create('vouchers/'+voucher['id']+'/actions/'+action,version=voucher['version'])
    req = urllib.request.Request(base+'/api/accounting/periods/'+period['id']+'/precheck',
                                 headers={'Authorization':'Bearer '+token})
    with urllib.request.urlopen(req,timeout=10) as response:
        check = json.load(response)
    if check['blockingIssues'] or not check['sourceWatermark']:
        raise RuntimeError(check)
    print('PASS: HTTP login, settings, book, period and precheck', flush=True)
    if api_only:
        return
    from playwright.sync_api import sync_playwright
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=chromium_path(pw),headless=True)
        page=browser.new_page()
        page.set_default_timeout(10000)
        errors=[]
        page.on('pageerror',lambda err: errors.append(str(err)))
        page.goto(base)
        page.fill('#lUser','admin')
        page.fill('#lPass','smoke-1234')
        page.click('#lBtn')
        page.wait_for_selector('#login',state='hidden')
        page.evaluate("go('production')")
        page.wait_for_selector('#list-production')
        page.evaluate("ui.prodTab='mes';pageProduction()")
        page.wait_for_selector('#view >> text=报工记录 / 不良')
        page.evaluate("go('accounting')")
        page.wait_for_selector('[data-gl-close]',state='attached')
        for code in ('C1','C2'):
            page.click('#glCenters')
            page.click('#centerAdd')
            page.fill('#mform [name=code]',code)
            page.fill('#mform [name=name]','Center '+code)
            with page.expect_response(lambda r:r.url.endswith('/cost-centers') and r.request.method=='POST') as created:
                page.click('#mOk')
            assert created.value.ok, created.value.status
            page.wait_for_selector('#mask.show',state='hidden')
            page.wait_for_selector("#glCenters",state="attached")
        page.click('#glVoucherNew')
        page.wait_for_selector('#glLines details',state='attached')
        assert page.locator('#glLines tr').first.locator('input[data-bps]').count()==2
        page.evaluate('closeModal()')
        page.click('[data-gl-close]')
        page.wait_for_selector('text=确认结账',state='visible')
        with page.expect_response(lambda r:r.url.endswith('/close') and r.request.method=='POST') as closed:
            page.click('#cOk')
        assert closed.value.ok and closed.value.json()['status']=='closed'
        page.wait_for_selector('[data-gl-unclose]',state='attached')
        with page.expect_download() as download:
            page.evaluate('pmDownloadArchive()')
        archive = download.value.path()
        with open(archive,'rb') as f:
            assert f.read(16)==b'SQLite format 3\x00'
        periods='/api/accounting/books/'+b['id']+'/periods'
        page.evaluate("url=>api('POST',url,{start:'2025-02-01',end:'2025-02-28',idempotencyKey:safeUUID()})",periods)
        assert len(page.evaluate("url=>api('GET',url)",periods))==2
        page.evaluate('pmRestoreArchive()')
        page.set_input_files('#pmArchiveInput',archive)
        page.fill('#pmArchiveConfirm','确认恢复')
        with page.expect_response(lambda r:r.url.endswith('/restore/archive')) as restored:
            page.click('#pmArchiveGo')
        assert restored.value.ok, restored.value.status
        page.wait_for_selector('#login',state='visible')
        page.fill('#lUser','admin')
        page.fill('#lPass','smoke-1234')
        page.click('#lBtn')
        page.wait_for_selector('#login',state='hidden')
        current=page.evaluate("url=>api('GET',url)",periods)
        assert len(current)==1 and current[0]['id']==period['id'] and current[0]['status']=='closed'
        report=page.evaluate("url=>api('GET',url)",'/api/accounting/books/'+b['id']+'/report')
        assert report['debitCents']==report['creditCents']==12345
        books=page.evaluate("()=>api('GET','/api/accounting/books')")
        assert len(next(x for x in books if x['id']==b['id'])['costCenters'])==2
        # A second, open period in the restored test company only.
        root='/api/accounting/books/'+b['id']
        def write(url,**fields):
            fields['idempotencyKey']=str(uuid.uuid4())
            return page.evaluate("([url,fields])=>api('POST',url,fields)",[url,fields])
        write(periods,start='2025-02-01',end='2025-02-28')
        subject=write(root+'/subjects',code='6501',name='历史待分类')
        posted=write(root+'/vouchers',date='2025-02-02',lines=[
            dict(subjectCode='6501',debitCents=500),dict(subjectCode='1002',creditCents=500)])
        for action in ('approve','post'):
            posted=write('/api/accounting/vouchers/'+posted['id']+'/actions/'+action,version=posted['version'])
        page.evaluate("go('accounting')")
        edit=page.locator('[data-gl-subject-edit="'+subject['id']+'"]')
        edit.wait_for(state='attached')
        edit.evaluate("el=>el.closest('details').open=true")
        edit.click()
        page.select_option('#mform [name=reportClass]','expense',force=True)
        page.click('#mOk')
        with page.expect_download() as difference:
            page.click('#glDiff')
        with open(difference.value.path(),encoding='utf-8') as f:
            diff=json.load(f)
        assert diff['voucherIds']==[posted['id']]
        assert diff['before']['balanceDifferenceCents']==-500 and diff['after']['balanceDifferenceCents']==0
        with page.expect_response(lambda r:r.request.method=='PUT' and r.url.endswith('/'+subject['id'])) as accepted:
            page.click('#glAccept')
        assert accepted.value.ok and accepted.value.json()['reportClass']=='expense'
        page.wait_for_selector('#mask.show',state='hidden')
        page.click('#glOpenItems')
        page.fill('#mform [name=asOf]','2025-02-28')
        page.click('#mOk')
        page.wait_for_selector('#agingJson')
        print('PASS: historical account diff, confirmation and aging dialog')
        page.evaluate("closeModal()")
        account=page.evaluate("db.accounts[0].id")
        write('/api/finance',account=account,date='2025-02-04',type='income',amount=100,category='其他收入')
        bank=write('/api/bank-statements',account=account,name='拆分及手续费验收',rows=[
            dict(date='2025-02-04',externalId='demo-'+str(i),type=kind,amount=value)
            for i,(kind,value) in enumerate([('income',40),('income',60),('expense',2.01)])])
        page.reload()
        page.wait_for_selector('#login',state='hidden')
        page.evaluate("go('finance')")
        page.get_by_role('button',name='资金账单勾对').first.click()
        page.click('[data-bank-view]')
        for i in range(3):
            page.click(f'[data-bank-match="{i}"]')
            if i<2:
                page.check('[data-bank-flow]')
                if i==0:
                    page.fill('[data-allocate]','40')
                else:
                    assert float(page.input_value('[data-allocate]'))==60
            else:
                page.check('#uxCreateFee')
            with page.expect_response(lambda r:r.url.endswith('/match') and r.request.method=='POST') as match:
                page.click('#mOk')
            assert match.value.ok,match.value.text()
            page.wait_for_selector('#bankReport')
        assert page.locator('#mask').inner_text().count('已勾对')==3
        if os.getenv('XERP_SCREEN_DIR'):
            os.makedirs(os.environ['XERP_SCREEN_DIR'],exist_ok=True)
            page.screenshot(path=os.path.join(os.environ['XERP_SCREEN_DIR'],'bank.png'))
        url='/api/bank-statements/'+bank['id']+'/reconciliation?from=2025-02-01&to=2025-02-28&bankOpening=0&bookOpening=0'
        result=page.evaluate("url=>api('GET',url)",url)
        assert result['reconciled'] and result['bookClosing']==result['bankClosing']==9799, result
        print('PASS: bank split, fee and reconciliation 9799 cents')
        assert not errors, errors
        browser.close()
        print('PASS: login, production, MES, posted opening, close, archive download, restore, re-login and control totals')

parser = argparse.ArgumentParser()
parser.add_argument('--api-only', action='store_true', help='Skip the browser explicitly')
args = parser.parse_args()
with tempfile.TemporaryDirectory() as tmp:
    with socket.socket() as sock:
        sock.bind(('127.0.0.1',0))
        port=sock.getsockname()[1]
    base=f'http://127.0.0.1:{port}'
    env=dict(os.environ,XERP_ADMIN_PASSWORD='smoke-1234',XERP_FEEDBACK_URL='',XERP_STATS_URL='',XERP_NO_DEMO='1',XERP_DEMO='')
    proc=subprocess.Popen(['node','src/server.js','--host','127.0.0.1','--port',str(port),'--data',tmp],env=env)
    try:
        for _ in range(100):
            try:
                urllib.request.urlopen(base+'/api/ping',timeout=1).close()
                break
            except OSError:
                time.sleep(.1)
        run(base, args.api_only)
    finally:
        proc.terminate()
        proc.wait(timeout=10)

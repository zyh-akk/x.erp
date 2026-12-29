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
    b=create('books',code='smoke',name='浏览器验收',startDate='2025-01-01')
    period = create('books/'+b['id']+'/periods',start='2025-01-01',end='2025-01-31')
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
        page.click('[data-gl-close]')
        page.wait_for_selector('text=确认结账',state='visible')
        assert not errors, errors
        browser.close()
        print('PASS: login, production, MES, ledger, close confirmation')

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

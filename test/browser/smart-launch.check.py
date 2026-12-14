# S19.09f browser check (SMART EHR launch, "Open app" on a chart): headless Chromium on the real scripts/serve.js, the real test app (scripts/smart-test-app.js) and PostgreSQL. PROTOTYPE. Synthetic data only.
# Needs EMR_TEST_ADMIN_URL. Run from the repo root: python3 test/browser/smart-launch.check.py   (1280 and 390 px)
import json, os, socket, subprocess, sys, tempfile, time, urllib.request, uuid
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
admin = os.environ['EMR_TEST_ADMIN_URL']; db = 'emr_ui_' + uuid.uuid4().hex[:8]; PW = 'correct horse battery'
url = urlparse(admin)._replace(path='/' + db).geturl()
def node(code): subprocess.run(['node', '-e', code], cwd=root, check=True, env=dict(os.environ, DBURL=url, DB=db, PW=PW))
ADMINQ = "const {Client}=require('pg');(async()=>{const c=new Client({connectionString:process.env.EMR_TEST_ADMIN_URL});await c.connect();await c.query('%s '+process.env.DB);await c.end()})()"
ok = fail = 0
def check(name, cond):
    global ok, fail
    if cond: ok += 1
    else: fail += 1; print('FAIL', name)
def free():
    s = socket.socket(); s.bind(('127.0.0.1', 0)); p = s.getsockname()[1]; s.close(); return p
node(ADMINQ % 'CREATE DATABASE')
srv = app = None; cdir = tempfile.mkdtemp()
try:
    port, aport = free(), free(); base = f'http://127.0.0.1:{port}'; abase = f'http://localhost:{aport}'
    client = json.load(open(os.path.join(root, 'smart-clients', 'test-app.json')))
    client.update(enabled=True, reviewed_by='Dr Example', redirect_uris=[f'{abase}/cb'], launch_uri=f'{abase}/launch')
    json.dump(client, open(os.path.join(cdir, 'test-app.json'), 'w'))
    srv = subprocess.Popen(['node', 'scripts/serve.js'], cwd=root, stdout=subprocess.DEVNULL,
        env=dict(os.environ, EMR_DATABASE_URL=url, PORT=str(port), HOST='127.0.0.1', EMR_DOCTOR_USER='doc', EMR_DOCTOR_PASSWORD=PW, EMR_SMART_CLIENTS_DIR=cdir))
    app = subprocess.Popen(['node', 'scripts/smart-test-app.js'], cwd=root, stdout=subprocess.DEVNULL, env=dict(os.environ, EMR_FHIR_BASE=base + '/api/fhir', PORT=str(aport)))
    for u in (base + '/open-app.js', abase + '/'):
        for _ in range(150):
            try: urllib.request.urlopen(u); break
            except Exception: time.sleep(0.1)
    with sync_playwright() as p:
        b = p.chromium.launch()
        for w in (1280, 390):
            tag = f'[{w}px] '
            ctx = b.new_context(viewport={'width': w, 'height': 850}); pg = ctx.new_page(); errors, outside = [], []
            pg.on('pageerror', lambda e: errors.append(str(e)))
            pg.on('request', lambda q: outside.append(q.url) if not q.url.startswith((base, 'data:', 'blob:')) else None)
            fits = lambda page: page.evaluate('document.documentElement.scrollWidth <= window.innerWidth')
            pg.goto(base); pg.fill('#username', 'doc'); pg.fill('#password', PW); pg.press('#password', 'Enter'); pg.wait_for_selector('#shell', state='visible')
            pid = pg.evaluate('async (f) => (await api("/patients", { family: f, given: "Asha", gender: "female", birthDate: "1970-03-05" })).body.patient.id', f'Launch{w}')
            check(tag + 'no Open app before a chart is open', not pg.is_visible('#openAppRow'))
            pg.evaluate('async (id) => { const r = await api("/patients/" + id + "/chart"); open_(r.body.patient); }', pid)
            pg.wait_for_selector('#openAppRow', state='visible')
            check(tag + 'the app is listed and the row fits', pg.inner_text('#openAppSel') == 'SMART test app' and pg.is_visible('#openApp') and fits(pg))
            with pg.expect_popup() as pop: pg.click('#openApp')
            pp = pop.value; perrs = []; pp.on('pageerror', lambda e: perrs.append(str(e)))
            pp.wait_for_load_state()
            if pp.is_visible('#u'):   # the cookie is SameSite=Strict, so a launch from another site signs in again
                check(tag + 'sign-in page has no script and fits', pp.locator('script').count() == 0 and fits(pp))
                pp.fill('#u', 'doc'); pp.fill('#p', PW); pp.click('button[type=submit]')
            pp.wait_for_selector('button[value=allow]')
            check(tag + 'consent shows the open patient, no picker, fits', 'Patient opened in the chart' in pp.inner_text('body') and pid in pp.inner_text('body') and pp.locator('select').count() == 0 and fits(pp))
            pp.click('button[value=allow]'); pp.wait_for_selector('#verdict')
            check(tag + 'the app read only within its scopes', 'Every read went as it should' in pp.inner_text('#verdict') and pp.inner_text('#patient') == pid and fits(pp))
            check(tag + 'status said', 'opened in a new tab' in pg.inner_text('#openAppStatus'))
            pg.click('#close'); check(tag + 'closing hides the row and clears the status', not pg.is_visible('#openAppRow') and pg.inner_text('#openAppStatus') == '')
            check(tag + 'no page error ' + str(errors + perrs), not errors and not perrs); check(tag + 'no outside request from the EMR page', not outside)
            ctx.close()
        b.close()
finally:
    for pr in (srv, app):
        if pr: pr.terminate(); pr.wait()
    node(ADMINQ % 'DROP DATABASE')
print(f'{ok}/{ok + fail} passed'); sys.exit(1 if fail else 0)

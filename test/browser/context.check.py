# S14.08c browser check: headless Chromium on the real scripts/serve.js and PostgreSQL, with Marketplace content installed (demo shows drafts).
# A fever visit shows the temperature field; saving it removes it from the list. PROTOTYPE. Synthetic data only.
# Needs EMR_TEST_ADMIN_URL and EMR_MARKET_DIR (no VCF needed: the engine is the EMR's own). Run from the repo root: python3 test/browser/context.check.py
import json, os, shutil, socket, subprocess, sys, tempfile, time, urllib.request, uuid
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
def until(pg, js, arg=None, timeout=15000):   # polls: the page's Content-Security-Policy can make wait_for_function fail
    for _ in range(timeout // 100):
        if pg.evaluate(js, arg): return
        pg.wait_for_timeout(100)
    raise TimeoutError(js)
admin = os.environ['EMR_TEST_ADMIN_URL']; market = os.environ['EMR_MARKET_DIR']; db = 'emr_ctx_' + uuid.uuid4().hex[:8]; PW = 'correct horse battery'
url = urlparse(admin)._replace(path='/' + db).geturl()
tmp = tempfile.mkdtemp(prefix='emr-ctx-'); content = os.path.join(tmp, 'installed')
def node(code): subprocess.run(['node', '-e', code], cwd=root, check=True, env=dict(os.environ, DBURL=url, DB=db, PW=PW, MARKET=market, CONTENT=content))
ADMINQ = "const {Client}=require('pg');(async()=>{const c=new Client({connectionString:process.env.EMR_TEST_ADMIN_URL});await c.connect();await c.query('%s '+process.env.DB);await c.end()})()"
ok = fail = 0
def check(name, cond):
    global ok, fail
    if cond: ok += 1
    else: fail += 1; print('FAIL', name)
node(ADMINQ % 'CREATE DATABASE')
node("require('./src/context/content').installContent(process.env.MARKET, process.env.CONTENT)")
srv = None
try:
    s = socket.socket(); s.bind(('127.0.0.1', 0)); port = s.getsockname()[1]; s.close(); base = f'http://127.0.0.1:{port}'
    srv = subprocess.Popen(['node', 'scripts/serve.js'], cwd=root, stdout=subprocess.DEVNULL,
        env=dict(os.environ, EMR_DATABASE_URL=url, PORT=str(port), HOST='127.0.0.1', EMR_DOCTOR_USER='doc', EMR_DOCTOR_PASSWORD=PW, EMR_CONTENT_DIR=content, EMR_CONTEXT_DEMO='1'))
    for _ in range(150):
        try: urllib.request.urlopen(base + '/context.js'); break
        except Exception: time.sleep(0.1)
    node("const {Pool}=require('pg');const A=require('./src/auth/accounts');(async()=>{const p=new Pool({connectionString:process.env.DBURL});for(const [u,r] of [['nurse','nurse'],['viewer','viewer']])await A.createUser(p,{username:u,password:process.env.PW,role:r});await p.end()})()")
    with sync_playwright() as p:
        b = p.chromium.launch()
        def session(user, w):
            ctx = b.new_context(viewport={'width': w, 'height': 850}); pg = ctx.new_page(); errors, outside = [], []
            pg.on('pageerror', lambda e: errors.append(str(e)))
            pg.on('request', lambda q: outside.append(q.url) if not q.url.startswith((base, 'data:')) else None)
            pg.goto(base); pg.fill('#username', user); pg.fill('#password', PW); pg.press('#password', 'Enter')
            pg.wait_for_selector('#shell', state='visible')
            return ctx, pg, errors, outside
        def open_chart(pg, pid):
            pg.evaluate('async (id) => { const r = await api("/patients/" + id + "/chart"); open_(r.body.patient); }', pid)
            pg.wait_for_selector('#opened', state='visible')
        def said(pg, el, part): until(pg, 'a => document.getElementById(a[0]).textContent.includes(a[1])', arg=[el, part], timeout=15000)
        def fits(pg): return pg.evaluate('document.documentElement.scrollWidth <= window.innerWidth')
        shots = os.environ.get('EMR_SHOTS')
        for user, w in (('doc', 1280), ('nurse', 390), ('viewer', 1280)):
            tag = f'[{user} {w}px] '
            ctx, pg, errors, outside = session(user, w)
            if user == 'doc':
                ids = []
                for name in ('Ctxa', 'Ctxb'):
                    pid = pg.evaluate('async (f) => (await api("/patients", { family: f, given: "Dev", gender: "male", birthDate: "1990-01-01" })).body.patient.id', name)
                    st = pg.evaluate('async (id) => (await api("/patients/" + id + "/complaints", { code: "386661006", onset: "2026-12-01" })).status', pid)
                    en = pg.evaluate('async (id) => (await api("/patients/" + id + "/encounters", { class: "AMB" })).status', pid)
                    check(tag + 'fever complaint and encounter recorded', st == 201 and en == 201); ids.append(pid)
                open('/tmp/ctx_ids.json', 'w').write(json.dumps(ids))
            else: ids = json.load(open('/tmp/ctx_ids.json'))
            pid = ids[1] if user == 'nurse' else ids[0]
            open_chart(pg, pid)
            if user in ('doc', 'nurse'):
                said(pg, 'encounterStatus', 'encounter(s)')
                pg.click('button[aria-label^="Open workspace"]')
                said(pg, 'workspaceStatus', 'to capture')
                temp = pg.locator('#workspaceElements li[data-element="core.body-temperature"]')
                check(tag + 'the temperature is asked for, with its input', temp.count() == 1 and pg.is_visible('#ws-core-body-temperature') and '°C' in temp.inner_text())
                check(tag + 'it says it is draft and why it was asked', 'DRAFT' in temp.inner_text() and 'Asked because of' in temp.inner_text())
                check(tag + 'the fever pathway is listed', 'fever' in pg.inner_text('#workspacePathways').lower())
                check(tag + 'no sideways scroll with the workspace open', fits(pg))
                if shots: pg.locator('#workspace').screenshot(path=f'{shots}/workspace-{w}.png')
                pg.click('li[data-element="core.body-temperature"] button')
                check(tag + 'an empty value is refused in words', 'Enter a value' in temp.inner_text())
                pg.fill('#ws-core-body-temperature', '99'); pg.click('li[data-element="core.body-temperature"] button')
                until(pg, '() => document.querySelector("li[data-element] .error").textContent.includes("plausible")', timeout=15000)
                check(tag + 'an implausible value is refused by the server, still listed', pg.locator('#workspaceElements li[data-element="core.body-temperature"]').count() == 1)
                pg.fill('#ws-core-body-temperature', '38.6'); pg.click('li[data-element="core.body-temperature"] button')
                said(pg, 'workspaceStatus', 'Saved Body temperature')
                check(tag + 'saving removes the temperature from the list', pg.locator('#workspaceElements li[data-element="core.body-temperature"]').count() == 0 and 'No element is asked' in pg.inner_text('#workspaceElements'))
                check(tag + 'the pathway is still suggested', 'fever' in pg.inner_text('#workspacePathways').lower())
                check(tag + 'the saved temperature is in the chart vitals', pg.evaluate('async (id) => (await api("/patients/" + id + "/vitals")).body.vitals.length', pid) >= 1)
                check(tag + 'no sideways scroll after saving', fits(pg))
                pg.click('#workspaceClose'); check(tag + 'closed', not pg.is_visible('#workspace'))
                open_chart(pg, pid); said(pg, 'encounterStatus', 'encounter(s)')
                check(tag + 'a reopened chart starts with the workspace closed', not pg.is_visible('#workspace'))
            else:
                said(pg, 'encounterStatus', 'encounter(s)')
                check(tag + 'no Workspace button', pg.locator('button[aria-label^="Open workspace"]').count() == 0)
                status = pg.evaluate('async (id) => (await api("/encounters/x/context")).status', pid)
                check(tag + 'the route refuses a viewer', status == 403)
            check(tag + 'no page error ' + str(errors), not errors); check(tag + 'no outside request ' + str(outside), not outside)
            ctx.close()
        b.close()
finally:
    if srv: srv.terminate()
    time.sleep(0.5); node(ADMINQ % 'DROP DATABASE IF EXISTS'); shutil.rmtree(tmp, ignore_errors=True)
print(f'{ok}/{ok + fail} passed'); sys.exit(1 if fail else 0)

# S14.09d browser check: headless Chromium on the real scripts/serve.js and PostgreSQL, with Marketplace content installed (demo shows drafts).
# "Fill pathway" in the encounter workspace: the fever pathway fills and saves, with a temperature typed into a step. PROTOTYPE. Synthetic data only.
# Needs EMR_TEST_ADMIN_URL and EMR_MARKET_DIR (no VCF needed: the engine is the EMR's own). Run from the repo root: python3 test/browser/encounter-pathway-fill.check.py
import json, os, shutil, socket, subprocess, sys, tempfile, time, urllib.request, uuid
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
def until(pg, js, arg=None, timeout=15000):   # polls: the page's Content-Security-Policy can make wait_for_function fail
    for _ in range(timeout // 100):
        if pg.evaluate(js, arg): return
        pg.wait_for_timeout(100)
    raise TimeoutError(js)
admin = os.environ['EMR_TEST_ADMIN_URL']; market = os.environ['EMR_MARKET_DIR']; db = 'emr_epf_' + uuid.uuid4().hex[:8]; PW = 'correct horse battery'
url = urlparse(admin)._replace(path='/' + db).geturl()
tmp = tempfile.mkdtemp(prefix='emr-epf-'); content = os.path.join(tmp, 'installed')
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
                for name in ('Epfa', 'Epfb'):
                    pid = pg.evaluate('async (f) => (await api("/patients", { family: f, given: "Dev", gender: "male", birthDate: "1990-01-01" })).body.patient.id', name)
                    st = pg.evaluate('async (id) => (await api("/patients/" + id + "/complaints", { code: "386661006", onset: "2026-12-01" })).status', pid)
                    en = pg.evaluate('async (id) => (await api("/patients/" + id + "/encounters", { class: "AMB" })).status', pid)
                    check(tag + 'fever complaint and encounter recorded', st == 201 and en == 201); ids.append(pid)
                open('/tmp/epf_ids.json', 'w').write(json.dumps(ids))
            else: ids = json.load(open('/tmp/epf_ids.json'))
            pid = ids[1] if user == 'nurse' else ids[0]
            open_chart(pg, pid)
            if user in ('doc', 'nurse'):
                said(pg, 'encounterStatus', 'encounter(s)')
                pg.click('button[aria-label^="Open workspace"]')
                said(pg, 'workspaceStatus', 'to capture')
                check(tag + 'the fever pathway has a Fill pathway button', pg.locator('#workspacePathways button[aria-label^="Fill pathway"]').count() >= 1)
                pg.click('#workspacePathways button[aria-label^="Fill pathway"]')
                said(pg, 'pathwayFillStatus', 'Fill the steps')
                check(tag + 'the form opens inside the workspace', pg.evaluate('document.getElementById("workspace").contains(document.getElementById("pathwayFill"))') and pg.is_visible('#pathwayFill'))
                box = pg.locator('[data-value-for="step.recheck"]')
                check(tag + 'the recheck step has a value field, the others have only the choice', box.count() == 1 and pg.locator('[data-value-for]').count() >= 1)
                check(tag + 'the value field says its unit', '°C' in pg.inner_text('#pathwayFields'))
                check(tag + 'no sideways scroll with the form open', fits(pg))
                if shots: pg.locator('#workspace').screenshot(path=f'{shots}/fill-{w}.png')
                pg.click('#pathwayReview'); said(pg, 'pathwayFillStatus', 'Answer at least one step')
                box.fill('abc')
                check(tag + 'typing a value completes its step', pg.eval_on_selector('select[data-link-id="step.recheck"]', 's => s.value') == 'completed')
                pg.select_option('select[data-link-id="step.recheck"]', 'not-done'); pg.click('#pathwayReview')
                until(pg, '() => document.getElementById("pathwayFillStatus").textContent.includes("is completed")', timeout=15000)
                check(tag + 'a value on a step answered not-done is refused in words, nothing to save', not pg.is_visible('#pathwaySave'))
                pg.select_option('select[data-link-id="step.recheck"]', 'completed'); box.fill('99'); pg.click('#pathwayReview'); pg.click('#pathwaySave')
                until(pg, '() => document.getElementById("pathwayFillStatus").textContent.includes("plausible")', timeout=15000)
                check(tag + 'an implausible value is refused by the server, nothing saved', 'Saved' not in pg.inner_text('#pathwayFillStatus') and pg.evaluate('async (id) => (await api("/patients/" + id + "/vitals")).body.vitals.length', pid) == 0)
                box.fill('38.4'); pg.click('#pathwayReview')
                check(tag + 'the review shows the value', 'value 38.4' in pg.inner_text('#pathwaySummary'))
                pg.click('#pathwaySave'); said(pg, 'pathwayFillStatus', 'Saved, version 1')
                check(tag + 'the saved answer is listed with the form still open', 'Recheck' in pg.inner_text('#pathwaySaved') or 'recheck' in pg.inner_text('#pathwaySaved').lower())
                check(tag + 'the temperature is in the chart vitals', pg.evaluate('async (id) => (await api("/patients/" + id + "/vitals")).body.vitals.length', pid) == 1)
                until(pg, '() => !document.querySelector("#workspaceElements li[data-element=\'core.body-temperature\']")', timeout=15000)
                check(tag + 'the checklist no longer asks for the temperature', 'No element is asked' in pg.inner_text('#workspaceElements'))
                check(tag + 'the form is still open after the checklist was read again', pg.is_visible('#pathwayFill'))
                check(tag + 'no sideways scroll after saving', fits(pg))
                pg.click('#workspaceClose'); check(tag + 'closing the workspace closes the form', not pg.is_visible('#workspace') and not pg.is_visible('#pathwayFill'))
                open_chart(pg, pid); said(pg, 'encounterStatus', 'encounter(s)')
                check(tag + 'a reopened chart starts with both closed', not pg.is_visible('#workspace') and not pg.is_visible('#pathwayFill'))
            else:
                said(pg, 'encounterStatus', 'encounter(s)')
                check(tag + 'no Workspace button', pg.locator('button[aria-label^="Open workspace"]').count() == 0)
                status = pg.evaluate('async (id) => (await api("/encounters/x/pathway-form/save", { pathwayId: "fever" })).status', pid)
                check(tag + 'the route refuses a viewer', status == 403)
            check(tag + 'no page error ' + str(errors), not errors); check(tag + 'no outside request ' + str(outside), not outside)
            ctx.close()
        b.close()
finally:
    if srv: srv.terminate()
    time.sleep(0.5); node(ADMINQ % 'DROP DATABASE IF EXISTS'); shutil.rmtree(tmp, ignore_errors=True)
print(f'{ok}/{ok + fail} passed'); sys.exit(1 if fail else 0)

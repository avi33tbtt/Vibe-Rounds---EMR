# S12.10c browser check: headless Chromium on the real scripts/serve.js, a REAL VCF (--demo, plus the Marketplace relation set core.fever-relations)
# and PostgreSQL: the fever pathway is filled, reviewed, saved and changed. PROTOTYPE. Synthetic data only.
# Needs EMR_TEST_ADMIN_URL, EMR_VCF_DIR and EMR_MARKET_DIR. Run from the repo root: python3 test/browser/pathway-fill.check.py
import json, os, socket, subprocess, sys, time, urllib.request, uuid
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
def until(pg, js, arg=None, timeout=15000):   # polls: the page's Content-Security-Policy can make wait_for_function fail
    for _ in range(timeout // 100):
        if pg.evaluate(js, arg): return
        pg.wait_for_timeout(100)
    raise TimeoutError(js)
admin = os.environ['EMR_TEST_ADMIN_URL']; vcfdir = os.environ['EMR_VCF_DIR']; market = os.environ['EMR_MARKET_DIR']; db = 'emr_fill_' + uuid.uuid4().hex[:8]; PW = 'correct horse battery'
url = urlparse(admin)._replace(path='/' + db).geturl()
def node(code): subprocess.run(['node', '-e', code], cwd=root, check=True, env=dict(os.environ, DBURL=url, DB=db, PW=PW))
ADMINQ = "const {Client}=require('pg');(async()=>{const c=new Client({connectionString:process.env.EMR_TEST_ADMIN_URL});await c.connect();await c.query('%s '+process.env.DB);await c.end()})()"
ok = fail = 0
def check(name, cond):
    global ok, fail
    if cond: ok += 1
    else: fail += 1; print('FAIL', name)
node(ADMINQ % 'CREATE DATABASE')
srv = vcf = None
try:
    vcf = subprocess.Popen(['node', '-e', "const h=require('./test/helpers/real-vcf');h.startRealVcf(process.env.EMR_VCF_DIR,{install:{marketDir:process.env.EMR_MARKET_DIR,items:[{kind:'relation',id:'core.fever-relations',version:'0.1.0'}]}}).then(v=>{console.log('URL '+v.baseUrl);process.on('SIGTERM',()=>v.stop().then(()=>process.exit(0)))})"],
        cwd=root, stdout=subprocess.PIPE, text=True, env=dict(os.environ))
    vurl = vcf.stdout.readline().split()[1]
    s = socket.socket(); s.bind(('127.0.0.1', 0)); port = s.getsockname()[1]; s.close(); base = f'http://127.0.0.1:{port}'
    srv = subprocess.Popen(['node', 'scripts/serve.js'], cwd=root, stdout=subprocess.DEVNULL,
        env=dict(os.environ, EMR_DATABASE_URL=url, PORT=str(port), HOST='127.0.0.1', EMR_DOCTOR_USER='doc', EMR_DOCTOR_PASSWORD=PW, EMR_VCF_URL=vurl))
    for _ in range(150):
        try: urllib.request.urlopen(base + '/pathways.js'); break
        except Exception: time.sleep(0.1)
    node("const {Pool}=require('pg');const A=require('./src/auth/accounts');(async()=>{const p=new Pool({connectionString:process.env.DBURL});for(const [u,r] of [['nurse','nurse'],['viewer','viewer'],['lab','lab']])await A.createUser(p,{username:u,password:process.env.PW,role:r});await p.end()})()")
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
        for user, w in (('doc', 1280), ('nurse', 390), ('viewer', 1280), ('lab', 390)):
            tag = f'[{user} {w}px] '
            ctx, pg, errors, outside = session(user, w)
            if user == 'doc':
                ids = []
                for name in ('Feva', 'Fevb'):
                    pid = pg.evaluate('async (f) => (await api("/patients", { family: f, given: "Dev", gender: "male", birthDate: "1990-01-01" })).body.patient.id', name)
                    st = pg.evaluate('async (id) => (await api("/patients/" + id + "/complaints", { code: "386661006", onset: "2026-12-01" })).status', pid)
                    check(tag + 'fever complaint recorded', st == 201); ids.append(pid)
                open('/tmp/pw_fill.json', 'w').write(json.dumps(ids))
            else: ids = json.load(open('/tmp/pw_fill.json'))
            pid = ids[1] if user == 'nurse' else ids[0]
            if user != 'lab': open_chart(pg, pid)
            if user in ('doc', 'nurse'):
                said(pg, 'pathwayStatus', 'suggested pathway')
                pg.click('button[aria-label^="Fill pathway"]')
                said(pg, 'pathwayFillStatus', 'New answers')
                n = pg.locator('#pathwayFields select').count()
                check(tag + 'one choice per step', n >= 2 and 'draft, not reviewed' in pg.inner_text('#pathwayFillTitle'))
                check(tag + 'nothing saved yet', 'No saved answers' in pg.inner_text('#pathwaySaved') and not pg.is_visible('#pathwaySave'))
                pg.click('#pathwayReview'); said(pg, 'pathwayFillStatus', 'at least one step')
                pg.locator('#pathwayFields select').nth(0).select_option('in-progress')
                pg.click('#pathwayReview'); check(tag + 'review lists the answer', 'In progress' in pg.inner_text('#pathwaySummary') and pg.is_visible('#pathwaySave'))
                pg.locator('#pathwayFields select').nth(0).select_option('completed')
                check(tag + 'a changed answer takes back the review', not pg.is_visible('#pathwaySave'))
                pg.click('#pathwayReview'); pg.click('#pathwaySave')
                said(pg, 'pathwayFillStatus', 'Saved, version 1')
                check(tag + 'saved answers shown', 'version 1' in pg.inner_text('#pathwaySaved') and 'Completed' in pg.inner_text('#pathwaySaved'))
                pg.click('#pathwaySaved button')
                pg.locator('#pathwayFields select').nth(1).select_option('not-done')
                pg.click('#pathwayReview'); pg.click('#pathwaySave')
                said(pg, 'pathwayFillStatus', 'Saved, version 2')
                check(tag + 'one saved record, now version 2', pg.locator('#pathwaySaved > li').count() == 1 and 'Not done' in pg.inner_text('#pathwaySaved'))
                check(tag + 'no sideways scroll with the form open', fits(pg))
                if shots: pg.locator('#pathways').screenshot(path=f'{shots}/pathway-{w}.png')
                pg.click('#close'); open_chart(pg, pid); said(pg, 'pathwayStatus', 'suggested pathway')
                check(tag + 'reopened chart starts closed', not pg.is_visible('#pathwayFill'))
                pg.click('button[aria-label^="Fill pathway"]'); said(pg, 'pathwayFillStatus', 'New answers')
                check(tag + 'saved answers survive a reopen', 'version 2' in pg.inner_text('#pathwaySaved'))
                pg.click('#tab-coding'); pg.click('#queueReload'); said(pg, 'uncodedStatus', 'step(s) without a code')   # read at sign-in, so read again
                check(tag + 'S12.10d4: the uncoded steps are listed, with no button', 'Measure and record the temperature' in pg.inner_text('#uncodedRows') and pg.locator('#uncodedRows button').count() == 0)
                check(tag + 'no sideways scroll on the Coding tab', fits(pg))
            else:
                pg.wait_for_timeout(1500)
                check(tag + 'no Fill pathway button', not pg.is_visible('#pathways') and pg.locator('button[aria-label^="Fill pathway"]').count() == 0)
            check(tag + 'no page error ' + str(errors), not errors); check(tag + 'no outside request ' + str(outside), not outside)
            ctx.close()
        b.close()
finally:
    if srv: srv.terminate()
    if vcf: vcf.terminate()
    time.sleep(0.5); node(ADMINQ % 'DROP DATABASE IF EXISTS')
print(f'{ok}/{ok + fail} passed'); sys.exit(1 if fail else 0)

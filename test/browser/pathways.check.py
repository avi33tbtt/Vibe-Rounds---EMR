# S5.14c browser check: headless Chromium on the real scripts/serve.js, a REAL VCF (--demo, shipped relations activated, plus the real Marketplace relation set
# dm.pathway-relations installed by VCF's own installer and activated) and PostgreSQL. Shows the "Suggested pathways" block of S5.14b.
# PROTOTYPE. Synthetic data only. Needs EMR_TEST_ADMIN_URL, EMR_VCF_DIR and EMR_MARKET_DIR (a Marketplace clone). Run from the repo root: python3 test/browser/pathways.check.py
import json, os, socket, subprocess, sys, time, urllib.request, uuid
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
def until(pg, js, arg=None, timeout=15000):   # polls: the page's Content-Security-Policy can make wait_for_function fail
    for _ in range(timeout // 100):
        if pg.evaluate(js, arg): return
        pg.wait_for_timeout(100)
    raise TimeoutError(js)
admin = os.environ['EMR_TEST_ADMIN_URL']; vcfdir = os.environ['EMR_VCF_DIR']; market = os.environ['EMR_MARKET_DIR']; db = 'emr_ui_' + uuid.uuid4().hex[:8]; PW = 'correct horse battery'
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
    vcf = subprocess.Popen(['node', '-e', "const h=require('./test/helpers/real-vcf');h.startRealVcf(process.env.EMR_VCF_DIR,{install:{marketDir:process.env.EMR_MARKET_DIR,items:[{kind:'relation',id:'dm.pathway-relations',version:'0.1.0'}]}}).then(v=>{console.log('URL '+v.baseUrl);process.on('SIGTERM',()=>v.stop().then(()=>process.exit(0)))})"],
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
        # (user, width): doctor 1200 px and nurse 375 px see the pathway; viewer and lab never ask.
        for user, w in (('doc', 1200), ('nurse', 375), ('viewer', 1200), ('lab', 375)):
            tag = f'[{user} {w}px] '
            ctx, pg, errors, outside = session(user, w)
            doc = user == 'doc'
            if doc:
                dm = pg.evaluate('async (f) => (await api("/patients", { family: f, given: "Dev", gender: "male", birthDate: "1970-01-01" })).body.patient.id', 'Diab' + str(w))
                fv = pg.evaluate('async (f) => (await api("/patients", { family: f, given: "Dev", gender: "male", birthDate: "1990-01-01" })).body.patient.id', 'Fev' + str(w))
                st = pg.evaluate('async (id) => (await api("/patients/" + id + "/problems", { code: "44054006", onset: "2020-01-01" })).status', dm)
                check(tag + 'DM2 problem recorded ' + str(st), st == 201)
                st = pg.evaluate('async (id) => (await api("/patients/" + id + "/complaints", { code: "386661006", onset: "2026-12-01" })).status', fv)
                check(tag + 'fever complaint recorded', st == 201)
                ids = {'dm': dm, 'fv': fv}; open('/tmp/pw_ids.json', 'w').write(json.dumps(ids))
            else: ids = json.load(open('/tmp/pw_ids.json'))
            if user != 'lab': open_chart(pg, ids['dm'])   # lab may not read a chart at all (403), so it can only be shown to have no block
            if user in ('doc', 'nurse'):
                said(pg, 'pathwayStatus', 'suggested pathway')
                check(tag + 'block visible', pg.is_visible('#pathways'))
                rows = pg.inner_text('#pathwayRows')
                check(tag + 'DM2 chart shows the dm pathway with version, review state and DEMO', 'Pathway dm' in rows and 'version 0.1.0' in rows and 'draft' in rows and 'DEMO' in rows)
                check(tag + 'S12.09c: why suggested and the numbered steps are shown', 'Why suggested:' in rows and '1. Documentation' in rows and pg.locator('#pathwayRows ol.pathway-steps li').count() >= 1)
                check(tag + 'S12.10c: one Fill pathway button per row, form closed', pg.locator('#pathwayRows button').count() == pg.locator('#pathwayRows > li').count() and not pg.is_visible('#pathwayFill'))
                pg.click('#close'); open_chart(pg, ids['fv'])
                said(pg, 'pathwayStatus', 'No pathways suggested')
                check(tag + 'fever chart shows no pathway', pg.locator('#pathwayRows li').count() == 0)
            else:
                pg.wait_for_timeout(1500)
                check(tag + 'no pathway block and nothing shown', not pg.is_visible('#pathways') and pg.locator('#pathwayRows li').count() == 0)
            check(tag + 'no sideways scroll', fits(pg))
            check(tag + 'no page error ' + str(errors), not errors); check(tag + 'no outside request ' + str(outside), not outside)
            ctx.close()
        b.close()
finally:
    if srv: srv.terminate()
    if vcf: vcf.terminate()
    time.sleep(0.5); node(ADMINQ % 'DROP DATABASE IF EXISTS')
print(f'{ok}/{ok + fail} passed'); sys.exit(1 if fail else 0)

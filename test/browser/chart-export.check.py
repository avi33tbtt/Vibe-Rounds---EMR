# S8.12b browser check (chart download button): headless Chromium on the real scripts/serve.js and PostgreSQL. PROTOTYPE. Synthetic data only.
# Needs EMR_TEST_ADMIN_URL. Run from the repo root: python3 test/browser/chart-export.check.py
import json, os, socket, subprocess, sys, time, urllib.request, uuid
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
node(ADMINQ % 'CREATE DATABASE')
srv = None
try:
    s = socket.socket(); s.bind(('127.0.0.1', 0)); port = s.getsockname()[1]; s.close(); base = f'http://127.0.0.1:{port}'
    srv = subprocess.Popen(['node', 'scripts/serve.js'], cwd=root, stdout=subprocess.DEVNULL,
        env=dict(os.environ, EMR_DATABASE_URL=url, PORT=str(port), HOST='127.0.0.1', EMR_DOCTOR_USER='doc', EMR_DOCTOR_PASSWORD=PW))
    for _ in range(150):
        try: urllib.request.urlopen(base + '/chart-export.js'); break
        except Exception: time.sleep(0.1)
    node("const {Pool}=require('pg');const A=require('./src/auth/accounts');(async()=>{const p=new Pool({connectionString:process.env.DBURL});for(const r of ['nurse','viewer','lab'])await A.createUser(p,{username:r,password:process.env.PW,role:r});await p.end()})()")
    with sync_playwright() as p:
        b = p.chromium.launch()
        for w in (1200, 375):
            tag = f'[{w}px] '; family = f'Export{w}'
            def session(user):
                ctx = b.new_context(viewport={'width': w, 'height': 850}, accept_downloads=True); pg = ctx.new_page(); errors, outside = [], []
                pg.on('pageerror', lambda e: errors.append(str(e)))
                pg.on('request', lambda q: outside.append(q.url) if not q.url.startswith((base, 'data:', 'blob:')) else None)
                pg.goto(base); pg.fill('#username', user); pg.fill('#password', PW); pg.press('#password', 'Enter')
                pg.wait_for_selector('#shell', state='visible')
                return ctx, pg, errors, outside
            def open_chart(pg, pid):
                pg.evaluate('async (id) => { const r = await api("/patients/" + id + "/chart"); open_(r.body.patient); }', pid)
                pg.wait_for_selector('#opened', state='visible')
            def fits(pg): return pg.evaluate('document.documentElement.scrollWidth <= window.innerWidth')
            ctx, pg, errors, outside = session('doc')
            pid = pg.evaluate('async (f) => (await api("/patients", { family: f, given: "Asha", gender: "female", birthDate: "1970-03-05" })).body.patient.id', family)
            check(tag + 'no button before a chart is open', not pg.is_visible('#exportChart'))
            open_chart(pg, pid)
            check(tag + 'doctor sees the button', pg.is_visible('#exportChart') and pg.inner_text('#exportChart') == 'Download chart (FHIR)' and fits(pg))
            with pg.expect_download() as d: pg.click('#exportChart')
            dl = d.value
            text = open(dl.path(), encoding='utf-8').read()
            route = pg.evaluate('async (id) => await (await fetch("/api/patients/" + id + "/fhir-export")).text()', pid)
            check(tag + 'file name', dl.suggested_filename == f'chart-{pid}.json')
            check(tag + 'file equals the route Bundle', text == route and json.loads(text)['resourceType'] == 'Bundle')
            check(tag + 'status said', 'downloaded' in pg.inner_text('#exportStatus'))
            pg.click('#close'); check(tag + 'closing hides the button and clears the status', not pg.is_visible('#exportChart') and pg.inner_text('#exportStatus') == '')
            check(tag + 'no page error ' + str(errors), not errors); check(tag + 'no outside request', not outside)
            ctx.close()
            for user in ('nurse', 'viewer', 'lab'):
                c2, p2, e2, o2 = session(user)
                if user == 'lab': check(tag + 'lab is refused the chart', p2.evaluate('async (id) => (await api("/patients/" + id + "/chart")).status', pid) == 403)
                else: open_chart(p2, pid)
                check(tag + user + ' does not see the button', not p2.is_visible('#exportChart') and not e2 and not o2)
                c2.close()
        b.close()
finally:
    if srv: srv.terminate(); srv.wait()
    node(ADMINQ % 'DROP DATABASE')
print(f'{ok}/{ok + fail} passed'); sys.exit(1 if fail else 0)

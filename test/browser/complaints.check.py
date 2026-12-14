# S4.08b browser check: headless Chromium on the real scripts/serve.js and PostgreSQL. PROTOTYPE. Synthetic data only.
# Needs EMR_TEST_ADMIN_URL. Run from the repo root: python3 test/browser/complaints.check.py
import json, os, socket, subprocess, sys, time, urllib.request, uuid
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
def until(pg, js, arg=None, timeout=15000):   # polls: the page's Content-Security-Policy can make wait_for_function fail
    for _ in range(timeout // 100):
        if pg.evaluate(js, arg): return
        pg.wait_for_timeout(100)
    raise TimeoutError(js)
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
        try: urllib.request.urlopen(base + '/complaints.js'); break
        except Exception: time.sleep(0.1)
    node("const {Pool}=require('pg');const A=require('./src/auth/accounts');(async()=>{const p=new Pool({connectionString:process.env.DBURL});for(const r of ['nurse','viewer','lab'])await A.createUser(p,{username:r,password:process.env.PW,role:r});await p.end()})()")
    with sync_playwright() as p:
        b = p.chromium.launch()
        for w in (1200, 375):
            tag = f'[{w}px] '; family = f'Complaint{w}'
            def session(user):
                ctx = b.new_context(viewport={'width': w, 'height': 850}); pg = ctx.new_page(); errors, outside = [], []
                pg.on('pageerror', lambda e: errors.append(str(e)))
                pg.on('request', lambda q: outside.append(q.url) if not q.url.startswith((base, 'data:')) else None)
                pg.goto(base); pg.fill('#username', user); pg.fill('#password', PW); pg.press('#password', 'Enter')
                pg.wait_for_selector('#shell', state='visible')
                return ctx, pg, errors, outside
            def open_chart(pg, pid):
                pg.evaluate('async (id) => { const r = await api("/patients/" + id + "/chart"); open_(r.body.patient); }', pid)
                pg.wait_for_selector('#opened', state='visible')
            def said(pg, el, part): until(pg, 'a => document.getElementById(a[0]).textContent.includes(a[1])', arg=[el, part])
            def fits(pg): return pg.evaluate('document.documentElement.scrollWidth <= window.innerWidth')
            ctx, pg, errors, outside = session('doc')
            pid = pg.evaluate('async (f) => (await api("/patients", { family: f, given: "Asha", gender: "female", birthDate: "1970-03-05" })).body.patient.id', family)
            open_chart(pg, pid); said(pg, 'complaintStatus', 'No complaints')
            check(tag + 'Complaints is above Problems', pg.evaluate('[...document.querySelectorAll("#opened h4")].map(h => h.textContent).slice(0, 2).join()') == 'Complaints,Problems')
            pg.click('#addComplaint summary'); pg.fill('#complaintQ', 'fev'); pg.press('#complaintQ', 'Enter'); said(pg, 'complaintFound', 'found')
            check(tag + 'nothing chosen by default, unverified said', pg.input_value('#complaintConcept') == '' and 'unverified' in pg.inner_text('#complaintConcept'))
            pg.select_option('#complaintConcept', '386661006'); pg.fill('#complaintOnset', '2026-12-01')
            pg.focus('#complaintForm button'); pg.keyboard.press('Enter'); said(pg, 'complaintStatus', '1 complaint')
            row = pg.inner_text('#complaintRows')
            check(tag + 'added by keyboard with onset', 'Fever' in row and '2026-12-01' in row)
            check(tag + 'form closed after saving', not pg.evaluate('document.getElementById("addComplaint").open'))
            check(tag + 'not a problem', 'No problems' in pg.inner_text('#problemStatus'))
            check(tag + 'no sideways scroll', fits(pg))
            pg.once('dialog', lambda d: d.dismiss()); pg.click('#complaintRows button')
            check(tag + 'dismissing keeps it', pg.locator('#complaintRows tr').count() == 1)
            # someone else corrects it first: the stale button gets a message and the list is read again
            other = pg.evaluate('async (id) => { const c = (await api("/patients/" + id + "/complaints")).body.complaints[0]; return (await api("/patients/" + id + "/complaints/" + c.id + "/entered-in-error", { expectedVersion: c.version })).status; }', pid)
            pg.once('dialog', lambda d: d.accept()); pg.click('#complaintRows button'); said(pg, 'complaintStatus', 'No complaints')
            check(tag + 'stale correction said in words', other == 200 and pg.inner_text('#complaintError') != '')
            pg.click('#addComplaint summary'); pg.fill('#complaintQ', 'cough'); pg.press('#complaintQ', 'Enter'); said(pg, 'complaintFound', 'found')
            pg.select_option('#complaintConcept', '49727002'); pg.click('#complaintForm button'); said(pg, 'complaintStatus', '1 complaint')
            for user, writes in (('nurse', False), ('viewer', False)):
                c2, p2, e2, o2 = session(user); open_chart(p2, pid); said(p2, 'complaintStatus', '1 complaint')
                check(tag + user + ' reads, no controls', p2.locator('#complaintRows button').count() == 0 and not p2.is_visible('#addComplaint') and fits(p2) and not e2 and not o2)
                c2.close()
            c3, p3, e3, o3 = session('lab')
            p3.evaluate('id => document.dispatchEvent(new CustomEvent("chart", { detail: { id } }))', pid); said(p3, 'complaintStatus', 'not loaded')
            check(tag + 'lab sees none', p3.locator('#complaintRows tr').count() == 0 and not e3); c3.close()
            pg.once('dialog', lambda d: d.accept()); pg.click('#complaintRows button'); said(pg, 'complaintStatus', 'No complaints')
            check(tag + 'corrected', pg.inner_text('#complaintError') == '')
            pg.click('#close'); check(tag + 'closing clears', pg.evaluate('document.getElementById("complaintStatus").textContent') == '')
            check(tag + 'no page error ' + str(errors), not errors); check(tag + 'no outside request', not outside)
            ctx.close()
        b.close()
finally:
    if srv: srv.terminate(); srv.wait()
    node(ADMINQ % 'DROP DATABASE')
print(f'{ok}/{ok + fail} passed'); sys.exit(1 if fail else 0)

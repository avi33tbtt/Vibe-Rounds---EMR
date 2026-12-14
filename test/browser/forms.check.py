# S5.07e/f, S5.08b, S5.15 browser check: headless Chromium on the real scripts/serve.js, a REAL VCF (--demo, shipped relations activated) and PostgreSQL.
# PROTOTYPE. Synthetic data only. Needs EMR_TEST_ADMIN_URL and EMR_VCF_DIR. Run from the repo root: python3 test/browser/forms.check.py
import json, os, socket, subprocess, sys, time, urllib.request, uuid
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
def until(pg, js, arg=None, timeout=15000):   # polls: the page's Content-Security-Policy can make wait_for_function fail
    for _ in range(timeout // 100):
        if pg.evaluate(js, arg): return
        pg.wait_for_timeout(100)
    raise TimeoutError(js)
admin = os.environ['EMR_TEST_ADMIN_URL']; vcfdir = os.environ['EMR_VCF_DIR']; db = 'emr_ui_' + uuid.uuid4().hex[:8]; PW = 'correct horse battery'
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
    vcf = subprocess.Popen(['node', '-e', "const h=require('./test/helpers/real-vcf');h.startRealVcf(process.env.EMR_VCF_DIR).then(v=>{console.log('URL '+v.baseUrl);process.on('SIGTERM',()=>v.stop().then(()=>process.exit(0)))})"],
        cwd=root, stdout=subprocess.PIPE, text=True, env=dict(os.environ))
    vurl = vcf.stdout.readline().split()[1]
    s = socket.socket(); s.bind(('127.0.0.1', 0)); port = s.getsockname()[1]; s.close(); base = f'http://127.0.0.1:{port}'
    srv = subprocess.Popen(['node', 'scripts/serve.js'], cwd=root, stdout=subprocess.DEVNULL,
        env=dict(os.environ, EMR_DATABASE_URL=url, PORT=str(port), HOST='127.0.0.1', EMR_DOCTOR_USER='doc', EMR_DOCTOR_PASSWORD=PW, EMR_VCF_URL=vurl))
    for _ in range(150):
        try: urllib.request.urlopen(base + '/forms.js'); break
        except Exception: time.sleep(0.1)
    node("const {Pool}=require('pg');const A=require('./src/auth/accounts');(async()=>{const p=new Pool({connectionString:process.env.DBURL});await A.createUser(p,{username:'nurse',password:process.env.PW,role:'nurse'});await p.end()})()")
    with sync_playwright() as p:
        b = p.chromium.launch()
        for w in (1200, 375):
            tag = f'[{w}px] '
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
            def said(pg, el, part): until(pg, 'a => document.getElementById(a[0]).textContent.includes(a[1])', arg=[el, part], timeout=15000)
            def fits(pg): return pg.evaluate('document.documentElement.scrollWidth <= window.innerWidth')
            ctx, pg, errors, outside = session('doc')
            pid = pg.evaluate('async (f) => (await api("/patients", { family: f, given: "Dev", gender: "male", birthDate: "1990-01-01" })).body.patient.id', f'Fever{w}')
            open_chart(pg, pid); said(pg, 'formStatus', 'No forms suggested')
            # S5.15: a fever COMPLAINT (no diagnosis) gets the temperature form
            st = pg.evaluate('async (id) => (await api("/patients/" + id + "/complaints", { code: "386661006", onset: "2026-12-01" })).status', pid)
            check(tag + 'complaint recorded', st == 201)
            pg.click('#close'); open_chart(pg, pid); said(pg, 'formStatus', 'suggested form')
            rows = pg.inner_text('#formRows')
            check(tag + 'temperature form suggested from a complaint, DEMO said', 'body-temperature' in rows and 'DEMO' in rows)
            until(pg, '() => !["", "Loading…"].includes(document.getElementById("problemStatus").textContent)', timeout=15000)   # the list loads on its own
            check(tag + 'no problem was created', 'No problems' in pg.inner_text('#problemStatus'))
            pg.click('#formRows button'); pg.wait_for_selector('#formOpen', state='visible'); pg.wait_for_selector('#formFields input')
            check(tag + 'form fields shown', pg.locator('#formFields input[data-link-id]').count() >= 1 and fits(pg))
            check(tag + 'Check form button shown', pg.is_visible('#formExtract'))
            pg.locator('#formFields input[data-link-id]').first.fill('38.6')
            pg.click('#formExtract'); said(pg, 'formExtractStatus', 'observation(s) read')
            check(tag + 'nothing saved yet', 'Nothing is saved yet' in pg.inner_text('#formExtractStatus'))
            pg.click('#formSave'); said(pg, 'formSaveStatus', 'Tick at least one')
            check(tag + 'save with nothing ticked refused, form kept', pg.locator('#formFields input').count() >= 1)
            pg.locator('#formExtracted input[type=checkbox]').first.check(); pg.click('#formSave'); said(pg, 'formSaveStatus', 'Saved')
            check(tag + 'saved with source', 'with their source' in pg.inner_text('#formSaveStatus'))
            obs = pg.evaluate('async (id) => (await api("/patients/" + id + "/vitals")).status', pid)
            pg.click('#close'); open_chart(pg, pid); said(pg, 'formStatus', 'No forms suggested')
            check(tag + 'not suggested twice after the form is saved', 'body-temperature' not in pg.inner_text('#formRows'))
            # S5.08b: the case download
            with pg.expect_download() as d: pg.click('#caseExport')
            data = json.load(open(d.value.path()))
            check(tag + 'case Bundle downloaded, complaint inside as an Observation', data.get('resourceType') == 'Bundle' and any(e['resource']['resourceType'] == 'Observation' and any(c.get('code') == 'complaint' for k in e['resource'].get('category', []) for c in k.get('coding', [])) for e in data['entry']))
            check(tag + 'no sideways scroll', fits(pg))
            c2, p2, e2, o2 = session('nurse'); open_chart(p2, pid)
            until(p2, 'document.getElementById("formStatus").textContent !== ""', timeout=15000)
            check(tag + 'nurse cannot save', p2.locator('#formSave:visible').count() == 0 and not e2 and not o2); c2.close()
            check(tag + 'no page error ' + str(errors), not errors); check(tag + 'no outside request', not outside)
            ctx.close()
        b.close()
finally:
    if srv: srv.terminate()
    if vcf: vcf.terminate()
    time.sleep(0.5); node(ADMINQ % 'DROP DATABASE IF EXISTS')
print(f'{ok}/{ok + fail} passed'); sys.exit(1 if fail else 0)

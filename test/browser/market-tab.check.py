# S18.04 browser check: headless Chromium on the real scripts/serve.js and PostgreSQL, with the real Marketplace clone as source. Admin sees the
# Marketplace tab at 1280 and 390 px: not synced, Sync, items by type, Install and Uninstall each asked in the page (Cancel changes nothing), a refusal in words.
# A doctor never sees the tab. PROTOTYPE. Synthetic data only. Needs EMR_TEST_ADMIN_URL and EMR_MARKET_DIR. Optional PW_CHROMIUM (path to a Chromium).
# Run from the repo root: python3 test/browser/market-tab.check.py
import os, socket, subprocess, sys, tempfile, time, urllib.request, uuid
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
def until(pg, js, arg=None, timeout=15000):   # polls: the page's Content-Security-Policy can make wait_for_function fail
    for _ in range(timeout // 100):
        if pg.evaluate(js, arg): return
        pg.wait_for_timeout(100)
    raise TimeoutError(js)
admin = os.environ['EMR_TEST_ADMIN_URL']; market = os.environ['EMR_MARKET_DIR']; db = 'emr_ui_' + uuid.uuid4().hex[:8]; PW = 'correct horse battery'
url = urlparse(admin)._replace(path='/' + db).geturl(); tmp = tempfile.mkdtemp(prefix='emr-mtab-')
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
        env=dict(os.environ, EMR_DATABASE_URL=url, PORT=str(port), HOST='127.0.0.1', EMR_DOCTOR_USER='doc', EMR_DOCTOR_PASSWORD=PW,
                 EMR_MARKET_SOURCE=market, EMR_MARKET_MODE='demo', EMR_MARKET_CACHE_DIR=tmp + '/cache', EMR_CONTENT_DIR=tmp + '/installed'))
    for _ in range(150):
        try: urllib.request.urlopen(base + '/market.js'); break
        except Exception: time.sleep(0.1)
    node("const {Pool}=require('pg');const A=require('./src/auth/accounts');(async()=>{const p=new Pool({connectionString:process.env.DBURL});await A.createUser(p,{username:'boss',password:process.env.PW,role:'admin'});await p.end()})()")
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path=os.environ.get('PW_CHROMIUM') or None, args=['--no-sandbox'])
        def session(user, w):
            ctx = b.new_context(viewport={'width': w, 'height': 850}); pg = ctx.new_page(); errors, outside = [], []
            pg.on('pageerror', lambda e: errors.append(str(e)))
            pg.on('request', lambda q: outside.append(q.url) if not q.url.startswith((base, 'data:')) else None)
            pg.goto(base); pg.fill('#username', user); pg.fill('#password', PW); pg.press('#password', 'Enter')
            pg.wait_for_selector('#shell', state='visible')
            return ctx, pg, errors, outside
        def status(pg, part): until(pg, 'p => document.getElementById("marketStatus").textContent.includes(p)', arg=part)
        def fits(pg): return pg.evaluate('document.documentElement.scrollWidth <= window.innerWidth')
        def row(pg, title): return pg.locator('#marketGroups tr', has=pg.locator('td', has_text=title)).first
        # a doctor never sees the tab
        ctx, pg, errors, outside = session('doc', 1280); pg.wait_for_timeout(800)
        check('doctor: no Marketplace tab', not pg.is_visible('#tab-market')); check('doctor: no page error', not errors); ctx.close()
        first = True
        for w in (1280, 390):
            tag = f'[admin {w}px] '
            ctx, pg, errors, outside = session('boss', w)
            check(tag + 'tab visible', pg.is_visible('#tab-market'))
            pg.click('#tab-market'); pg.wait_for_selector('#panel-market', state='visible')
            if first:
                status(pg, 'has not been synced')
                check(tag + 'not synced: no groups', pg.locator('#marketGroups section').count() == 0)
                pg.click('#marketSync'); status(pg, 'first time')
            else:
                status(pg, 'items offered'); pg.click('#marketSync'); status(pg, 'up to date')
            status(pg, 'items offered')
            check(tag + 'items grouped by type', pg.locator('#marketGroups section').count() >= 3 and 'Packs (' in pg.inner_text('#marketGroups'))
            check(tag + 'no sideways scroll after sync', fits(pg))
            dm = pg.locator('#marketGroups section', has=pg.locator('h3', has_text='Packs')).locator('tr', has_text='Type 2 diabetes').first
            if first:
                dm.get_by_role('button', name='Install').click()
                check(tag + 'install asks in the page', pg.is_visible('#marketAsk') and pg.inner_text('#marketAskText').startswith('Install Type 2 diabetes'))
                pg.click('#marketNo'); check(tag + 'cancel closes the question', not pg.is_visible('#marketAsk'))
                check(tag + 'cancel installed nothing', 'Installed' not in pg.inner_text('#marketGroups'))
                dm.get_by_role('button', name='Install').click(); pg.click('#marketYes')
                status(pg, 'installed.'); until(pg, 'document.getElementById("marketGroups").textContent.includes("Installed")')
                check(tag + 'pack shows Installed', 'Installed' in dm.inner_text())
                # a part of an installed pack cannot be uninstalled alone: refusal in words
                part = pg.locator('#marketGroups section', has=pg.locator('h3', has_text='Encyclopedia elements')).locator('tr', has_text='Installed').first
                part.get_by_role('button', name='Uninstall').click(); pg.click('#marketYes')
                until(pg, 'document.getElementById("marketError").textContent.includes("part of an installed pack")')
                check(tag + 'refusal in words', 'uninstall the pack first' in pg.inner_text('#marketError'))
                check(tag + 'refused part still installed', 'Installed' in pg.locator('#marketGroups section', has=pg.locator('h3', has_text='Encyclopedia elements')).inner_text())
            else:
                check(tag + 'pack still Installed after reload', 'Installed' in dm.inner_text())
                dm.get_by_role('button', name='Uninstall').click()
                check(tag + 'uninstall asks in the page', pg.inner_text('#marketAskText').startswith('Uninstall Type 2 diabetes'))
                pg.click('#marketNo'); check(tag + 'cancel kept it installed', 'Installed' in dm.inner_text())
                dm.get_by_role('button', name='Uninstall').click(); pg.click('#marketYes'); status(pg, 'uninstalled.')
                until(pg, 'p => !document.querySelector("#marketGroups section").textContent.includes("Installed")')
                check(tag + 'pack no longer Installed', 'Installed' not in pg.locator('#marketGroups section', has=pg.locator('h3', has_text='Packs')).inner_text())
            check(tag + 'no sideways scroll', fits(pg))
            check(tag + 'no page error ' + str(errors), not errors); check(tag + 'no outside request ' + str(outside), not outside)
            if w == 1280: pg.screenshot(path=os.environ.get('MARKET_SHOT', '/tmp/market-1280.png'), full_page=True)
            else: pg.screenshot(path=os.environ.get('MARKET_SHOT_SMALL', '/tmp/market-390.png'), full_page=True)
            ctx.close(); first = False
        b.close()
finally:
    if srv: srv.terminate(); srv.wait()
    node((ADMINQ % 'DROP DATABASE IF EXISTS').replace("process.env.DB)", "process.env.DB+' WITH (FORCE)')"))
print(f'market-tab checks: {ok} ok, {fail} failed')
sys.exit(1 if fail else 0)

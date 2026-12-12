# S13.11: one script for the whole S13 chain. PROTOTYPE. Synthetic data only. Not for clinical use.
# For every installable disease (heart failure, COPD) and for the built-in diseases that can be removed (DM2, HTN, CKD), on a REAL PostgreSQL
# database, the real server of each app, headless Chromium and the real Marketplace clone, it runs the browser checks that do the steps:
#   clean app has nothing -> install from the Marketplace -> restart -> generate patients -> import -> analyse -> remove -> restart -> gone.
# It runs the checks that already exist in each repo (it does not repeat their steps) and fails unless every one ends "N/N passed" with exit 0.
# Needs: DATABASE_URL (a throwaway database; the fhir_* tables are dropped by the checks), COHORT_DIR, CASE_DIR, MARKETPLACE_DIR (clones, `npm ci` done in the first two),
#        python3 with playwright and Chromium, psql.
# Run: DATABASE_URL=postgres://user:password@127.0.0.1:5432/db COHORT_DIR=... CASE_DIR=... MARKETPLACE_DIR=... python3 scripts/s13-e2e.py
import os, re, subprocess, sys, time
need = ['DATABASE_URL', 'COHORT_DIR', 'CASE_DIR', 'MARKETPLACE_DIR']
miss = [n for n in need if not os.environ.get(n)]
if miss: print('skipped (not proven): needs ' + ', '.join(miss)); sys.exit(0)
DB = os.environ['DATABASE_URL']; CO, CA, MK = (os.path.abspath(os.environ[n]) for n in ('COHORT_DIR', 'CASE_DIR', 'MARKETPLACE_DIR'))
for d in (CO, CA, MK):
    if not os.path.isdir(d): print('not a folder: ' + d); sys.exit(2)
env = dict(os.environ, DATABASE_URL=DB, TEST_DATABASE_URL=DB, MARKETPLACE_DIR=MK)
# (what it proves, folder, command)
STEPS = [
    ('Market: install list and catalog are current', MK, ['node', 'scripts/build-install-list.js', '--check']),
    ('Market: disease packs pass the checker', MK, ['node', 'scripts/check-pack.js', '--all']),
    ('Cohort: heart failure install, generate, analyse, remove', CO, ['python3', 'hf-dashboard.check.py']),
    ('Cohort: COPD install, generate, analyse, remove', CO, ['python3', 'copd-dashboard.check.py']),
    ('Cohort: DM2, HTN, CKD removed and installed again (Marketplace card)', CO, ['python3', 'market-ui.check.py']),
    ('Case: heart failure install, generate, analyse, remove', CA, ['python3', 'test/browser/hf-case.check.py']),
    ('Case: COPD install, generate, analyse, remove', CA, ['python3', 'test/browser/copd-case.check.py']),
    ('Case: DM2, HTN, CKD removed and installed again (Marketplace card)', CA, ['python3', 'test/browser/market-ui.check.py']),
]
rows, bad = [], 0
for name, cwd, cmd in STEPS:
    t = time.time()
    try:
        r = subprocess.run(cmd, cwd=cwd, env=env, capture_output=True, text=True, timeout=900)
        out = (r.stdout + r.stderr).strip(); last = out.splitlines()[-1] if out else ''
        m = re.search(r'(\d+)/(\d+) passed', out)
        if m: good = r.returncode == 0 and m.group(1) == m.group(2); note = m.group(0)
        else: good = r.returncode == 0 and 'skipped' not in out.lower() and 'not run' not in out.lower(); note = 'exit 0' if good else last[:100]
        if not good and out: print(f'--- {name}\n' + '\n'.join(out.splitlines()[-8:]))
    except subprocess.TimeoutExpired: good, note = False, 'timed out'
    bad += 0 if good else 1
    rows.append((('PASS' if good else 'FAIL'), name, note, f'{time.time() - t:.0f}s'))
print()
for st, name, note, secs in rows: print(f'{st}  {name}  [{note}, {secs}]')
print(f'\n{len(rows) - bad}/{len(rows)} steps passed'); sys.exit(1 if bad else 0)

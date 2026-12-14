#!/bin/bash
# S0.12: every scripted browser check of the EMR, VCF, Cohort and Case apps. PROTOTYPE. Synthetic data only.
# Run from the EMR root:  bash scripts/browser-checks.sh
# Needs: PostgreSQL (EMR_TEST_ADMIN_URL, a superuser; databases bc_* are dropped and made again), psql, Python and Node
# Playwright with Chromium, `npm ci` done in the EMR, Cohort and Case repos, and EMR_VCF_DIR, EMR_MARKET_DIR,
# EMR_COHORT_DIR, EMR_CASE_DIR (clones). A check that fails, or says it skipped itself, fails the run.
set -u
: "${EMR_TEST_ADMIN_URL:?}" "${EMR_VCF_DIR:?}" "${EMR_MARKET_DIR:?}" "${EMR_COHORT_DIR:?}" "${EMR_CASE_DIR:?}"
EMR="$(cd "$(dirname "$0")/.." && pwd)"
export MARKETPLACE_DIR="$EMR_MARKET_DIR"
LOG="$(mktemp -d)"; failed=()

fresh() {   # an empty database; prints its URL
  psql -q "$EMR_TEST_ADMIN_URL" -c "DROP DATABASE IF EXISTS $1 WITH (FORCE)" -c "CREATE DATABASE $1" >&2 || exit 1
  echo "${EMR_TEST_ADMIN_URL%/*}/$1"
}
run() {     # run <name> <dir> <command...>
  local name=$1 dir=$2; shift 2
  if (cd "$dir" && timeout 600 "$@") > "$LOG/$name.log" 2>&1 && ! grep -qiE '^(skipped|[a-z ]+ checks not run)|_URL not set' "$LOG/$name.log"; then
    echo "ok    $name"
  else
    echo "FAIL  $name"; tail -40 "$LOG/$name.log"; failed+=("$name")
  fi
}

for f in "$EMR"/test/browser/*.check.py; do run "emr-$(basename "$f" .check.py)" "$EMR" python3 "$f"; done

for f in "$EMR_VCF_DIR"/scripts/ui-check-*; do
  case "$f" in *.py) run "vcf-$(basename "$f")" "$EMR_VCF_DIR" python3 "$f";; *.js) run "vcf-$(basename "$f")" "$EMR_VCF_DIR" node "$f";; esac
done

for f in "$EMR_COHORT_DIR"/*.check.py; do
  name=$(basename "$f" .check.py)
  [ "$name" = code-picker-modal ] && continue      # needs a running, seeded server: below
  url=$(fresh bc_cohort)
  run "cohort-$name" "$EMR_COHORT_DIR" env TEST_DATABASE_URL="$url" python3 "$f"
done

# code-picker-modal: the steps of its .check.sh, on the database already running (that script needs root)
url=$(fresh bc_picker); auth=${url#*://}; auth=${auth%@*}; hostport=${url#*@}; hostport=${hostport%%/*}
db=(DB_HOST="${hostport%:*}" DB_PORT="${hostport#*:}" DB_USER="${auth%%:*}" DB_PASSWORD="${auth#*:}" DB_NAME=bc_picker DB_SSL=false)
(cd "$EMR_COHORT_DIR" && exec env "${db[@]}" PORT=3001 AUTH_DISABLED=true IMPORT_PASSWORD=pw node server.js) > "$LOG/picker-server.log" 2>&1 &
server=$!
sleep 6
run cohort-code-picker-seed "$EMR_COHORT_DIR" env "${db[@]}" node code-picker-modal.seed.js
run cohort-code-picker-modal "$EMR_COHORT_DIR" python3 code-picker-modal.check.py "$LOG/code-picker-modal.json"
kill "$server" 2>/dev/null

for f in "$EMR_CASE_DIR"/test/browser/*.check.py; do
  url=$(fresh bc_case)
  run "case-$(basename "$f" .check.py)" "$EMR_CASE_DIR" env DATABASE_URL="$url" python3 "$f"
done

echo; echo "${#failed[@]} failed: ${failed[*]:-none}"
[ ${#failed[@]} -eq 0 ]

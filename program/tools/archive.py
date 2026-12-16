#!/usr/bin/env python3
"""Move finished rows and logs out of the files read each session, into program/TRACKER_ARCHIVE.md.

  python3 program/tools/archive.py          move them (safe to run again)
  python3 program/tools/archive.py --check  change nothing; fail if something should be moved
The archive is only appended to. Run by .github/workflows/tracker-archive.yml on every push to main.
"""
import datetime, pathlib, re, sys

ROOT = pathlib.Path(__file__).resolve().parents[2]
PROG = ROOT / 'program'
ARCHIVE = PROG / 'TRACKER_ARCHIVE.md'
DONE = 'Done (full text in the archive, do not read): '
NEXT_MAX = 600  # characters allowed in the NEXT line of TRACKER.md

TABLE = re.compile(r'^\| *\[x\] *([^|]*)\|([^|]*)\|')
BULLET = re.compile(r'^( *)[-*] \[x\] +(\S+)')
OPEN = re.compile(r'^ *[-*] \[[ ~!]\]|^\| *\[[ ~!]\]')


def split_done(lines):
    """Return (kept lines, moved lines, ids of moved rows)."""
    kept, moved, ids, i = [], [], [], 0
    while i < len(lines):
        line = lines[i]
        row, bullet = TABLE.match(line), BULLET.match(line)
        if row:
            moved.append(line)
            ids.append('/'.join(c.strip().strip('*') for c in row.groups() if c.strip()))
            i += 1
            continue
        if bullet:
            indent, j = len(bullet[1]), i + 1
            while j < len(lines) and lines[j].strip() and len(lines[j]) - len(lines[j].lstrip()) > indent:
                j += 1
            # A finished parent with an unfinished sub-row stays until the sub-row is done.
            if not any(OPEN.match(x) for x in lines[i + 1:j]):
                block = lines[i:j]
                moved += block
                ids += [m[2].strip('*') for m in map(BULLET.match, block) if m]
                i = j
                continue
        kept.append(line)
        i += 1
    return kept, moved, ids


def add_ids(lines, ids):
    for n, line in enumerate(lines):
        if line.startswith(DONE):
            lines[n] = line + ', ' + ', '.join(ids)
            return lines
    while lines and not lines[-1].strip():
        lines.pop()
    return lines + ['', DONE + ', '.join(ids)]


def split_log(lines):
    """Take the data rows of the '## Recent log' table of TRACKER.md."""
    kept, moved, in_log = [], [], False
    for line in lines:
        if line.startswith('## '):
            in_log = line.startswith('## Recent log')
        if in_log and re.match(r'^\| *20\d\d-', line):
            moved.append(line)
        else:
            kept.append(line)
    return kept, moved


def counts(lines, plans):
    """Recompute Done / total in the milestone table from the plan files."""
    for n, line in enumerate(lines):
        m = re.match(r'^(\| *(M\d+) *\|[^|]*\|) *\d+ */ *\d+ *(\|.*)$', line)
        if m and m[2] in plans:
            done, left = plans[m[2]]
            lines[n] = f'{m[1]} {done} / {done + left} {m[3]}'
    return lines


def run(check):
    changes, archived, plans = {}, [], {}
    for path in sorted(PROG.glob('plan/M*.md')) + sorted(PROG.glob('tracker/*.md')):
        old = path.read_text(encoding='utf-8')
        kept, moved, ids = split_done(old.split('\n'))
        if moved:
            kept = add_ids(kept, ids)
            archived += ['', f'### {path.relative_to(PROG)}', *moved]
            changes[path] = '\n'.join(kept).rstrip('\n') + '\n'
        if path.parent.name == 'plan':
            done = sum(len(x[len(DONE):].split(', ')) for x in kept if x.startswith(DONE))
            plans[path.stem] = (done, sum(1 for x in kept if OPEN.match(x)))

    index = PROG / 'TRACKER.md'
    old = index.read_text(encoding='utf-8')
    kept, log = split_log(old.split('\n'))
    if log:
        archived += ['', '### Log lines from TRACKER.md', *log]
    new = '\n'.join(counts(kept, plans))
    if new != old:
        changes[index] = new

    long_next = [x for x in new.split('\n') if x.startswith('**NEXT') and len(x) > NEXT_MAX]
    if long_next:
        print(f'TRACKER.md: the NEXT line is {len(long_next[0])} characters (limit {NEXT_MAX}). '
              'Keep only the next row there; put history in the log.')

    if check:
        for path in changes:
            print(f'not archived: {path.relative_to(ROOT)}')
        return 1 if changes or long_next else 0

    if archived:
        today = datetime.date.today().isoformat()
        with ARCHIVE.open('a', encoding='utf-8') as f:
            f.write('\n'.join(['', f'## Archived {today} by tools/archive.py', *archived]) + '\n')
    for path, text in changes.items():
        path.write_text(text, encoding='utf-8')
        print(f'updated: {path.relative_to(ROOT)}')
    return 1 if long_next else 0


if __name__ == '__main__':
    sys.exit(run('--check' in sys.argv[1:]))

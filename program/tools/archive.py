#!/usr/bin/env python3
"""Move finished rows and logs out of the files read each session, into program/TRACKER_ARCHIVE.md.

  python3 program/tools/archive.py          move them (safe to run again)
  python3 program/tools/archive.py --check  change nothing; fail if something should be moved
Build notes inside the rows that stay in program/tracker/ move to program/logs/<same name>.md, and the row becomes one short line.
The archive and the logs are only appended to. Run by .github/workflows/tracker-archive.yml on every push to main.
"""
import datetime, pathlib, re, sys

ROOT = pathlib.Path(__file__).resolve().parents[2]
PROG = ROOT / 'program'
ARCHIVE = PROG / 'TRACKER_ARCHIVE.md'
DONE = 'Done (full text in the archive, do not read): '
ROW = re.compile(r'^( *[-*] \[([ ~!x])\] +\*\*[^*]+\*\*)(.*)$')
NOTE = re.compile(r'^ *[-*] (Sized|Found) 20\d\d-')
# Where the build log starts inside a row that is still to do.
LOG_START = re.compile(r'\s*(\*\*)?(?:DONE 20\d\d|BUILT\b|WRITTEN\b|Built[: ]|All built|Open 20\d\d-)')
TITLE_MAX = 160
NEXT_MAX = 600  # characters allowed in the NEXT line of TRACKER.md
CHUNK_MAX = 4500  # bytes; a larger tracker file is reported so it gets split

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


def shorten(line, tag):
    """Return the row without its build log. A built or finished row keeps only its first sentence."""
    row = ROW.match(line)
    if not row or line.endswith(tag):
        return line
    head, status, text = row.groups()
    if status in '~x':
        text = re.sub(r'\*\*[^*]*(Split|split|Audit|DONE|BUILT|WRITTEN|Owner)[^*]*\*\*', '', text)
        text = re.sub(r'^\s*(BUILT|WRITTEN) [^:]*:', '', text)
        owner = re.match(r'^(\s*(?:\[[^\]]*\]|\([^)]*\))(?:\s*\([^)]*\))*)?\s*(.*)$', text)
        who, rest = owner[1] or '', owner[2]
        title = re.split(r'(?<=[^.]{3}\.) |;? Size [SML]\b| Done when|' + LOG_START.pattern, rest)[0].strip()
        if len(title) > TITLE_MAX:
            title = title[:TITLE_MAX].rsplit(' ', 1)[0] + ' …'
        short = f'{head}{who} {title}'.rstrip()
    else:
        start = LOG_START.search(text)
        if not start:
            return line
        short = (head + text[:start.start()]).rstrip()
    return short + tag if len(short) + len(tag) < len(line) else line


def stage_name(path):
    """tracker/S34.md and its chunks tracker/S34/S34-01.md both belong to S34.md."""
    return path.name if path.parent.name == 'tracker' else f'{path.parent.name}.md'


def split_notes(path, lines):
    """Return (kept lines, log lines) for one tracker file or chunk. LATER is a list of notes and stays as it is."""
    name = stage_name(path)
    if name == 'LATER.md':
        return lines, []
    tag, kept, log = f' Log: `logs/{name}`', [], []
    for line in lines:
        if NOTE.match(line):
            log.append(line)
            continue
        short = shorten(line, tag)
        if short != line:
            log.append(line)
        kept.append(short)
    return kept, log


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
    changes, archived, plans, logs = {}, [], {}, {}
    done_ids = {}  # stage index file -> ids finished in its chunks
    # Chunks come first, so their finished ids can be added to the index read after them.
    for path in (sorted(PROG.glob('plan/M*.md')) + sorted(PROG.glob('tracker/*/*.md'))
                 + sorted(PROG.glob('tracker/*.md'))):
        old = path.read_text(encoding='utf-8')
        kept, moved, ids = split_done(old.split('\n'))
        chunk = path.parent.parent.name == 'tracker'
        if chunk:
            done_ids.setdefault(PROG / 'tracker' / stage_name(path), []).extend(ids)
        elif done_ids.get(path):
            kept = add_ids(kept, done_ids[path])
        if moved:
            if not chunk:
                kept = add_ids(kept, ids)
            archived += ['', f'### {path.relative_to(PROG)}', *moved]
        if chunk or path.parent.name == 'tracker':
            kept, notes = split_notes(path, kept)
            if notes:
                logs.setdefault(stage_name(path), []).extend(notes)
        if '\n'.join(kept).rstrip('\n') != old.rstrip('\n'):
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

    for path in sorted(PROG.glob('tracker/**/*.md')):
        size = len(changes.get(path, path.read_text(encoding='utf-8')).encode())
        if size > CHUNK_MAX:
            print(f'{path.relative_to(ROOT)}: {size} bytes (limit {CHUNK_MAX}). Split it into chunks.')

    if check:
        for path in changes:
            print(f'not archived: {path.relative_to(ROOT)}')
        return 1 if changes or long_next else 0

    if archived:
        today = datetime.date.today().isoformat()
        with ARCHIVE.open('a', encoding='utf-8') as f:
            f.write('\n'.join(['', f'## Archived {today} by tools/archive.py', *archived]) + '\n')
    for name, notes in logs.items():
        target = PROG / 'logs' / name
        target.parent.mkdir(exist_ok=True)
        new_file = not target.exists()
        with target.open('a', encoding='utf-8') as f:
            if new_file:
                f.write(f'# Build log for tracker/{name} (do not read unless a row needs it)\n')
            f.write('\n'.join(['', f'## {datetime.date.today().isoformat()}', *notes]) + '\n')
    for path, text in changes.items():
        path.write_text(text, encoding='utf-8')
        print(f'updated: {path.relative_to(ROOT)}')
    return 1 if long_next else 0


if __name__ == '__main__':
    sys.exit(run('--check' in sys.argv[1:]))

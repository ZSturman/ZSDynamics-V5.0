"""Run one Blender render as a watched job, and report on jobs that are running or abandoned.

    python3 render_job.py run --id big-bang --script render_film.py -- --frames 30-150:2
    python3 render_job.py run --id robot -- --sequence "Walking:1-25x2"      # render_showcase.py
    python3 render_job.py status                                              # all jobs

`run` starts Blender in its own process group and stays in the foreground until Blender exits,
so whoever launched it (a terminal, or an agent's background task) is told when it really ends.
To wait from elsewhere, wait on the PID in docs/showcase/<id>.job.json (`kill -0 <pid>`).
Never wait with `pgrep -f "<command text>"`: the waiting shell's own command line contains the
text, so it matches itself and waits forever.

The job is stopped (whole process group) if no PROGRESS/Saved line appears for --stall seconds,
or after --timeout seconds overall. The outcome is written to the job file and the exit code:
0 ok, 1 Blender failed, 2 stalled, 3 timed out, 4 interrupted (the runner was signalled; it
stops Blender first). `status` checks the recorded PIDs and reports abandoned jobs (Blender gone
without a result), orphaned ones (runner gone, Blender still running) and Blender processes that
no job started.
"""
import argparse
import json
import os
import re
import signal
import subprocess
import sys
import time
from datetime import datetime
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = Path(os.environ.get('MODEL_COLLECTION_ROOT', HERE.parents[2] / '_Collections' / '3D Models Collection')).expanduser().resolve()
SHOW = ROOT / 'docs/showcase'
BLENDER = os.environ.get('BLENDER', '/Applications/Blender.app/Contents/MacOS/Blender')
PROGRESS = re.compile(rb'^(PROGRESS |.*\| Saved: )')
DONE = re.compile(rb'^(SHOWCASE_OK|FILM_OK) ')


def now() -> str:
    return datetime.now().isoformat(timespec='seconds')


def alive(pid: int) -> bool:
    try:
        os.kill(pid, 0)
    except ProcessLookupError:
        return False
    except PermissionError:
        return True
    return True


def write(path: Path, data: dict) -> None:
    tmp = path.with_suffix('.tmp')
    tmp.write_text(json.dumps(data, indent=1))
    tmp.replace(path)  # readers never see a half-written job file


def stop(proc) -> None:
    try:
        os.killpg(proc.pid, signal.SIGTERM)
        proc.wait(30)
    except subprocess.TimeoutExpired:
        os.killpg(proc.pid, signal.SIGKILL)
        proc.wait()
    except ProcessLookupError:
        proc.wait()


class Interrupted(Exception):
    pass


def run(opts, extra):
    log_path = SHOW / f'{opts.id}.render.log'
    job_path = SHOW / f'{opts.id}.job.json'
    SHOW.mkdir(parents=True, exist_ok=True)
    if job_path.exists():
        old = json.loads(job_path.read_text())
        if old.get('state') == 'running' and alive(old['pid']):
            sys.exit(f"{opts.id}: already rendering as PID {old['pid']}")
    cmd = [BLENDER, '--background', '--factory-startup', '--disable-autoexec', '--python', str(HERE / opts.script), '--', '--id', opts.id, *extra]
    log = open(log_path, 'ab')
    log.write(f'\n=== {now()} {" ".join(cmd)}\n'.encode())
    log.flush()
    proc = subprocess.Popen(cmd, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, start_new_session=True)

    def interrupted(signum, _frame):
        raise Interrupted(signal.Signals(signum).name)
    for sig in (signal.SIGTERM, signal.SIGINT, signal.SIGHUP):  # never leave Blender running unwatched
        signal.signal(sig, interrupted)
    job = {'id': opts.id, 'pid': proc.pid, 'runner_pid': os.getpid(), 'script': opts.script, 'args': extra,
           'log': str(log_path), 'stall_seconds': opts.stall, 'started': now(), 'state': 'running',
           'progress': None, 'last_progress_at': now()}
    write(job_path, job)
    os.set_blocking(proc.stdout.fileno(), False)
    start = last = time.monotonic()
    buf, ok, state = b'', False, None
    try:
        while True:
            chunk = proc.stdout.read() or b''
            if chunk:
                log.write(chunk)
                log.flush()
                buf += chunk
                *lines, buf = buf.split(b'\n')
                for line in lines:
                    if PROGRESS.match(line):
                        last = time.monotonic()
                        job.update(progress=line.decode(errors='replace')[-160:], last_progress_at=now())
                        write(job_path, job)
                        if line.startswith(b'PROGRESS'):
                            print(line.decode(errors='replace'), flush=True)
                    ok = ok or bool(DONE.match(line))
            if proc.poll() is not None and not chunk:
                break
            t = time.monotonic()
            if t - last > opts.stall:
                state = 'stalled'
            elif t - start > opts.timeout:
                state = 'timed-out'
            if state:
                stop(proc)
                break
            time.sleep(opts.poll)
    except Interrupted as exc:
        state = 'interrupted'
        job['signal'] = str(exc)
        stop(proc)
    state = state or ('ok' if ok and proc.returncode == 0 else 'failed')
    job.update(state=state, returncode=proc.returncode, ended=now())
    write(job_path, job)
    log.write(f'=== {now()} job {state} (exit {proc.returncode})\n'.encode())
    log.close()
    print(f'{opts.id}: {state} (exit {proc.returncode}); {job.get("progress") or "no progress lines"}')
    sys.exit(EXIT[state])


EXIT = {'ok': 0, 'failed': 1, 'stalled': 2, 'timed-out': 3, 'interrupted': 4}


def describe(job: dict) -> str:
    """What a job file means now, checking the recorded processes rather than trusting `state`."""
    if job['state'] != 'running':
        return job['state']
    if not alive(job['pid']):
        return 'abandoned: Blender is gone and no result was recorded'
    if job.get('runner_pid') and not alive(job['runner_pid']):
        return f"orphaned: Blender PID {job['pid']} is running with no runner watching it"
    quiet = (datetime.now() - datetime.fromisoformat(job['last_progress_at'])).total_seconds()
    if quiet > job.get('stall_seconds', 900):
        return f'running, but no new frame for {quiet:.0f}s'
    return 'running'


def blender_processes() -> list[str]:
    # Match the executable name (comm), not the command text: a shell whose command line mentions
    # Blender would otherwise count as a render, the same self-match that broke pgrep -f waits.
    procs = subprocess.run(['ps', '-axo', 'pid=,etime=,comm='], capture_output=True, text=True).stdout.splitlines()
    return [s.strip() for s in procs if s.rstrip().endswith('/Blender')]


def status(_opts, _extra):
    jobs = [json.loads(p.read_text()) for p in sorted(SHOW.glob('*.job.json'))]
    watched = {j['pid'] for j in jobs if j['state'] == 'running'}
    for j in jobs:
        print(f"{j['id']:<22} {describe(j):<12} pid {j['pid']:<7} started {j['started']}  {j.get('progress') or ''}")
    procs = blender_processes()
    unknown = [s for s in procs if int(s.split()[0]) not in watched]
    print(f'{len(jobs)} job files; Blender processes: {len(procs)}, not started by a job: {len(unknown)}')
    for s in unknown:
        print('  ', s[:200])


ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
sub = ap.add_subparsers(dest='cmd', required=True)
r = sub.add_parser('run')
r.add_argument('--id', required=True)
r.add_argument('--script', default='render_showcase.py', choices=['render_showcase.py', 'render_film.py'])
r.add_argument('--stall', type=int, default=900, help='seconds without a new frame before stopping (default 900)')
r.add_argument('--timeout', type=int, default=6 * 3600, help='overall limit in seconds (default 6 h)')
r.add_argument('--poll', type=float, default=1.0, help=argparse.SUPPRESS)
sub.add_parser('status')
argv = sys.argv[1:]
extra = argv[argv.index('--') + 1:] if '--' in argv else []
opts = ap.parse_args(argv[:argv.index('--')] if '--' in argv else argv)
{'run': run, 'status': status}[opts.cmd](opts, extra)

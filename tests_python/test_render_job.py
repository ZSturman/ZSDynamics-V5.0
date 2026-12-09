"""Regression tests for the 3D collection render tooling (tools/model-collection).

A December 2026 render finished, but two `pgrep -f` wait loops matched their own command line and
waited for about 20 hours. These tests cover the replacement: render_job.py tracks the real PID,
stops stalled, timed-out and interrupted renders, and reports abandoned and orphaned jobs.
They also check that a resumed render keeps complete frames and re-renders truncated or missing ones.
"""
import json
import os
import shutil
import signal
import subprocess
import sys
import textwrap
import time
from pathlib import Path

import pytest

TOOLS = Path(__file__).resolve().parents[1] / 'tools' / 'model-collection'
sys.path.insert(0, str(TOOLS))
from frames import png_complete  # noqa: E402

BLENDER = '/Applications/Blender.app/Contents/MacOS/Blender'

FAKE_BLENDER = textwrap.dedent('''\
    #!/usr/bin/env python3
    import sys, time
    args = sys.argv[sys.argv.index('--') + 1:]
    mode = args[args.index('--mode') + 1]
    def say(line):
        print(line, flush=True)
    if mode == 'ok':
        for i in range(1, 4):
            say(f'PROGRESS {i}/3 frame {i}')
        say('FILM_OK test 3')
    elif mode == 'fail':
        say('PROGRESS 1/3 frame 1')
        sys.exit(1)
    elif mode == 'no-ok':
        say('PROGRESS 1/1 frame 1')
    elif mode == 'stall':
        say('PROGRESS 1/3 frame 1')
        time.sleep(60)
    elif mode == 'busy':  # keeps making progress, never finishes
        for i in range(600):
            say(f'PROGRESS {i}/600 frame {i}')
            time.sleep(0.2)
''')


@pytest.fixture
def env(tmp_path):
    fake = tmp_path / 'fake-blender'
    fake.write_text(FAKE_BLENDER)
    fake.chmod(0o755)
    root = tmp_path / 'collection'
    (root / 'docs/showcase').mkdir(parents=True)
    return {**os.environ, 'MODEL_COLLECTION_ROOT': str(root), 'BLENDER': str(fake)}, root


def run_job(env, *args, timeout=60):
    return subprocess.run([sys.executable, str(TOOLS / 'render_job.py'), *args], env=env,
                          capture_output=True, text=True, timeout=timeout)


def job_file(root, job_id='test'):
    return json.loads((root / 'docs/showcase' / f'{job_id}.job.json').read_text())


def alive(pid):
    try:
        os.kill(pid, 0)
    except ProcessLookupError:
        return False
    return True


def wait_gone(pid, seconds=10):
    end = time.time() + seconds
    while time.time() < end:
        try:  # reap if it is our child, otherwise just poll
            os.waitpid(pid, os.WNOHANG)
        except ChildProcessError:
            pass
        if not alive(pid):
            return True
        time.sleep(0.1)
    return False


def test_completed_render_is_ok(env):
    e, root = env
    result = run_job(e, 'run', '--id', 'test', '--poll', '0.1', '--', '--mode', 'ok')
    assert result.returncode == 0, result.stdout + result.stderr
    job = job_file(root)
    assert job['state'] == 'ok' and job['progress'].startswith('PROGRESS 3/3')
    assert 'FILM_OK' in (root / 'docs/showcase/test.render.log').read_text()


@pytest.mark.parametrize('mode', ['fail', 'no-ok'])
def test_failed_or_unconfirmed_render_is_failed(env, mode):
    e, root = env
    result = run_job(e, 'run', '--id', 'test', '--poll', '0.1', '--', '--mode', mode)
    assert result.returncode == 1
    assert job_file(root)['state'] == 'failed'


def test_stalled_render_is_stopped(env):
    e, root = env
    start = time.time()
    result = run_job(e, 'run', '--id', 'test', '--stall', '2', '--poll', '0.1', '--', '--mode', 'stall')
    assert result.returncode == 2
    assert time.time() - start < 20
    job = job_file(root)
    assert job['state'] == 'stalled'
    assert wait_gone(job['pid'])


def test_overall_timeout_stops_a_render_that_keeps_progressing(env):
    e, root = env
    result = run_job(e, 'run', '--id', 'test', '--timeout', '2', '--poll', '0.1', '--', '--mode', 'busy')
    assert result.returncode == 3
    assert job_file(root)['state'] == 'timed-out'
    assert wait_gone(job_file(root)['pid'])


def test_interrupted_runner_stops_blender(env):
    e, root = env
    runner = subprocess.Popen([sys.executable, str(TOOLS / 'render_job.py'), 'run', '--id', 'test', '--poll', '0.1',
                               '--', '--mode', 'busy'], env=e, stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
    path = root / 'docs/showcase/test.job.json'
    end = time.time() + 15
    while time.time() < end and not (path.exists() and job_file(root).get('progress')):
        time.sleep(0.1)
    blender_pid = job_file(root)['pid']
    runner.send_signal(signal.SIGTERM)
    assert runner.wait(30) == 4
    job = job_file(root)
    assert job['state'] == 'interrupted' and job['signal'] == 'SIGTERM'
    assert wait_gone(blender_pid)


def test_second_run_refuses_while_first_is_rendering(env):
    e, root = env
    first = subprocess.Popen([sys.executable, str(TOOLS / 'render_job.py'), 'run', '--id', 'test', '--poll', '0.1',
                              '--', '--mode', 'busy'], env=e, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        end = time.time() + 15
        while time.time() < end and not (root / 'docs/showcase/test.job.json').exists():
            time.sleep(0.1)
        second = run_job(e, 'run', '--id', 'test', '--', '--mode', 'ok')
        assert second.returncode != 0 and 'already rendering' in second.stderr
    finally:
        first.send_signal(signal.SIGTERM)
        first.wait(30)


def write_job(root, **fields):
    job = {'id': 'test', 'pid': 0, 'state': 'running', 'started': '2026-12-09T00:00:00',
           'last_progress_at': time.strftime('%Y-%m-%dT%H:%M:%S'), 'stall_seconds': 900, **fields}
    (root / 'docs/showcase/test.job.json').write_text(json.dumps(job))


def status(env):
    return run_job(env, 'status').stdout


def test_status_reports_abandoned_job(env):
    e, root = env
    gone = subprocess.Popen(['true'])
    gone.wait()
    write_job(root, pid=gone.pid)
    assert 'abandoned' in status(e)


def test_status_reports_orphaned_and_quiet_jobs(env):
    e, root = env
    sleeper = subprocess.Popen(['sleep', '30'])
    gone = subprocess.Popen(['true'])
    gone.wait()
    try:
        write_job(root, pid=sleeper.pid, runner_pid=gone.pid)
        assert 'orphaned' in status(e)
        write_job(root, pid=sleeper.pid, runner_pid=os.getpid(), stall_seconds=5,
                  last_progress_at='2026-12-09T00:00:00')
        assert 'no new frame' in status(e)
        write_job(root, pid=sleeper.pid, runner_pid=os.getpid())
        assert 'running' in status(e) and 'abandoned' not in status(e)
    finally:
        sleeper.kill()
        sleeper.wait()


def test_status_does_not_count_shells_that_mention_blender(env):
    e, _ = env
    shell = subprocess.Popen(['/bin/sh', '-c', 'sleep 30 # /Applications/Blender.app/Contents/MacOS/Blender --background'])
    try:
        assert 'not started by a job: 0' in status(e) or str(shell.pid) not in status(e)
        assert str(shell.pid) not in status(e)
    finally:
        shell.kill()
        shell.wait()


def make_png(path, size=8):
    from PIL import Image
    Image.new('RGB', (size, size), (200, 40, 40)).save(path)


def test_png_complete(tmp_path):
    good = tmp_path / 'good.png'
    make_png(good)
    assert png_complete(good)
    cut = tmp_path / 'cut.png'
    cut.write_bytes(good.read_bytes()[:-20])
    assert not png_complete(cut)
    empty = tmp_path / 'empty.png'
    empty.write_bytes(b'')
    assert not png_complete(empty)
    other = tmp_path / 'other.png'
    other.write_bytes(b'not a png at all, but long enough to pass a size check')
    assert not png_complete(other)
    assert not png_complete(tmp_path / 'missing.png')


@pytest.mark.skipif(not Path(BLENDER).exists(), reason='Blender is not installed')
def test_film_render_resumes_and_redoes_truncated_frames(tmp_path):
    root = tmp_path / 'collection'
    (root / 'catalog').mkdir(parents=True)
    (root / 'docs/showcase').mkdir(parents=True)
    scene_file = root / 'scene.blend'
    subprocess.run([BLENDER, '-b', '--factory-startup', '--python-expr', textwrap.dedent(f'''\
        import bpy
        s = bpy.context.scene
        s.frame_start, s.frame_end = 1, 6
        cube = bpy.data.objects['Cube']
        for f, x in ((1, -1), (6, 1)):
            cube.location.x = x
            cube.keyframe_insert('location', frame=f)
        s.render.engine = 'BLENDER_WORKBENCH'
        bpy.ops.wm.save_as_mainfile(filepath={str(scene_file)!r})
    ''')], check=True, capture_output=True, timeout=120)
    (root / 'catalog/models.json').write_text(json.dumps({'models': [
        {'id': 'tiny', 'source': 'scene.blend', 'film': {'camera': 'Camera', 'frames': '1-6:1'}}]}))
    e = {**os.environ, 'MODEL_COLLECTION_ROOT': str(root), 'BLENDER': BLENDER}
    args = ['run', '--id', 'tiny', '--script', 'render_film.py', '--poll', '0.2', '--', '--res', '64', '--samples', '1']
    first = run_job(e, *args, timeout=300)
    assert first.returncode == 0, first.stdout + first.stderr
    film = root / 'docs/showcase/tiny/film'
    frames = [film / f'{n:04d}.png' for n in range(1, 7)]
    assert all(png_complete(f) for f in frames)
    assert json.loads((film / 'DONE.json').read_text())['count'] == 6
    assert not list(film.glob('.*partial*'))

    # Simulate an interrupted render: frame 3 cut off mid-write, frame 5 never written.
    frames[2].write_bytes(frames[2].read_bytes()[:40])
    frames[4].unlink()
    kept = {f: f.stat().st_mtime_ns for f in frames if f not in (frames[2], frames[4])}
    time.sleep(1.1)
    second = run_job(e, *args, timeout=300)
    assert second.returncode == 0, second.stdout + second.stderr
    assert all(png_complete(f) for f in frames)
    assert {f: f.stat().st_mtime_ns for f in kept} == kept  # complete frames were not re-rendered
    progress = [line for line in second.stdout.splitlines() if line.startswith('PROGRESS')]
    assert [line.split()[3] for line in progress if line.endswith(' kept')] == ['1', '2', '4', '6']
    shutil.rmtree(root)

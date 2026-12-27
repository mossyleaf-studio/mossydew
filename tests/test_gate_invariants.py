import os
import shutil
import signal
import subprocess
import sys
import tempfile
import time
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parents[1] / "bin"))
import gate


FAKE_DOCKER = """#!/usr/bin/env python3
import os
import sys
import time
from pathlib import Path

state, args = Path(os.environ["STATE"]), sys.argv[1:]
containers, networks = state / "containers", state / "networks"


def option(flag):
    return args[args.index(flag) + 1]


def labelled(directory):
    wanted = option("--filter").removeprefix("label=")
    print(*[path.name for path in directory.iterdir() if path.read_text() == wanted], sep="\\n")


if args[0] == "run":
    (containers / option("--name")).write_text(option("--label") if "--label" in args else "")
elif args[:2] == ["network", "create"]:
    (networks / args[-1]).write_text(option("--label") if "--label" in args else "")
elif args[0] == "rm":
    for name in args[2:]:
        (containers / name).unlink(missing_ok=True)
elif args[:2] == ["network", "rm"]:
    (networks / args[2]).unlink(missing_ok=True)
elif args[0] == "ps":
    labelled(containers)
elif args[:2] == ["network", "ls"]:
    labelled(networks)
elif args[0] == "exec" and "isolation.php" in args[-1]:
    (state / ("checking-" + os.environ["RUN"])).touch()
    while (state / ("hold-" + os.environ["RUN"])).exists():
        time.sleep(0.02)
elif args[0] == "exec" and "cache:warmup" in args[-1]:
    sys.exit(int(os.environ.get("FAIL_UP", "0")))
"""


class InvariantsRunTest(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.root = Path(directory.name)
        for part in ("state/containers", "state/networks", "bin"):
            (self.root / part).mkdir(parents=True)
        (self.root / "bin/docker").write_text(FAKE_DOCKER)
        (self.root / "bin/docker").chmod(0o755)
        for tree in ("one", "two"):
            (self.root / tree / "vendor").mkdir(parents=True)
            (self.root / tree / gate.INVARIANTS).mkdir(parents=True)
            shutil.copy(Path(__file__).parents[1] / gate.INVARIANTS / "run", self.root / tree / gate.INVARIANTS)

    def start(self, tree, run, hold=True, **env):
        if hold:
            (self.root / "state" / f"hold-{run}").touch()
        env = {**os.environ, "PATH": f"{self.root}/bin:{os.environ['PATH']}", "STATE": str(self.root / "state"), "RUN": run, **env}
        process = subprocess.Popen(
            [self.root / tree / gate.INVARIANTS / "run", "isolation"], env=env, start_new_session=True,
            stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
        )
        self.addCleanup(self.kill, process)
        deadline = time.monotonic() + 20
        while hold and not (self.root / "state" / f"checking-{run}").exists():
            self.assertLess(time.monotonic(), deadline)
            time.sleep(0.02)
        return process

    def kill(self, process):
        try:
            os.killpg(process.pid, signal.SIGKILL)
        except (ProcessLookupError, PermissionError):
            pass
        process.wait()

    def finish(self, process, run):
        (self.root / "state" / f"hold-{run}").unlink(missing_ok=True)
        return process.wait(20)

    def left(self):
        return {path.name for path in (self.root / "state").glob("*/*")}

    def test_overlapping_runs_leave_each_other_alone(self):
        for other in ("two", "one"):
            with self.subTest(other=other):
                first = self.start("one", f"first-{other}")
                mine = self.left()
                second = self.start(other, f"second-{other}")
                both = self.left()
                self.assertEqual(2 * len(mine), len(both))
                self.assertEqual(0, self.finish(second, f"second-{other}"))
                self.assertEqual(mine, self.left())
                self.assertEqual(0, self.finish(first, f"first-{other}"))
                self.assertEqual(set(), self.left())

    def test_a_run_that_fails_while_starting_removes_what_it_created(self):
        self.assertNotEqual(0, self.start("one", "failing", hold=False, FAIL_UP="1").wait(20))
        self.assertEqual(set(), self.left())

    def test_an_interrupted_run_removes_what_it_created(self):
        for sent in (signal.SIGINT, signal.SIGTERM, signal.SIGHUP):
            with self.subTest(sent=sent.name):
                process = self.start("one", sent.name)
                os.killpg(process.pid, sent)
                process.wait(20)
                self.assertEqual(set(), self.left())

    def test_the_next_run_removes_what_a_killed_run_of_its_worktree_left(self):
        self.kill(self.start("two", "elsewhere"))
        elsewhere = self.left()
        running = self.start("one", "running")
        others = self.left()
        self.kill(self.start("one", "killed"))
        self.assertGreater(len(self.left()), len(others))
        self.assertEqual(0, self.start("one", "next", hold=False).wait(20))
        self.assertEqual(others, self.left())
        self.assertEqual(0, self.finish(running, "running"))
        self.assertEqual(elsewhere, self.left())

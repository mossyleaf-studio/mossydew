import contextlib
import io
import os
import shutil
import signal
import subprocess
import sys
import tempfile
import time
import unittest
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).parents[1] / "bin"))
import ci_plan
import gate

CHECKS = ["cs", "phpstan", "deptrac", "audit", "crap", "test-js"]
PHP = ["cs", "phpstan", "deptrac", "crap"]
TIMING = "test-timing"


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


class GateTest(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.root = Path(directory.name)

    def names(self, *changed):
        return [name for name, _, _ in gate.steps(list(changed), CHECKS, [TIMING], {})]

    def test_a_change_runs_what_its_pull_request_runs_and_the_invariants(self):
        self.assertCountEqual(["rules"], self.names("docs/a.md", "tests/test_gate.py"))
        self.assertCountEqual(["rules", *PHP, TIMING, "e2e", "invariants"], self.names("src/Domain/Planning/Task.php"))
        self.assertCountEqual(["rules", *PHP, TIMING], self.names("tests/Unit/Domain/TaskTest.php"))
        self.assertCountEqual(["rules", "test-js", "e2e"], self.names("assets/vue/a.vue"))
        self.assertCountEqual(["rules", "e2e"], self.names("e2e/tests/a.spec.js"))
        self.assertCountEqual(["rules", *PHP, TIMING, "audit-php", "audit-js", "test-js", "e2e", "invariants"], self.names("a-new-file"))
        self.assertCountEqual(["rules", "invariants"], self.names(gate.INVARIANTS + "run"))

    def test_a_unit_test_of_the_front_does_not_start_the_browser(self):
        self.assertCountEqual(["rules", "test-js"], self.names("assets/vue/a.test.js"))
        self.assertIn("e2e", self.names("assets/vue/a.test.js", "assets/vue/a.js"))

    def test_the_wall_clock_budgets_wait_for_everything_else(self):
        planned = gate.steps(["src/Domain/Planning/Task.php"], CHECKS, [TIMING], {})
        self.assertEqual({name for name, _, _ in planned} - {TIMING}, set(planned[-1][2]))

    def left(self, before, now):
        planned = gate.steps(["a-new-file"], CHECKS, [TIMING], {})
        prints = lambda files: gate.fingerprints(planned, files, {}, lambda name: [])
        return [name for name, _, _ in gate.left_to_run(planned, prints(now), prints(before))]

    def test_only_the_steps_that_read_what_changed_since_they_passed_run_again(self):
        before = {"src/Domain/Planning/Task.php": "1", "assets/vue/a.js": "1", "docs/a.md": "1"}
        for path, again in {
            "docs/a.md": ["rules"],
            "assets/vue/a.js": ["rules", "test-js", "e2e"],
            "assets/vue/a.test.js": ["rules", "test-js"],
            "e2e/tests/a.spec.js": ["rules", "e2e"],
            "tests/Unit/Domain/TaskTest.php": ["rules", *PHP, TIMING],
            "src/Domain/Planning/Task.php": ["rules", *PHP, TIMING, "e2e", "invariants"],
            "composer.lock": ["rules", "audit-php", *PHP, TIMING, "test-js", "e2e", "invariants"],
            "Makefile": ["rules", "audit-php", "audit-js", *PHP, TIMING, "test-js", "e2e", "invariants"],
        }.items():
            self.assertCountEqual(again, self.left(before, {**before, path: "2"}), path)
        self.assertEqual([], self.left(before, before))

    def test_a_file_only_one_check_of_this_app_reads_counts_for_it(self):
        planned = gate.steps(["a-new-file"], CHECKS, [TIMING], {})
        prints = lambda digest: gate.fingerprints(planned, {"assets/vue/i18n/en.json": digest}, {"crap": ["assets/vue/i18n/*"]}, lambda name: [])
        self.assertNotEqual(prints("1")["crap"], prints("2")["crap"])
        self.assertEqual(prints("1")["phpstan"], prints("2")["phpstan"])

    def test_a_step_waits_for_those_it_needs_and_a_failure_does_not_hide_the_others(self):
        ran = []
        planned = [("a", ["a"], ()), ("b", ["b"], ("a",)), ("c", ["c"], ())]
        with contextlib.redirect_stdout(io.StringIO()):
            results = gate.run_all(planned, lambda step: ran.append(step[0]) or step[0] != "a")
        self.assertEqual({"a": False, "b": None, "c": True}, results)
        self.assertCountEqual(["a", "c"], ran)

    def test_a_gate_records_what_passed_on_a_checkout_nobody_edited(self):
        def run(results, edited=False):
            planned = [("rules", ["r"], ()), ("crap", ["c"], ())]
            ran = []
            trees = iter([{"a": "1"}, {"a": "2" if edited else "1"}])
            with mock.patch.multiple(
                gate, PASSED=self.root / "check/passed.json", steps=lambda *_: planned, changed_files=lambda _: [],
                surroundings=lambda _: lambda name: [], contents=lambda: next(trees), prepare=lambda: ran.append("stack") or True,
                run_all=lambda left: ran.extend(s[0] for s in left) or {s[0]: results[s[0]] for s in left},
            ), mock.patch.object(ci_plan, "make_variable", lambda _: []), contextlib.redirect_stdout(io.StringIO()):
                return gate.main("base"), ran

        passing = {"rules": True, "crap": True}
        self.assertEqual((0, ["stack", "rules", "crap"]), run(passing, edited=True))
        self.assertEqual((1, ["stack", "rules", "crap"]), run({"rules": True, "crap": False}))
        self.assertEqual((0, ["stack", "crap"]), run(passing))
        self.assertEqual((0, []), run(passing))


if __name__ == "__main__":
    unittest.main()

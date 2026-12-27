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
        self.assertCountEqual(["rules", *PHP, TIMING, "invariants"], self.names("src/Domain/Planning/Task.php"))
        self.assertCountEqual(["rules", *PHP, TIMING], self.names("tests/Unit/Domain/TaskTest.php"))
        self.assertCountEqual(["rules", "test-js", "e2e"], self.names("assets/vue/a.vue"))
        self.assertCountEqual(["rules", "e2e"], self.names("e2e/tests/layout.spec.js"))
        self.assertCountEqual(["rules", *PHP, TIMING, "audit-php", "audit-js", "test-js", "e2e", "invariants"], self.names("a-new-file"))
        self.assertCountEqual(["rules", "invariants"], self.names(gate.INVARIANTS + "run"))

    def test_a_unit_test_of_the_front_does_not_start_the_browser(self):
        self.assertCountEqual(["rules", "test-js"], self.names("assets/vue/a.test.js"))
        self.assertIn("e2e", self.names("assets/vue/a.test.js", "assets/vue/a.js"))

    def tree(self):
        files = {
            "e2e/tests/layout.spec.js": "import './support/layout.js';",
            "e2e/tests/a.spec.js": "import { x } from './support/measure.js';",
            "e2e/tests/b.spec.js": "import './support/session.js';\nimport './support/gone.js';",
            "e2e/tests/support/layout.js": "import './measure.js';\nnew URL('./layout-known.json', import.meta.url);",
            "e2e/tests/support/measure.js": "",
            "e2e/tests/support/session.js": "",
            "e2e/tests/support/unused.js": "",
            "e2e/tests/support/layout-known.json": "{}",
        }
        for path, text in files.items():
            (self.root / path).parent.mkdir(parents=True, exist_ok=True)
            (self.root / path).write_text(text)

    def e2e(self, *changed):
        planned = gate.steps(list(changed), CHECKS, [TIMING], {}, self.root)
        return next((command[1:] for name, command, _ in planned if name == "e2e"), None)

    def specs(self, *names):
        return ["e2e", "PLAYWRIGHT_ARGS=" + " ".join("tests/%s.spec.js" % name for name in names)]

    def test_the_browser_runs_the_specs_the_branch_changed_and_the_layout_check_for_the_front(self):
        self.tree()
        self.assertEqual(self.specs("a", "b"), self.e2e("e2e/tests/b.spec.js", "e2e/tests/a.spec.js"))
        for front in ("assets/vue/a.vue", "templates/app.html.twig"):
            self.assertEqual(self.specs("layout"), self.e2e(front))
            self.assertEqual(self.specs("a", "layout"), self.e2e(front, "e2e/tests/a.spec.js", "e2e/tests/layout.spec.js"))

    def test_a_support_file_runs_every_spec_that_uses_it(self):
        self.tree()
        for support, names in {
            "measure.js": ("a", "layout"),
            "layout.js": ("layout",),
            "layout-known.json": ("layout",),
            "session.js": ("b",),
            "gone.js": ("b",),
        }.items():
            self.assertEqual(self.specs(*names), self.e2e("e2e/tests/support/" + support), support)

    def test_the_layout_check_of_this_app_is_followed(self):
        for path in ("layout.js", "measure.js", "layout-known.json"):
            planned = gate.steps(["e2e/tests/support/" + path], CHECKS, [TIMING], {})
            command = next(command for name, command, _ in planned if name == "e2e")
            self.assertIn("tests/layout.spec.js", command[2], path)

    def test_the_browser_runs_every_spec_when_what_it_needs_cannot_be_told(self):
        self.tree()
        for path in (
            "e2e/playwright.config.js", "e2e/package.json", "e2e/package-lock.json", "e2e/tests/support/unused.js",
            "tests/Support/EndToEndSignInController.php", "tests/Support/FakeAccounts.php", "fixtures/Story/a.php", ".env.test",
            "compose.yaml", "docker/a",
        ):
            self.assertEqual(["e2e"], self.e2e(path, "e2e/tests/a.spec.js"), path)
        self.assertEqual(["e2e"], self.e2e())

    def test_the_tools_leave_the_browser_and_the_invariants_to_ci(self):
        self.tree()
        for path in ("rules.json", ".toolchain-own", "Makefile", "common.mk", "bin/rules.py", ".github/workflows/pr.yml"):
            self.assertCountEqual(["rules", *PHP, TIMING, "audit-php", "audit-js", "test-js"], self.names(path), path)
            self.assertEqual(self.specs("a"), self.e2e(path, "e2e/tests/a.spec.js"), path)
            self.assertIn("invariants", self.names(path, "src/a.php"), path)

    def test_other_files_and_deleted_specs_start_no_browser(self):
        self.tree()
        for path in (
            "src/a.php", "config/a.yaml", "migrations/a.php", "translations/a.yaml", "tests/Unit/aTest.php",
            "tests/Support/Factory.php", "docs/a.md", "package.json", "vite.config.js", "e2e/tests/deleted.spec.js",
        ):
            self.assertIsNone(self.e2e(path), path)
        self.assertEqual(self.specs("a"), self.e2e("e2e/tests/deleted.spec.js", "e2e/tests/a.spec.js"))

    def test_a_front_end_change_is_built_and_a_broken_build_fails_the_gate(self):
        for path in ("assets/vue/a.vue", "assets/vue/a.test.js", "templates/a.twig", "vite.config.js", "package.json", "package-lock.json"):
            self.assertGreater(set(self.names(path)), {"rules"}, path)
        output = io.StringIO()
        broken = subprocess.CompletedProcess([], 1, "vite: broken")
        with mock.patch.object(gate, "PASSED", self.root / "check/passed.json"), \
                mock.patch.object(gate.subprocess, "run", return_value=broken) as run, contextlib.redirect_stdout(output):
            self.assertFalse(gate.prepare())
        self.assertIn("ci-build", run.call_args.args[0])
        self.assertIn("prepare     FAILED", output.getvalue())
        self.assertIn("prepare.log", output.getvalue())

    def test_the_gate_says_which_browser_specs_it_runs(self):
        self.tree()

        def report(*changed, passed=False):
            planned = gate.steps(list(changed), CHECKS, [TIMING], {}, self.root)
            return gate.browser_report(planned, [] if passed else planned, list(changed), {})

        self.assertEqual("e2e runs tests/a.spec.js tests/layout.spec.js (CI runs the rest)", report("assets/a.js", "e2e/tests/a.spec.js"))
        self.assertEqual("e2e runs all the browser specs", report("compose.yaml"))
        self.assertIn("CI runs them", report("Makefile"))
        self.assertIn("CI runs them", report("src/a.php"))
        self.assertIsNone(report("docs/a.md"))
        self.assertIsNone(report("e2e/tests/a.spec.js", passed=True))

    def test_the_browser_runs_again_only_when_its_specs_or_what_it_reads_changed(self):
        self.tree()
        front = {"assets/a.js": "1"}

        def again(changed, files):
            prints = lambda paths, digests: gate.fingerprints(gate.steps(paths, CHECKS, [TIMING], {}, self.root), digests, {}, lambda name: [])
            planned = gate.steps(changed, CHECKS, [TIMING], {}, self.root)
            return "e2e" in [name for name, _, _ in gate.left_to_run(planned, prints(changed, files), prints(["assets/a.js"], front))]

        self.assertFalse(again(["assets/a.js"], front))
        self.assertTrue(again(["assets/a.js", "e2e/tests/a.spec.js"], front))
        self.assertTrue(again(["assets/a.js"], {"assets/a.js": "2"}))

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
            "e2e/tests/layout.spec.js": ["rules", "e2e"],
            "tests/Unit/Domain/TaskTest.php": ["rules", *PHP, TIMING],
            "src/Domain/Planning/Task.php": ["rules", *PHP, TIMING, "e2e", "invariants"],
            "fixtures/Story.php": ["rules", *PHP, TIMING, "e2e", "invariants"],
            "composer.lock": ["rules", "audit-php", *PHP, TIMING, "test-js", "e2e", "invariants"],
            "Makefile": ["rules", "audit-php", "audit-js", *PHP, TIMING, "test-js"],
            "compose.yaml": ["rules", "audit-php", "audit-js", *PHP, TIMING, "test-js", "e2e", "invariants"],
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

    def browser(self, *runs, name="e2e"):
        output, commands = io.StringIO(), []
        left = iter(runs)

        def fake(command, **_):
            commands.append(command)
            return subprocess.CompletedProcess(command, *next(left))

        with mock.patch.object(gate, "PASSED", self.root / "check/passed.json"), \
                mock.patch.object(gate.subprocess, "run", fake), \
                mock.patch.object(gate.time, "monotonic", side_effect=[0, 90]), contextlib.redirect_stdout(output):
            passed = gate.run((name, ["make", name, "PLAYWRIGHT_ARGS=tests/a.spec.js"]))
        return passed, commands[1:], output.getvalue(), (self.root / f"check/{name}.log").read_text()

    def failures(self, count, *after):
        names = ["[desktop] \u203a tests/a.spec.js:%d:1 \u203a title %d" % (line, line) for line in range(count)]
        lines = ["first run", "  %d failed" % count, *("    %s " % name + "\u2500" * 9 for name in names), *after, "  7 passed (1.0m)", "make: *** [e2e] Error 1"]
        return (1, "\n".join(lines)), names

    def test_a_few_failed_browser_tests_run_again_alone(self):
        for count in (1, 5):
            first, names = self.failures(count)
            passed, again, output, log = self.browser(first, (0, "second run"))
            self.assertTrue(passed)
            self.assertEqual([["make", "e2e-run", "E2E_LANES=1", "PLAYWRIGHT_ARGS=--last-failed"]], again)
            self.assertIn("e2e         ok      90s", output)
            for name in names:
                self.assertIn("needed a second run: " + name + "\n", output)
            self.assertEqual(first[1] + "\nsecond run", log)

    def test_a_browser_test_that_fails_twice_fails_the_gate(self):
        for code in (1, 2, -9):
            passed, again, output, log = self.browser(self.failures(2)[0], (code, "second run"))
            self.assertFalse(passed)
            self.assertEqual(1, len(again))
            self.assertIn("FAILED", output)
            self.assertIn("second run", output)
            self.assertNotIn("first run", output)
            self.assertIn("first run", log)

    def test_no_second_run_for_many_failures_or_another_fault(self):
        for first in (
            self.failures(6)[0],
            self.failures(1, "  1 error was not a part of any test, see above for details")[0],
            self.failures(1, "  2 errors were not a part of any test, see above for details")[0],
            self.failures(1, "  1 interrupted")[0],
            self.failures(1, "  3 did not run")[0],
            (2, "first run\nvite: broken"),
        ):
            passed, again, output, _ = self.browser(first)
            self.assertFalse(passed, first)
            self.assertEqual([], again, first)
            self.assertIn("first run", output)

    def test_only_the_browser_step_runs_again(self):
        passed, again, _, _ = self.browser(self.failures(1)[0], name="crap")
        self.assertFalse(passed)
        self.assertEqual([], again)

    def test_the_gate_prints_its_browser_specs_before_it_runs_them(self):
        planned = [("e2e", ["make", "e2e", "PLAYWRIGHT_ARGS=tests/a.spec.js"], ())]
        output = io.StringIO()
        with mock.patch.multiple(
            gate, PASSED=self.root / "check/passed.json", steps=lambda *_: planned, changed_files=lambda _: [],
            surroundings=lambda _: lambda name: [], contents=lambda: {},
            prepare=lambda: print("preparing") or True, run_all=lambda _: print("running") or {"e2e": True},
        ), mock.patch.object(ci_plan, "make_variable", lambda _: []), contextlib.redirect_stdout(output):
            gate.main("base")
        lines = output.getvalue().splitlines()
        report = lines.index("e2e runs tests/a.spec.js (CI runs the rest)")
        self.assertLess(report, lines.index("preparing"))
        self.assertLess(report, lines.index("running"))


def load_tests(loader, tests, pattern):
    tests.addTests(loader.loadTestsFromName("tests.test_verify"))
    return tests


if __name__ == "__main__":
    unittest.main()

import contextlib
import io
import sys
import unittest
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).parents[1] / "bin"))
import ci_plan
import gate

CHECKS = ["cs", "phpstan", "deptrac", "audit", "crap", "test-js"]
TIMING = "test-timing"
SOURCE = "src/Domain/Planning/Task.php"
ON = ["mutation-changed"]


class GateMutantsTest(unittest.TestCase):
    def planned(self, *changed, mutation=ON):
        steps = gate.steps(list(changed), CHECKS, [TIMING], {}, Path("."), mutation, "abc123")
        return {name: (command, after) for name, command, after in steps}

    def test_a_changed_source_file_is_mutated_since_the_base_of_the_gate_after_its_coverage_and_types(self):
        planned = self.planned(SOURCE)
        self.assertEqual((["make", "mutation-changed", "COVERED=1", "MUTATION_BASE=abc123"], ("crap", "phpstan")), planned["mutants"])
        self.assertIn("mutants", planned[TIMING][1])

    def test_no_mutants_when_the_check_is_off_or_no_source_file_changed(self):
        self.assertNotIn("mutants", self.planned(SOURCE, mutation=[]))
        for changed in ([], ["tests/Unit/Domain/TaskTest.php"], ["docs/a.md"], ["assets/vue/a.vue"], ["a-new-file"]):
            self.assertNotIn("mutants", self.planned(*changed), changed)

    def left(self, path, passed=("mutants", "crap", "phpstan")):
        planned = gate.steps([SOURCE], CHECKS, [TIMING], {}, Path("."), ON)
        before = {SOURCE: "1", path: "1"}
        prints = lambda files: gate.fingerprints(planned, files, {}, lambda name: [])
        recorded = {name: digest for name, digest in prints(before).items() if name in passed}
        return {name: after for name, _, after in gate.left_to_run(planned, prints({**before, path: "2"}), recorded)}

    def test_mutants_run_again_when_what_they_read_changes(self):
        for path in (SOURCE, "tests/Unit/Domain/TaskTest.php", "phpstan.dist.neon", "rules.json", "bin/mutation", "infection.changed.json5"):
            self.assertIn("mutants", self.left(path), path)
        for path in ("docs/a.md", "assets/vue/a.vue"):
            self.assertNotIn("mutants", self.left(path), path)

    def test_the_coverage_is_measured_again_with_the_mutants(self):
        left = self.left("docs/a.md", passed=("crap", "phpstan"))
        self.assertEqual(("crap",), left["mutants"])

    def test_the_gate_reads_the_switch_of_the_makefile_and_compares_with_the_commit_the_branch_starts_from(self):
        planned = []
        variables = {"MUTATION": ON, "CHECKS": CHECKS, "CHECKS_AFTER": []}
        with mock.patch.multiple(
            gate, changed_files=lambda _: [SOURCE], contents=lambda: {}, PASSED=Path("var/check/none"),
            surroundings=lambda _: lambda name: [], prepare=lambda: False,
            left_to_run=lambda steps, *_: planned.extend(steps) or steps,
        ), mock.patch.object(ci_plan, "make_variable", variables.__getitem__), contextlib.redirect_stdout(io.StringIO()):
            gate.main("base")
        self.assertIn("mutants", [name for name, _, _ in planned])
        with mock.patch.object(gate, "git", lambda *_: ["start"]), mock.patch.object(gate.subprocess, "run"):
            around = gate.surroundings("base")
        self.assertIn("start", around("mutants"))
        self.assertNotIn("start", around("crap"))

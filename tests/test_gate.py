import json
import re
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).parents[1]
sys.path.insert(0, str(ROOT / "bin"))
import gate

SETTINGS = json.loads((ROOT / "rules.json").read_text())["gate"]


class GateSettingsTest(unittest.TestCase):
    def test_the_layout_check_of_this_app_is_followed(self):
        for path in ("layout.js", "measure.js", "layout-known.json"):
            planned = gate.steps(["e2e/tests/support/" + path], ["crap"], [], [], SETTINGS, "origin/main", root=ROOT)
            command = next(command for name, command, _ in planned if name == "e2e")
            self.assertIn("tests/layout.spec.js", command[2], path)

    def test_the_invariants_of_this_app_exist(self):
        invariants = SETTINGS["invariants"]
        self.assertTrue((ROOT / invariants["command"].split()[-1]).is_file())
        for folder in invariants["folders"]:
            self.assertTrue((ROOT / folder.removesuffix("*")).exists(), folder)

    def test_the_journeys_of_this_app_exist(self):
        journeys = SETTINGS["journeys"]
        self.assertTrue((ROOT / journeys["command"].split()[0]).is_file())
        self.assertTrue(list(ROOT.glob(journeys["scripts"])))

    def test_the_development_image_is_the_one_of_compose(self):
        self.assertIn(SETTINGS["image"], re.findall(r"^\s+image: (\S+)", (ROOT / "compose.yaml").read_text(), re.M))


def load_tests(loader, tests, pattern):
    tests.addTests(loader.loadTestsFromNames(["tests.test_gate_invariants", "tests.test_verify", "tests.test_rules_local"]))
    return tests


if __name__ == "__main__":
    unittest.main()

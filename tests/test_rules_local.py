import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parents[1] / "bin"))
import rules_local

CONTROLLER = "src/Presentation/Api/ShowController.php"


def controller(route="'/a', methods: ['GET']"):
    return "use App\\Application\\Show\\ShowHandler;\n#[Route(%s)]\nfinal class ShowController\n{\n}\n" % route


class GetRouteWritesTest(unittest.TestCase):
    def refused(self, sources):
        return [why.split()[0] for _, _, why in rules_local.rule_get_route_writes(".", list(sources.items()), {})]

    def test_a_write_of_the_controller_itself_is_refused(self):
        self.assertEqual([CONTROLLER], self.refused({CONTROLLER: controller() + "$this->transaction->commit();"}))

    def test_a_write_of_a_helper_beside_the_controller_is_refused(self):
        helper = "src/Presentation/Api/RunBatch.php"
        sources = {CONTROLLER: controller() + "private RunBatch $run;", helper: "$this->transaction->commit();"}
        self.assertEqual([helper], self.refused(sources))

    def test_a_write_of_a_used_class_is_refused(self):
        handler = "src/Application/Show/ShowHandler.php"
        self.assertEqual([handler], self.refused({CONTROLLER: controller(), handler: "$this->transaction->commit();"}))
        self.assertEqual([handler], self.refused({CONTROLLER: controller("'/a'"), handler: "AtomicChange $a; $this->a->apply($x);"}))

    def test_a_write_several_classes_away_is_refused(self):
        check, writer = "src/Application/Game/Check.php", "src/Application/Game/Writer.php"
        sources = {
            CONTROLLER: controller(),
            "src/Application/Show/ShowHandler.php": "use App\\Application\\Game\\Check;",
            check: "private Writer $writer;",
            writer: "$this->transaction->commit();",
        }
        self.assertEqual([writer], self.refused(sources))

    def test_a_route_that_does_not_answer_get_may_write(self):
        for method in ("POST", "PUT", "PATCH", "DELETE"):
            sources = {CONTROLLER: controller("'/a', methods: ['%s']" % method), "src/Application/Show/ShowHandler.php": "$this->transaction->commit();"}
            self.assertEqual([], self.refused(sources))

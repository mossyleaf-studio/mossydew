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


class UniqueOrderTest(unittest.TestCase):
    def refused(self, body, path="src/Infrastructure/Repository.php"):
        return [line for line, _ in rules_local.rule_unique_order(path, "<?php\nfinal class R\n{\n%s\n}\n" % body, {})]

    def method(self, statement, parameters=""):
        return "public function read(%s)\n{\n%s\n}" % (parameters, statement)

    def test_a_query_builder_order_is_judged_on_its_last_key(self):
        self.assertEqual([6], self.refused(self.method("$q->orderBy('t.since', 'ASC');")))
        self.assertEqual([6], self.refused(self.method("$q->orderBy('t.id')->addOrderBy('t.name');")))
        self.assertEqual([], self.refused(self.method("$q->orderBy('t.since')->addOrderBy('t.id', 'DESC');")))
        self.assertEqual([], self.refused(self.method("$q->orderBy('t.since');\nif ($x) {\n$q->addOrderBy('t.id');\n}")))

    def test_each_chain_and_each_method_is_judged_alone(self):
        self.assertEqual([6], self.refused(self.method("$q->orderBy('t.name');") + self.method("$q->orderBy('t.id');")))
        self.assertEqual([6], self.refused(self.method("$a->orderBy('t.name');\n$b->orderBy('t.id');")))
        self.assertEqual([6], self.refused(self.method("$this->ordered()->addOrderBy('t.name');")))

    def test_an_order_array_of_a_repository_is_judged(self):
        for call in ("findBy(['a' => $b], ['since' => 'ASC'])", "findOneBy(['a' => $b], orderBy: ['since' => 'DESC'])"):
            self.assertEqual([6], self.refused(self.method("$r->%s;" % call)))
        self.assertEqual([], self.refused(self.method("$r->findBy(['a' => $b], ['since' => 'ASC', 'id' => 'ASC']);")))
        self.assertEqual([], self.refused(self.method("$r->findOneBy(['since' => null]);")))

    def test_an_order_array_of_the_owner_scope_is_judged(self):
        for call in ("findBy(Task::class, ['a' => 1], ['rank' => 'ASC'])", "findBy(Task::class, orderBy: ['name' => 'ASC'])"):
            self.assertEqual([6], self.refused(self.method("$this->scope->%s;" % call)))
        self.assertEqual([], self.refused(self.method("$this->scope->findBy(Task::class, ['rank' => 1]);")))
        self.assertEqual([], self.refused(self.method("$this->scope->findBy(Task::class, orderBy: ['id' => 'ASC']);")))

    def test_an_order_received_from_the_caller_is_accepted(self):
        statement = "$r->findBy(['a' => 1], $orderBy);"
        self.assertEqual([], self.refused(self.method(statement, "array $criteria, array $orderBy = []")))
        self.assertEqual([6], self.refused(self.method(statement)))

    def test_a_mapped_order_is_judged(self):
        self.assertEqual([4], self.refused("#[ORM\\OrderBy(['number' => 'ASC'])]"))
        self.assertEqual([], self.refused("#[ORM\\OrderBy(['createdAt' => 'ASC', 'id' => 'ASC'])]"))

    def test_only_the_sources_are_read(self):
        self.assertEqual([], self.refused(self.method("$q->orderBy('t.name');"), "tests/SomeTest.php"))

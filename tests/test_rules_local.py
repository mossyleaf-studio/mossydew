import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parents[1] / "bin"))
import rules_local

CONTROLLER = "src/Planning/Presentation/Api/ShowController.php"


def controller(route="'/a', methods: ['GET']"):
    return "use App\\Planning\\Application\\Show\\ShowHandler;\n#[Route(%s)]\nfinal class ShowController\n{\n}\n" % route


class GetRouteWritesTest(unittest.TestCase):
    def refused(self, sources):
        return [why.split()[0] for _, _, why in rules_local.rule_get_route_writes(".", list(sources.items()), {})]

    def test_a_write_of_the_controller_itself_is_refused(self):
        self.assertEqual([CONTROLLER], self.refused({CONTROLLER: controller() + "$this->transaction->commit();"}))

    def test_a_write_of_a_helper_beside_the_controller_is_refused(self):
        helper = "src/Planning/Presentation/Api/RunBatch.php"
        sources = {CONTROLLER: controller() + "private RunBatch $run;", helper: "$this->transaction->commit();"}
        self.assertEqual([helper], self.refused(sources))

    def test_a_write_of_a_used_class_is_refused(self):
        handler = "src/Planning/Application/Show/ShowHandler.php"
        self.assertEqual([handler], self.refused({CONTROLLER: controller(), handler: "$this->transaction->commit();"}))
        self.assertEqual([handler], self.refused({CONTROLLER: controller("'/a'"), handler: "AtomicChange $a; $this->a->apply($x);"}))

    def test_a_write_several_classes_away_is_refused(self):
        check, writer = "src/Gamification/Application/Game/Check.php", "src/Gamification/Application/Game/Writer.php"
        sources = {
            CONTROLLER: controller(),
            "src/Planning/Application/Show/ShowHandler.php": "use App\\Gamification\\Application\\Game\\Check;",
            check: "private Writer $writer;",
            writer: "$this->transaction->commit();",
        }
        self.assertEqual([writer], self.refused(sources))

    def test_a_route_that_does_not_answer_get_may_write(self):
        for method in ("POST", "PUT", "PATCH", "DELETE"):
            sources = {CONTROLLER: controller("'/a', methods: ['%s']" % method), "src/Planning/Application/Show/ShowHandler.php": "$this->transaction->commit();"}
            self.assertEqual([], self.refused(sources))


class LayoutTest(unittest.TestCase):
    def refused(self, path):
        return list(rules_local.rule_layout(path, "<?php\n", {}))

    def test_a_file_in_a_layer_of_a_context_and_the_kernel_are_accepted(self):
        for path in ("src/Planning/Domain/Task.php", "src/Shared/Presentation/LocaleListener.php", "src/Kernel.php"):
            self.assertEqual([], self.refused(path), path)

    def test_a_file_outside_a_layer_of_a_known_context_is_refused(self):
        for path in ("src/Planning/Task.php", "src/Domain/Planning/Task.php", "src/Billing/Domain/Invoice.php"):
            self.assertEqual(1, len(self.refused(path)), path)


class UntypedFrontTest(unittest.TestCase):
    def refused(self, files, config=None):
        return [(path, why) for path, _, why in rules_local.rule_untyped_front(".", list(files.items()), config or {})]

    def test_an_untyped_file_of_assets_is_refused_even_when_listed(self):
        for path, text in (("assets/a.js", ""), ("assets/vue/a.test.js", ""), ("assets/vue/A.vue", "<script setup>\n</script>\n"), ("assets/vue/B.vue", "<template />\n")):
            for config in ({}, {"untypedFront": [path]}):
                [(named, why)] = self.refused({path: text}, config)
                self.assertEqual(path, named)
                self.assertIn("TypeScript", why)

    def test_a_typed_file_and_a_file_outside_assets_are_accepted(self):
        self.assertEqual([], self.refused({"assets/a.ts": "", "assets/A.vue": '<script setup lang="ts">\n</script>\n', "e2e/a.js": "", "eslint.config.js": ""}))


class GuideRulesTest(unittest.TestCase):
    def refused(self, rule, sources, limit=20000):
        with tempfile.TemporaryDirectory() as root:
            for path, text in sources.items():
                Path(root, path).parent.mkdir(parents=True, exist_ok=True)
                Path(root, path).write_text(text, encoding="utf-8")
            return list(rules_local.PER_REPO[rule](root, [], {"claudeMdMaxBytes": limit}))

    def test_claude_md_at_its_limit_with_every_guide_linked_passes(self):
        sources = {"CLAUDE.md": "[a](docs/guides/a.md)", "docs/guides/a.md": ""}
        self.assertEqual([], self.refused("claude-guide", sources, len(sources["CLAUDE.md"])))

    def test_claude_md_above_its_limit_in_bytes_is_refused(self):
        [(path, _, why)] = self.refused("claude-guide", {"CLAUDE.md": "\u00e9" * 11}, 21)
        self.assertEqual("CLAUDE.md", path)
        self.assertIn("22 bytes, 21 allowed", why)
        self.assertIn("docs/guides/", why)

    def test_a_guide_not_linked_from_claude_md_is_refused(self):
        sources = {"CLAUDE.md": "[a](docs/guides/a.md#x) see docs/guides/b.md", "docs/guides/a.md": "", "docs/guides/b.md": ""}
        self.assertEqual(["docs/guides/b.md"], [path for path, _, _ in self.refused("claude-guide", sources)])

    def test_a_rule_number_used_twice_is_refused_in_one_page_or_two(self):
        for sources in ({"docs/business/a.md": "- **T13** x\n- **T13** y\n"}, {"docs/business/a.md": "- **T13** x\n", "docs/business/b.md": "\n- **T13** y\n"}):
            [(path, line, why)] = self.refused("business-numbers", sources)
            self.assertEqual((list(sources)[-1], 2), (path, line))
            self.assertIn("T13 is already the rule of docs/business/a.md:1", why)

    def test_a_mention_or_another_letter_is_no_duplicate(self):
        self.assertEqual([], self.refused("business-numbers", {"docs/business/a.md": "- **T2** x (T2)\n- **T2b** [T2](a.md)\n- see **T2**\n"}))


class UniqueOrderTest(unittest.TestCase):
    def refused(self, body, path="src/Planning/Infrastructure/Repository.php"):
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


class ApiLoadTest(unittest.TestCase):
    PAGE = "assets/vue/pages/A.vue"

    def refused(self, text, config=None):
        return len(list(rules_local.rule_api_load(".", [(self.PAGE, text)], config or {})))

    def test_an_unlisted_load_is_refused_however_it_is_called(self):
        for text in ("api.load('/a', a).catch(() => {});", "useApi().load('/a', a);", "const { load } = useApi();"):
            self.assertEqual(1, self.refused(text))

    def test_listed_calls_are_accepted_only_with_a_reason_and_up_to_their_count(self):
        listed = {"apiLoads": {self.PAGE: {"calls": 1, "reason": "caught into a message"}}}
        self.assertEqual(0, self.refused("api.load('/a', a);", listed))
        self.assertEqual(1, self.refused("api.load('/a', a); api.load('/b', b);", listed))
        self.assertEqual(1, self.refused("api.load('/a', a);", {"apiLoads": {self.PAGE: {"calls": 1, "reason": ""}}}))


class EndpointLoadTest(unittest.TestCase):
    PAGE = "assets/vue/presentation/pages/A.vue"
    API = "assets/vue/infrastructure/api/things.ts"
    ENDPOINTS = (
        "const api = useApi();\n"
        "export const fetchThings = (target) => api.load('/a', target);\n"
        "export function showThing(id, target) {\n    return useApi().load(`/a/${id}`, target);\n}\n"
        "export const loadThing = (name) => api.post('/a', { name });\n"
    )
    IMPORT = "import { fetchThings, showThing } from '../../infrastructure/api/things.ts';\n"

    def refused(self, text, config=None, path=None, endpoints=ENDPOINTS):
        files = [(self.API, endpoints), (path or self.PAGE, text)]
        return [(where, line) for where, line, _ in rules_local.rule_api_load(".", files, config or {})]

    def test_a_bare_use_of_an_endpoint_that_loads_is_refused(self):
        for use in ("fetchThings(a);", "useRequest(() => fetchThings(a), known);", "return { fetchThings };", "showThing(1, a).catch(() => {});"):
            self.assertEqual([(self.PAGE, 2)], self.refused(self.IMPORT + use), use)

    def test_a_renamed_a_namespaced_and_a_re_exported_endpoint_are_counted(self):
        source = "'../../infrastructure/api/things.ts';\n"
        self.assertEqual([(self.PAGE, 2)], self.refused("import { fetchThings as all } from " + source + "all(a);"))
        self.assertEqual([(self.PAGE, 2)], self.refused("import * as things from " + source + "things.fetchThings(a);"))
        self.assertEqual([(self.PAGE, 1)], self.refused("export { fetchThings } from " + source))

    def test_an_endpoint_given_to_a_loader_is_accepted(self):
        for use in ("useLoad(fetchThings, a);", "sharedLoad<Thing[]>((target) => showThing(id(), target), a);", "useLoad((target) => fetchThings(target), a, sectionLoads);"):
            self.assertEqual([], self.refused(self.IMPORT + use), use)

    def test_what_does_not_load_or_does_not_come_from_the_endpoints_is_ignored(self):
        self.assertEqual([], self.refused("import { loadThing } from '../../infrastructure/api/things.ts';\nloadThing('a');"))
        self.assertEqual([], self.refused("import { fetchThings } from './things.ts';\nfetchThings(a);"))
        self.assertEqual([], self.refused("", path=self.API.replace("things", "other"), endpoints=self.ENDPOINTS))
        self.assertEqual([], self.refused(self.IMPORT + "fetchThings(a);", endpoints=""))

    def test_an_endpoint_behind_a_helper_is_still_recognised(self):
        endpoints = "const read = (target) => useApi().load('/a', target);\nexport const fetchThings = (target) => read(target);\n"
        self.assertEqual([(self.PAGE, 2)], self.refused(self.IMPORT + "fetchThings(a);", endpoints=endpoints))

    def test_an_endpoint_is_recognised_however_it_reaches_the_request_layer(self):
        for endpoints in (
            "const http = useApi();\nexport const fetchThings = (target) => http.load('/a', target);\n",
            "const { load: read } = useApi();\nexport const fetchThings = (target) => read('/a', target);\n",
            "const get = (target) => useApi().load('/a', target);\nexport { get as fetchThings };\n",
        ):
            self.assertEqual([(self.PAGE, 2)], self.refused(self.IMPORT + "fetchThings(a);", endpoints=endpoints), endpoints)

    def test_a_writer_keeps_its_name_apart_from_a_loader_of_another_file(self):
        other = (self.API.replace("things", "other"), "export const loadThing = (target) => useApi().load('/a', target);\n")
        page = (self.PAGE, "import { loadThing } from '../../infrastructure/api/things.ts';\nloadThing('a');")
        self.assertEqual([], list(rules_local.rule_api_load(".", [(self.API, self.ENDPOINTS), other, page], {})))

    def test_listed_uses_count_with_the_direct_loads(self):
        listed = {"apiLoads": {self.PAGE: {"calls": 2, "reason": "caught into a message"}}}
        self.assertEqual([], self.refused(self.IMPORT + "fetchThings(a); api.load('/b', b);", listed))
        self.assertEqual([(self.PAGE, 3)], self.refused(self.IMPORT + "fetchThings(a); api.load('/b', b);\nshowThing(1, a);", listed))


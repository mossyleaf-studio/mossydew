#!/usr/bin/env python3
import argparse
import json
import re
import sys
from pathlib import Path

import ci_plan
import gate

PHP = ["docker", "compose", "exec", "-T", "php"]
NODE = ["docker", "compose", "run", "-T", "--rm", "--no-deps", "node", "npx"]
CONFIG = "var/check/phpunit.xml"
STYLED = ("src/", "tests/", "fixtures/", "migrations/", "config/", "public/")
ANALYSED = ("src/", "tests/", "fixtures/")
LAYERS = ("Domain", "Application", "Infrastructure", "Presentation")


def php(changed, folders):
    return [path for path in changed if path.endswith(".php") and path.startswith(folders)]


def scripts(changed, folders):
    return [path for path in changed if path.endswith((".js", ".ts", ".vue")) and path.startswith(folders)]


def follow_file_limits(root, base="origin/main"):
    rules = Path(root, "rules.json")
    before, opening, limits = rules.read_bytes().decode().partition('"fileLimits": {')
    if not opening:
        return
    start = gate.git("-C", str(root), "merge-base", base, "HEAD")[0]
    if not gate.git("-C", str(root), "ls-tree", "--name-only", start, "rules.json"):
        return
    allowed = json.loads("\n".join(gate.git("-C", str(root), "show", start + ":rules.json"))).get("fileLimits", {})
    for path, most in allowed.items():
        lines = len(Path(root, path).read_text().splitlines()) if Path(root, path).is_file() else 0
        limits = re.sub(
            r'("%s": )(\d+)' % re.escape(path),
            lambda entry: entry[1] + str(lines if 0 < lines <= most else max(most, int(entry[2]))),
            limits,
            count=1,
        )
    rules.write_bytes((before + opening + limits).encode())


def mirrored_folders(root, source):
    folders = list(Path(source).parts[1:-1])
    while any(part not in LAYERS for part in folders):
        for mirror in (folders, [part for part in folders if part not in LAYERS]):
            found = [str(Path(suite, *mirror)) for suite in ("tests/Unit", "tests/Functional") if any(Path(root, suite, *mirror).rglob("*Test.php"))]
            if found:
                return found
        folders.pop()
    return ["tests"]


def related_tests(root, changed):
    tests = {path for path in changed if path.startswith("tests/") and path.endswith("Test.php")}
    files = {str(file.relative_to(root)): set(file.read_text().splitlines()) for file in Path(root, "tests").rglob("*Test.php")}
    for source in php(changed, "src/"):
        imported = "use App\\%s;" % source[len("src/"):-len(".php")].replace("/", "\\")
        name = Path(source).stem + "Test.php"
        found = {path for path, lines in files.items() if Path(path).name == name or imported in lines}
        tests.update(found or mirrored_folders(root, source))
    if any(path.startswith("translations/") for path in changed):
        tests.add("tests/Functional")
    return sorted(path for path in tests if not any(str(parent) in tests for parent in Path(path).parents))


def phpunit_config(source, tests):
    source = source.replace('bootstrap="', 'bootstrap="../../').replace('cacheDirectory="', 'cacheDirectory="../../')
    source = source.replace("<directory>src<", "<directory>../../src<")
    kind = lambda path: "file" if path.endswith(".php") else "directory"
    entries = "".join("<%s>../../%s</%s>" % (kind(path), path, kind(path)) for path in tests)
    return re.sub(r"<testsuites>.*</testsuites>", '<testsuites><testsuite name="check">%s</testsuite></testsuites>' % entries, source, flags=re.S)


def together(steps):
    return not steps or all(gate.run_all([(name, command, ()) for name, command in steps]).values())


def main():
    parser = argparse.ArgumentParser(description="Checks only what changed: its style, its types and its tests.")
    parser.add_argument("--base", default="origin/main", help="compare with this commit (the last one checked, after a fix)")
    parser.add_argument("tests", nargs="*", help="more PHPUnit files or folders to run")
    options = parser.parse_args()
    changed = [path for path in gate.changed_files(options.base) if Path(path).is_file()]
    styled, analysed = php(changed, STYLED), php(changed, ANALYSED)
    linted, served = scripts(changed, ("assets/", "e2e/")), scripts(changed, "assets/")
    served += [path for path in changed if path.startswith("assets/") and path.endswith(".json")]
    tests = sorted({*related_tests(".", changed), *options.tests})
    print("%d files changed since %s, %d PHPUnit files to run" % (len(changed), options.base, len(tests)), flush=True)

    style = []
    if styled:
        style.append(("cs-fix", PHP + ["vendor/bin/php-cs-fixer", "fix", "--config=.php-cs-fixer.dist.php", "--path-mode=intersection", "--", *styled]))
    if linted:
        style.append(("eslint", NODE + ["eslint", "--fix", "--max-warnings", "0", *linted]))
    quick = [("rules", ["make", "rules"])]
    if analysed:
        quick.append(("deptrac", ["make", "deptrac"]))
    passed = together(style)
    follow_file_limits(".")
    if not (passed and together(quick)):
        print("make check: FAILED, the types and the tests did not run")
        return 1

    slow = []
    if analysed:
        slow.append(("phpstan", PHP + ["vendor/bin/phpstan", "analyse", "--no-progress", "--memory-limit=1G", *analysed]))
    if linted and Path("tsconfig.json").is_file():
        slow.append(("vue-tsc", NODE + ["--no-install", "vue-tsc", "--noEmit"]))
    if served:
        slow.append(("vitest", NODE + ["vitest", "related", "--run", *served]))
    if tests:
        if any(not path.startswith("tests/Unit") for path in tests):
            if not gate.run(("databases", ["make", *(ci_plan.make_variable("MUTATION_BEFORE") or ["db-test"])])):
                print("make check: FAILED (databases)")
                return 1
        processes = (ci_plan.make_variable("PHPUNIT_PROCESSES") or ["4"])[0]
        Path(CONFIG).parent.mkdir(parents=True, exist_ok=True)
        Path(CONFIG).write_text(phpunit_config(Path("phpunit.dist.xml").read_text(), tests))
        slow.append(("phpunit", PHP + ["vendor/bin/paratest", "--processes=" + processes, "--configuration=" + CONFIG, "--exclude-group=timing"]))
    passed = together(slow)
    print("make check: " + ("ok" if passed else "FAILED"))
    return 0 if passed else 1


if __name__ == "__main__":
    sys.exit(main())

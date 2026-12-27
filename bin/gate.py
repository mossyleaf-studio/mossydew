#!/usr/bin/env python3
import hashlib
import json
import posixpath
import re
import shlex
import subprocess
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import date
from pathlib import Path

import ci_plan

PASSED = Path("var/check/passed.json")
SPECS = ["e2e/tests/*.spec.js"]
FRONT = ("assets/", "templates/")
TOOLING = ["bin/*.py", "rules.json", ".toolchain-own", "Makefile", "*.mk", ".github/*"]
RUNS_THE_APP = ("e2e", "invariants", "journeys")
STOP = Path("var/check/stop")
STOPPED = 3
SECOND_RUN = ["make", "e2e-run", "E2E_LANES=1", "PLAYWRIGHT_ARGS=--last-failed"]
SECOND_RUN_LIMIT = 5
CUT_SHORT = re.compile(r"^  \d+ (interrupted|did not run|errors? (was|were) not a part of any test)", re.MULTILINE)
FAILED_TESTS = re.compile(r"^  (\d+) failed\n((?:    .*\n)+)", re.MULTILINE)
RELATIVE_PATH = re.compile(r"""['"](\.\.?/[^'"\n]+)['"]""")


def git(*args):
    return subprocess.run(["git", *args], check=True, capture_output=True, text=True).stdout.splitlines()


def changed_files(base):
    start = git("merge-base", base, "HEAD")[0]
    return sorted({*git("diff", "--name-only", "--no-renames", start), *git("ls-files", "-o", "--exclude-standard")})


def contents():
    files = [path for path in git("ls-files", "-co", "--exclude-standard") if Path(path).is_file()]
    hashes = subprocess.run(["git", "hash-object", "--stdin-paths"], input="\n".join(files), check=True, capture_output=True, text=True)
    return dict(zip(files, hashes.stdout.split()))


def is_unit_test(path):
    return path.startswith("assets/") and ".test." in path


def users_of(path, root):
    references = {}
    for file in root.glob("e2e/tests/**/*.js"):
        name = file.relative_to(root).as_posix()
        for target in RELATIVE_PATH.findall(file.read_text()):
            references.setdefault(posixpath.normpath(posixpath.join(posixpath.dirname(name), target)), set()).add(name)
    found, left = set(), [path]
    while left:
        new = references.get(left.pop(), set()) - found
        found |= new
        left += new
    return found


def browser_specs(changed, known, settings, root):
    if not changed or any(ci_plan.matches(path, settings.get("everySpecNeeds", [])) or not ci_plan.matches(path, known) for path in changed):
        return None
    specs = set()
    for path in changed:
        if ci_plan.matches(path, SPECS):
            specs.add(path)
        elif path.startswith("e2e/"):
            users = {user for user in users_of(path, root) if ci_plan.matches(user, SPECS)}
            if not users:
                return None
            specs |= users
        elif path.startswith(FRONT) and not is_unit_test(path):
            specs.update(settings.get("frontSpecs", []))
    return sorted(spec for spec in specs if (root / spec).is_file())


def steps(changed, checks, after, extra, settings, root=Path("."), mutation=(), base="origin/main"):
    planned = ci_plan.plan(checks, changed, extra, mutation=mutation)
    names = ["rules"] + [job["id"] for job in planned["jobs"].values()]
    known = [glob for globs in ci_plan.READS.values() for glob in globs] + ci_plan.READ_BY_NO_TOOL
    commands = {}
    app = [path for path in changed if not ci_plan.matches(path, TOOLING)]
    specs = browser_specs(app, known, settings, root) if app or not changed else []
    if specs is None or specs:
        names.append("e2e")
    if specs:
        commands["e2e"] = ["make", "e2e", "PLAYWRIGHT_ARGS=" + " ".join(spec.removeprefix("e2e/") for spec in specs)]
    invariants = settings.get("invariants")
    if invariants and any(ci_plan.matches(path, invariants["folders"]) or not ci_plan.matches(path, known) for path in app):
        names.append("invariants")
        commands["invariants"] = ["sh", "-c", invariants["command"]]
    journeys = settings.get("journeys")
    scripts = [path for path in changed if journeys and ci_plan.matches(path, [journeys["scripts"]]) and (root / path).is_file()]
    if scripts:
        names.append("journeys")
        commands["journeys"] = ["env", "GATE_STOP=%s" % STOP, *shlex.split(journeys["command"]), *scripts]
    needs = {}
    if changed and planned["mutation"]:
        names.append("mutants")
        commands["mutants"] = ["make", *mutation, "COVERED=1", "MUTATION_BASE=" + base]
        needs["mutants"] = ("crap", "phpstan")
    last = [(name, ["make", name], tuple(names)) for name in after if "crap" in names]
    return [(name, commands.get(name, ["make", name]), needs.get(name, ())) for name in names] + last


def fingerprints(planned, files, extra, around, settings, after=()):
    reads = {name: globs + extra.get(name, []) for name, globs in ci_plan.READS.items()}
    known = [glob for globs in reads.values() for glob in globs] + ci_plan.READ_BY_NO_TOOL
    invariants = ci_plan.APP + [".env", ".env.test"] + settings.get("invariants", {}).get("folders", [])
    journeys = settings.get("journeys", {})
    driven = ci_plan.APP + ci_plan.JS + ["templates/*", "translations/*", "public/*", ".env"]
    replayed = driven + [journeys.get("scripts", "")] + journeys.get("folders", [])
    reads.update({"rules": ["*"], "invariants": invariants, "journeys": replayed})
    reads.update({name: reads.get(name, []) + reads["crap"] for name in after})
    reads["mutants"] = reads["crap"] + reads["phpstan"]
    unknown = {path for path in files if not ci_plan.matches(path, known)}

    def read_by(name):
        return sorted(
            (path, digest) for path, digest in files.items()
            if (path in unknown or name not in reads or ci_plan.matches(path, reads[name]))
            and not (name == "e2e" and is_unit_test(path))
            and not (name in RUNS_THE_APP and ci_plan.matches(path, TOOLING))
        )

    return {name: hashlib.sha256(json.dumps([command, read_by(name), around(name)]).encode()).hexdigest() for name, command, _ in planned}


def image_id(name):
    return subprocess.run(["docker", "image", "inspect", "-f", "{{.Id}}", name], capture_output=True, text=True).stdout.strip()


def surroundings(base, image):
    start = git("merge-base", base, "HEAD")[0]
    return lambda name: [image, date.today().isoformat()] + [start] * (name in ("rules", "mutants"))


def left_to_run(planned, prints, passed):
    left = {name for name, _, _ in planned if passed.get(name) != prints[name]}
    if "mutants" in left:
        left.add("crap")
    return [(name, command, tuple(needed for needed in after if needed in left)) for name, command, after in planned if name in left]


def browser_report(planned, left, changed, extra):
    if any(name == "e2e" for name, _, _ in left):
        command = next(command for name, command, _ in left if name == "e2e")
        if len(command) == 2:
            return "e2e runs all the browser specs"
        return "e2e runs %s (CI runs the rest)" % command[2].removeprefix("PLAYWRIGHT_ARGS=")
    if all(name != "e2e" for name, _, _ in planned) and ci_plan.plan([], changed, extra)["e2e"]:
        return "no browser test here, the pull request's CI runs them"
    return None


def failed_tests(output):
    summaries = FAILED_TESTS.findall(output)
    if not summaries or CUT_SHORT.search(output):
        return []
    count, lines = summaries[-1]
    return [line.strip().rstrip("\u2500 ") for line in lines.splitlines()] if int(count) <= SECOND_RUN_LIMIT else []


def execute(command):
    return subprocess.run(command, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, stdin=subprocess.DEVNULL, text=True)


def run(step):
    name, command = step
    started = time.monotonic()
    result = execute(command)
    output = result.stdout
    again = failed_tests(output) if name == "e2e" and result.returncode != 0 else []
    if again:
        result = execute(SECOND_RUN)
        output += "\n" + result.stdout
    log = PASSED.with_name(name + ".log")
    log.parent.mkdir(parents=True, exist_ok=True)
    log.write_text(output)
    passed = result.returncode == 0
    if name == "journeys" and result.returncode == STOPPED:
        passed = None
    status = {True: "ok    ", False: "FAILED", None: "stopped"}[passed]
    report = "%-11s %s %3ds" % (name, status, time.monotonic() - started)
    if passed is None:
        report += "  (another step failed, the journeys left were not replayed)"
    elif passed:
        report = "\n".join([report] + ["needed a second run: " + test for test in again])
    else:
        report = "%s  (whole output: %s)\n%s" % (report, log, "\n".join(result.stdout.splitlines()[-80:]))
    print(report, flush=True)
    return passed


def prepare():
    return run(("prepare", ["make", "ci-build", "ci-warmup"]))


def run_all(planned, run=run):
    def run_after(needed, step):
        if all([result.result() for result in needed]):
            result = run(step)
            if result is False:
                STOP.parent.mkdir(parents=True, exist_ok=True)
                STOP.touch()
            return result
        print("%-11s not run, a step it needs failed" % step[0], flush=True)
        return None

    results = {}
    with ThreadPoolExecutor(max_workers=len(planned)) as pool:
        for name, command, after in planned:
            results[name] = pool.submit(run_after, [results[needed] for needed in after], (name, command))
    return {name: result.result() for name, result in results.items()}


def main(base):
    rules = json.loads(Path("rules.json").read_text())
    extra, settings = rules.get("ci", {}), rules.get("gate", {})
    if not settings.get("image"):
        print('make gate: FAILED (rules.json names no development image: set "gate": {"image": "<name>"})')
        return 1
    STOP.unlink(missing_ok=True)
    changed = changed_files(base)
    checks, after, mutation = (ci_plan.make_variable(name) for name in ("CHECKS", "CHECKS_AFTER", "MUTATION"))
    planned = steps(changed, checks, after, extra, settings, Path("."), mutation, base)
    files = contents()
    passed = json.loads(PASSED.read_text()) if PASSED.is_file() else {}
    image = image_id(settings["image"])
    prints = fingerprints(planned, files, extra, surroundings(base, image), settings, after)
    left = left_to_run(planned, prints, passed if image else {})
    names = [name for name, _, _ in left]
    print("%d files changed since %s" % (len(changed), base), flush=True)
    for name in [name for name, _, _ in planned if name not in names]:
        print("%-11s ok       0s  (passed before on the same files)" % name, flush=True)
    report = browser_report(planned, left, changed, extra)
    if report:
        print(report, flush=True)
    if set(names) - {"rules"} and not prepare():
        print("make gate: FAILED (prepare)")
        return 1
    results = run_all(left) if left else {}
    image = image_id(settings["image"])
    if not image:
        print("no Docker image %s (gate.image of rules.json): nothing is recorded, the next gate runs every step again" % settings["image"])
    elif contents() == files:
        prints = fingerprints(planned, files, extra, surroundings(base, image), settings, after)
        passed.update({name: prints[name] for name, result in results.items() if result})
        PASSED.parent.mkdir(parents=True, exist_ok=True)
        PASSED.write_text(json.dumps(passed))
    failed = [name for name, result in results.items() if result is False]
    print("make gate: " + ("FAILED (%s)" % ", ".join(failed) if failed else "ok"))
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main(*sys.argv[1:]))

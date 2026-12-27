import json
import os
import re
import subprocess

from rules import read_text

ROUTE = re.compile(r"#\[Route\((.*?)\)\]\s*\n", re.S)
METHODS = re.compile(r"methods:\s*(\[[^\]]*\]|['\"]\w+['\"])")
USED = re.compile(r"^use App\\(Application\\[\w\\]+)", re.M)
FUNCTION = re.compile(r"\bfunction\b")
ORDERING = re.compile(r"->(orderBy|addOrderBy|findBy|findOneBy)\(|(#)\[(?:ORM\\)?OrderBy\(")
ARGUMENT_TOKEN = re.compile(r"'(?:\\.|[^'\\])*'|\"(?:\\.|[^\"\\])*\"|[\[({]|[\])}]|,|[^'\"\[\](){},]+")


def answers_get(text):
    for route in ROUTE.finditer(text):
        methods = METHODS.search(route.group(1))
        if not methods or "GET" in methods.group(1).upper():
            return True
    return False


def writes(text):
    return bool(re.search(r"(?<![cC]onnection)->commit\(", text) or re.search(r"\bAtomicChange\b", text) and "->apply(" in text)


def used_by(path, texts):
    text = texts[path]
    for name in USED.findall(text):
        yield "src/%s.php" % name.replace("\\", "/")
    for word in set(re.findall(r"\b[A-Z]\w*", text)):
        yield "%s/%s.php" % (os.path.dirname(path), word)


def writer_behind(controller, texts):
    seen, queue = {controller}, [controller]
    for path in queue:
        if writes(texts[path]):
            return path
        for used in used_by(path, texts):
            if used in texts and used not in seen:
                seen.add(used)
                queue.append(used)
    return None


def rule_get_route_writes(root, files, config):
    texts = dict(files)
    for path, text in files:
        if not path.startswith("src/Presentation/") or not answers_get(text):
            continue
        writer = writer_behind(path, texts)
        if writer:
            yield path, 1, "%s writes and this GET route reaches it: a GET writes nothing, so make the route a POST, PUT, PATCH or DELETE or move the write out" % writer


def arguments(text, start):
    found, current, depth = [], "", 0
    for token in ARGUMENT_TOKEN.finditer(text, start):
        word = token.group()
        if word in ")]}" and not depth:
            break
        depth += 1 if word in "[({" else -1 if word in "])}" else 0
        if word == "," and not depth:
            found.append(current.strip())
            current = ""
        else:
            current += word
    return [argument for argument in found + [current.strip()] if argument]


def order_argument(call, given, scoped):
    named = [argument.split(":", 1)[1].strip() for argument in given if argument.startswith("orderBy:")]
    if named:
        return named[0]
    position = 2 if scoped else 1
    takes_order = not (scoped and call == "findOneBy") and len(given) > position
    return given[position] if takes_order else None


def last_key(order, signature):
    if order.startswith("$") and re.search(re.escape(order) + r"\b", signature):
        return "id"
    if order.startswith("["):
        keys = re.findall(r"['\"]([\w.]+)['\"]\s*=>", order)
        return keys[-1] if keys else None if order.strip("[] \n") == "" else order
    literal = re.fullmatch(r"['\"](?:\w+\.)?(\w+)['\"]", order)
    return literal.group(1) if literal else order


def orderings(block):
    signature = block.split("{", 1)[0]
    chain = None
    for call in ORDERING.finditer(block):
        name, given = call.group(1), arguments(block, call.end())
        if name in ("findBy", "findOneBy"):
            scoped = bool(given) and (given[0].endswith("::class") or block[: call.start()].endswith("->scope"))
            order = order_argument(name, given, scoped)
            if order:
                yield call.start(), last_key(order, signature)
            continue
        if name != "addOrderBy" and chain:
            yield chain
            chain = None
        key = last_key(given[0], signature) if given else None
        if call.group(2):
            yield call.start(), key
        else:
            chain = call.start(), key
    if chain:
        yield chain


def rule_unique_order(path, text, config):
    if not path.startswith("src/") or not path.endswith(".php"):
        return
    starts = [0] + [match.start() for match in FUNCTION.finditer(text)] + [len(text)]
    for start, end in zip(starts, starts[1:]):
        for offset, key in orderings(text[start:end]):
            if key not in (None, "id"):
                yield text.count("\n", 0, start + offset) + 1, "this ordering ends on %s, so tied rows come back in any order: add the id as its last key" % key


SCRIPT_TAG = re.compile(r"<script\b(?:[^>\"']|\"[^\"]*\"|'[^']*')*>")
TYPED_SCRIPT = re.compile(r"""\slang=["']ts["']""")


def untyped(path, text):
    if path.endswith(".js"):
        return True
    return path.endswith(".vue") and not any(TYPED_SCRIPT.search(tag) for tag in SCRIPT_TAG.findall(text))


def git(root, *args):
    return subprocess.run(["git", *args], cwd=root, capture_output=True, text=True)


def untyped_at_base(root):
    base = git(root, "merge-base", os.environ.get("RULES_BASE", "origin/main"), "HEAD")
    if base.returncode:
        return None
    shown = git(root, "show", base.stdout.strip() + ":rules.json")
    return None if shown.returncode else json.loads(shown.stdout).get("untypedFront")


def rule_untyped_front(root, files, config):
    listed = config.get("untypedFront", [])
    flagged = [path for path, text in files if path.startswith("assets/") and untyped(path, text)]
    for path in sorted(set(flagged) - set(listed)):
        yield path, 1, 'write it in TypeScript (a component: <script setup lang="ts">)'
    for path in sorted(set(listed) - set(flagged)):
        yield "rules.json", 1, "%s no longer needs its untypedFront entry: remove it" % path
    before = untyped_at_base(root)
    if before is not None:
        for path in sorted(set(listed) - set(before)):
            yield "rules.json", 1, "%s is new in untypedFront: the list only shrinks, write the file in TypeScript" % path


def rule_claude_guide(root, files, config):
    text = read_text(root, "CLAUDE.md")
    limit = config.get("claudeMdMaxBytes")
    size = len(text.encode("utf-8"))
    if limit is not None and size > limit:
        yield "CLAUDE.md", 1, "%d bytes, %d allowed: move the rules a ticket rarely needs into docs/guides/" % (size, limit)
    folder = os.path.join(root, "docs", "guides")
    names = sorted(name for name in os.listdir(folder) if name.endswith(".md")) if os.path.isdir(folder) else []
    for name in names:
        if "docs/guides/%s" % name not in text:
            yield "docs/guides/" + name, 1, "link it from CLAUDE.md with when to read it"


def rule_business_numbers(root, files, config):
    seen = {}
    for folder, folders, names in os.walk(os.path.join(root, "docs", "business")):
        folders.sort()
        for name in sorted(names):
            if not name.endswith(".md"):
                continue
            path = os.path.relpath(os.path.join(folder, name), root)
            text = read_text(root, path)
            for match in BUSINESS_RULE.finditer(text):
                line = text.count("\n", 0, match.start()) + 1
                first = seen.setdefault(match.group(1), "%s:%d" % (path, line))
                if first != "%s:%d" % (path, line):
                    yield path, line, "%s is already the rule of %s: give this one a free number" % (match.group(1), first)


BUSINESS_RULE = re.compile(r"^- \*\*([A-Z]+\d+[a-z]?)\*\*", re.M)
PER_FILE = {"unique-order": rule_unique_order}
PER_REPO = {"get-route-writes": rule_get_route_writes, "untyped-front": rule_untyped_front, "claude-guide": rule_claude_guide, "business-numbers": rule_business_numbers}

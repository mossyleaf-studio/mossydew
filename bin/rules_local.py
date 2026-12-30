import os
import re

from rules import files_under, read_text

CONTEXTS = ("Gamification", "Identity", "Mystery", "Planning", "Progress", "Shared", "Social")
LAYER = re.compile(r"^src/(%s)/(Domain|Application|Infrastructure|Presentation)/" % "|".join(CONTEXTS))
ROUTE = re.compile(r"#\[Route\((.*?)\)\]\s*\n", re.S)
METHODS = re.compile(r"methods:\s*(\[[^\]]*\]|['\"]\w+['\"])")
USED = re.compile(r"^use App\\(\w+\\Application\\[\w\\]+)", re.M)
FUNCTION = re.compile(r"\bfunction\b")
ORDERING = re.compile(r"->(orderBy|addOrderBy|findBy|findOneBy)\(|(#)\[(?:ORM\\)?OrderBy\(")
ARGUMENT_TOKEN = re.compile(r"'(?:\\.|[^'\\])*'|\"(?:\\.|[^\"\\])*\"|[\[({]|[\])}]|,|[^'\"\[\](){},]+")


def layer_of(path):
    found = LAYER.match(path)
    return found.group(2) if found else None


def rule_layout(path, text, config):
    if not path.startswith("src/") or not path.endswith(".php") or path == "src/Kernel.php":
        return
    if layer_of(path) is None:
        yield 1, "put it in src/<Context>/<Domain|Application|Infrastructure|Presentation>/, no layer covers this path"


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
        if layer_of(path) != "Presentation" or not answers_get(text):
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


def rule_untyped_front(root, files, config):
    for path, text in files:
        if path.startswith("assets/") and untyped(path, text):
            yield path, 1, 'write it in TypeScript (a component: <script setup lang="ts">)'


def rule_claude_guide(root, files, config):
    text = read_text(root, "CLAUDE.md")
    limit = config.get("claudeMdMaxBytes")
    size = len(text.encode("utf-8"))
    if limit is not None and size > limit:
        yield "CLAUDE.md", 1, "%d bytes, %d allowed: move the rules a ticket rarely needs into docs/guides/" % (size, limit)
    for path in files_under(root, "docs/guides", (".md",)):
        if "](%s" % path not in text:
            yield path, 1, "link it from CLAUDE.md with when to read it"


def rule_business_numbers(root, files, config):
    seen = {}
    for path in files_under(root, "docs/business", (".md",)):
        text = read_text(root, path)
        for match in BUSINESS_RULE.finditer(text):
            line = text.count("\n", 0, match.start()) + 1
            first = seen.setdefault(match.group(1), "%s:%d" % (path, line))
            if first != "%s:%d" % (path, line):
                yield path, line, "%s is already the rule of %s: give this one a free number" % (match.group(1), first)


API_LOAD = re.compile(r"(?:\bapi|\buseApi\(\))\s*\.\s*load\b|\{[^{}\n]*\bload\b[^{}\n]*\}\s*=\s*useApi\(\)")
ENDPOINTS = "assets/vue/infrastructure/api/"
STATEMENT = re.compile(r"^(?=[a-z])", re.M)
DECLARED = re.compile(r"(?:export\s+)?(?:default\s+)?(?:async\s+)?(?:function|const|let)\s+(\w+)")
MODULE_LINK = re.compile(r"^(import|export)\s+(?!type\b)([\w*{}\s,$]+?)\s+from\s+['\"]([^'\"]+)['\"];?", re.M)
NAMED = re.compile(r"(\w+)(?:\s+as\s+(\w+))?")
LOADER = re.compile(r"\b(?:useLoad|sharedLoad)\s*(?:<[^()]*>)?\s*\(")


def target_of(path, source):
    return os.path.normpath(os.path.join(os.path.dirname(path), source))


def named(clause):
    return [(name, alias or name) for braces in re.findall(r"\{([^}]*)\}", clause) for name, alias in NAMED.findall(braces)]


def mentions(name, text):
    return re.search(r"(?<![\w$.])%s(?![\w$:])" % re.escape(name), text)


def loads_of(text):
    patterns = [API_LOAD.pattern] + [r"\b%s\s*\.\s*load\b" % api for api in re.findall(r"\b(\w+)\s*=\s*useApi\(\)", text)]
    patterns += [r"(?<![\w$.])%s\s*(?:<[^()]*>)?\s*\(" % (alias or "load") for alias in re.findall(r"\{[^{}]*?\bload\b(?:\s*:\s*(\w+))?[^{}]*\}\s*=\s*useApi\(\)", text)]
    return re.compile("|".join(patterns))


def loading_in(path, text, found):
    statements = [(match.group(1), statement) for statement in STATEMENT.split(text) for match in [DECLARED.match(statement)] if match]
    loads = loads_of(text)
    known = {name for name, statement in statements if loads.search(statement)}
    for kind, clause, source in (link.groups() for link in MODULE_LINK.finditer(text)):
        theirs = found.get(target_of(path, source), set())
        known |= {alias for name, alias in named(clause) if name in theirs}
        if kind == "export" and clause.strip() == "*":
            known |= theirs
    while True:
        more = {name for name, statement in statements if any(mentions(other, statement) for other in known)}
        more |= {alias for clause in re.findall(r"^export\s*(\{[^}]*\})", text, re.M) for name, alias in named(clause) if name in known}
        if more <= known:
            return known
        known |= more


def loading_endpoints(files):
    modules = [(path, text) for path, text in files if path.startswith(ENDPOINTS) and not path.endswith(".test.ts")]
    found = {}
    while True:
        grown = {path: loading_in(path, text, found) for path, text in modules}
        if grown == found:
            return found
        found = grown


def arguments_end(text, start):
    depth = 0
    for token in ARGUMENT_TOKEN.finditer(text, start):
        word = token.group()
        if word in ")]}" and not depth:
            return token.start()
        depth += 1 if word in "[({" else -1 if word in "])}" else 0
    return len(text)


def endpoint_uses(path, text, loading):
    names, spaces, handed_on = set(), {}, []
    for link in MODULE_LINK.finditer(text):
        kind, clause, source = link.groups()
        theirs = loading.get(target_of(path, source))
        if not theirs:
            continue
        space = re.search(r"\*\s*(?:as\s+(\w+))?", clause)
        if space and kind == "import":
            spaces[space.group(1)] = theirs
        elif space:
            handed_on.append(link.start())
        for name, alias in named(clause):
            if name in theirs:
                if kind == "import":
                    names.add(alias)
                else:
                    handed_on.append(link.start())
    body = MODULE_LINK.sub(lambda link: re.sub(r"[^\n]", " ", link.group()), text)
    allowed = [(match.end(), arguments_end(body, match.end())) for match in LOADER.finditer(body)]
    used = [match.start() for name in names for match in re.finditer(r"(?<![\w$])(?<!(?<!\.\.)\.)%s(?![\w$])" % re.escape(name), body)]
    for space, theirs in spaces.items():
        used += [match.start() for match in re.finditer(r"(?<![\w$.])%s(?![\w$])(?:\s*\.\s*(\w+))?" % re.escape(space), body)
                     if match.group(1) is None or match.group(1) in theirs]
    return handed_on + [at for at in used if not any(start <= at < end for start, end in allowed)]


def rule_api_load(root, files, config):
    loading = loading_endpoints(files)
    for path, text in files:
        if not path.startswith("assets/") or path.startswith(ENDPOINTS) or path.endswith(".test.ts"):
            continue
        listed = config.get("apiLoads", {}).get(path, {})
        calls = sorted([match.start() for match in API_LOAD.finditer(text)] + endpoint_uses(path, text, loading))
        if len(calls) > (listed.get("calls", 0) if listed.get("reason") else 0):
            yield path, text.count("\n", 0, calls[-1]) + 1, "use useLoad() so a failure is said on screen, or count this load (api.load or an endpoint function that loads) in rules.json apiLoads with the reason its failure is handled"


BUSINESS_RULE = re.compile(r"^- \*\*([A-Z]+\d+[a-z]?)\*\*", re.M)
PER_FILE = {"unique-order": rule_unique_order, "layout": rule_layout}
PER_REPO = {"api-load": rule_api_load, "get-route-writes": rule_get_route_writes, "untyped-front": rule_untyped_front, "claude-guide": rule_claude_guide, "business-numbers": rule_business_numbers}

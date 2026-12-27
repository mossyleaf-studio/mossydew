import os
import re

ROUTE = re.compile(r"#\[Route\((.*?)\)\]\s*\n", re.S)
METHODS = re.compile(r"methods:\s*(\[[^\]]*\]|['\"]\w+['\"])")
USED = re.compile(r"^use App\\(Application\\[\w\\]+)", re.M)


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
    if path.startswith("src/Application/"):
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


PER_REPO = {"get-route-writes": rule_get_route_writes}

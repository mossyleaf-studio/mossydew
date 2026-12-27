import os
import signal
import subprocess
import sys
import tempfile
import time
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
VERIFY = ROOT / ".claude/skills/verify-mossydew/scripts/verify"
DOCKER = """#!/bin/sh
echo "$*" >> "$CALLS"
[ "$1" = ps ] && printf 'php\\t%s\\n' "$OWNER"
case "$*" in *"$FAILS"*) exit 1 ;; *"$HANGS"*) exec sleep 30 ;; *"config --images"*) echo verify-mossydew-dev ;; esac
exit 0
"""


@unittest.skipUnless(sys.platform == "darwin", "verify needs lockf")
class VerifyStackTest(unittest.TestCase):
    def setUp(self):
        temporary = tempfile.TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        self.tmp = Path(temporary.name)
        self.calls = self.tmp / "calls"
        docker = self.tmp / "docker"
        docker.write_text(DOCKER)
        docker.chmod(0o755)

    def env(self, ticket, owner):
        path = f"{self.tmp}{os.pathsep}{os.environ['PATH']}"
        return {**os.environ, "PATH": path, "TMPDIR": str(self.tmp), "CALLS": str(self.calls), "OWNER": str(owner), "VERIFY_TICKET": ticket, "FAILS": "nothing-fails", "HANGS": "nothing-hangs"}

    def verify(self, command, ticket="", owner=ROOT):
        return subprocess.run(["node", VERIFY, command], env=self.env(ticket, owner), capture_output=True, text=True, timeout=60)

    def docker_calls(self):
        return self.calls.read_text().splitlines() if self.calls.exists() else []

    def test_bad_ticket_number_stops_before_docker(self):
        for ticket in ["0", "abc", "12x", "007", "1100"]:
            result = self.verify("up", ticket)
            self.assertEqual(1, result.returncode, ticket)
            self.assertIn("1 to 1099", result.stderr)
        self.assertEqual([], self.docker_calls())

    def test_stack_of_another_folder_is_refused(self):
        for ticket, commands in [("7", ["up", "doctor", "reset", "run", "sql", "down"]), ("", ["doctor", "reset", "run", "sql", "down"])]:
            for command in commands:
                self.calls.unlink(missing_ok=True)
                result = self.verify(command, ticket, "/elsewhere")
                self.assertEqual(1, result.returncode, command)
                self.assertIn("/elsewhere", result.stderr)
                self.assertIn(str(ROOT), result.stderr)
                self.assertEqual(["ps"], [call.split()[0] for call in self.docker_calls()])
        self.assertIn("docker compose -p verify-mossydew-ticket-7 down -v", self.verify("down", "7", "/elsewhere").stderr)

    def test_own_stack_is_removed_under_its_project(self):
        self.assertEqual(0, self.verify("down", "7").returncode)
        self.assertIn("down -v", self.docker_calls()[-1])

    def test_journeys_without_an_existing_file_stop_before_docker(self):
        for files in ([], ["nowhere.mjs"]):
            result = subprocess.run(["node", VERIFY, "journeys", *files], env=self.env("", ROOT), capture_output=True, text=True, timeout=60)
            self.assertEqual(1, result.returncode)
            self.assertIn("journey", result.stderr)
        self.assertEqual([], self.docker_calls())

    def test_the_stack_is_taken_down_when_its_start_fails(self):
        env = {**self.env("7", ROOT), "FAILS": "config --images"}
        result = subprocess.run(["node", VERIFY, "journeys", __file__], env=env, capture_output=True, text=True, timeout=60)
        self.assertEqual(1, result.returncode)
        self.assertIn("down -v", self.docker_calls()[-1])

    def test_journeys_in_a_ticket_worktree_use_the_stack_of_that_ticket(self):
        script = self.tmp / "ticket-7" / VERIFY.relative_to(ROOT)
        script.parent.mkdir(parents=True)
        script.write_text(VERIFY.read_text())
        (script.parent / "package.json").write_text('{"type": "module"}')
        env = {**self.env("", script.parents[4]), "FAILS": "config --images"}
        subprocess.run(["node", script, "journeys", __file__], env=env, capture_output=True, text=True, timeout=60)
        self.assertIn("project=verify-mossydew-ticket-7", self.docker_calls()[0])

    def test_the_stack_is_taken_down_when_interrupted(self):
        env = {**self.env("7", ROOT), "HANGS": "config --images"}
        journeys = subprocess.Popen(["node", VERIFY, "journeys", __file__], env=env, start_new_session=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        for _ in range(100):
            if any("config --images" in call for call in self.docker_calls()):
                break
            time.sleep(0.1)
        os.killpg(journeys.pid, signal.SIGINT)
        self.assertNotEqual(0, journeys.wait(timeout=30))
        self.assertIn("down -v", self.docker_calls()[-1])

    def test_busy_stack_is_refused_at_once(self):
        lock = self.tmp / "verify-mossydew.lock"
        holder = subprocess.Popen(["lockf", "-k", "-t", "0", lock, "sh", "-c", "echo held; exec sleep 60"], stdout=subprocess.PIPE)
        self.addCleanup(holder.stdout.close)
        self.addCleanup(holder.wait)
        self.addCleanup(subprocess.run, ["pkill", "-P", str(holder.pid)])
        holder.stdout.readline()
        result = self.verify("up")
        self.assertEqual(1, result.returncode)
        self.assertIn("in use", result.stderr)
        self.assertEqual([], self.docker_calls())

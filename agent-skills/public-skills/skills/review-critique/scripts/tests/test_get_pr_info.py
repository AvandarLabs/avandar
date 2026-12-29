"""Tests for get-pr-info.py with the gh runner and urlopen mocked."""

from __future__ import annotations

import contextlib
import email.message
import importlib.util
import io
import json
import subprocess
import sys
import unittest
import urllib.error
from pathlib import Path
from unittest import mock

SCRIPTS_DIR = Path(__file__).resolve().parents[1]


def _load(module_name: str, file_name: str):
    spec = importlib.util.spec_from_file_location(module_name, SCRIPTS_DIR / file_name)
    module = importlib.util.module_from_spec(spec)
    sys.modules[module_name] = module
    spec.loader.exec_module(module)
    return module


get_pr_info = _load("get_pr_info", "get-pr-info.py")

GH_OUTPUT = {
    "number": 7,
    "title": "Add X",
    "body": None,
    "author": {"login": "octo"},
    "url": "https://github.com/acme/app/pull/7",
    "baseRefName": "develop",
    "headRefName": "feat/x",
    "isCrossRepository": True,
}
REST_PAYLOAD = {
    "number": 7,
    "title": "Add X",
    "body": None,
    "user": {"login": "octo"},
    "html_url": "https://github.com/acme/app/pull/7",
    "base": {"ref": "develop", "repo": {"full_name": "acme/app"}},
    "head": {"ref": "feat/x", "repo": {"full_name": "fork/app"}},
}
NORMALIZED = {
    "number": 7,
    "title": "Add X",
    "body": "",
    "author": "octo",
    "url": "https://github.com/acme/app/pull/7",
    "baseRefName": "develop",
    "headRefName": "feat/x",
    "isCrossRepository": True,
}


class FakeResponse:
    def __init__(self, payload: dict) -> None:
        self._body = json.dumps(payload).encode("utf-8")

    def read(self) -> bytes:
        return self._body

    def __enter__(self) -> "FakeResponse":
        return self

    def __exit__(self, *exc_info: object) -> bool:
        return False


class OwnerRepoTests(unittest.TestCase):
    def test_parses_ssh_and_https_remotes(self) -> None:
        cases = {
            "git@github.com:acme/app.git": ("acme", "app"),
            "ssh://git@github.com/acme/app.git": ("acme", "app"),
            "https://github.com/acme/app.git": ("acme", "app"),
            "https://github.com/acme/app/": ("acme", "app"),
            "https://gitlab.com/acme/app.git": None,
        }
        for url, expected in cases.items():
            with self.subTest(url=url):
                self.assertEqual(get_pr_info.owner_repo(url), expected)


class GhTests(unittest.TestCase):
    def test_gh_output_is_normalized(self) -> None:
        completed = subprocess.CompletedProcess(["gh"], 0, stdout=json.dumps(GH_OUTPUT), stderr="")
        with mock.patch.object(get_pr_info, "_have", return_value=True), mock.patch.object(get_pr_info.subprocess, "run", return_value=completed) as run:
            info = get_pr_info.via_gh("7")
        self.assertEqual(info, {**NORMALIZED, "source": "gh"})
        command = run.call_args.args[0]
        self.assertEqual(command[:5], ["gh", "pr", "view", "7", "--json"])
        self.assertCountEqual(
            command[5].split(","),
            ["number", "title", "body", "author", "url", "baseRefName", "headRefName", "isCrossRepository"],
        )


class RestTests(unittest.TestCase):
    def setUp(self) -> None:
        patches = (
            mock.patch.object(get_pr_info, "_have", return_value=False),
            mock.patch.object(get_pr_info, "remote_url", return_value="git@github.com:acme/app.git"),
            mock.patch.dict(get_pr_info.os.environ, {}, clear=False),
        )
        for patcher in patches:
            patcher.start()
            self.addCleanup(patcher.stop)
        get_pr_info.os.environ.pop("GITHUB_TOKEN", None)
        get_pr_info.os.environ.pop("GH_TOKEN", None)

    def test_rest_fallback_is_normalized(self) -> None:
        stdout = io.StringIO()
        with mock.patch.object(get_pr_info.urllib.request, "urlopen", return_value=FakeResponse(REST_PAYLOAD)), contextlib.redirect_stdout(stdout):
            self.assertEqual(get_pr_info.main(["get-pr-info.py", "7"]), 0)
        self.assertEqual(json.loads(stdout.getvalue()), {**NORMALIZED, "source": "api"})

    def test_every_request_is_a_bodyless_get_with_the_skill_user_agent(self) -> None:
        with mock.patch.object(get_pr_info.urllib.request, "urlopen", return_value=FakeResponse(REST_PAYLOAD)) as urlopen:
            get_pr_info.via_api("7", "origin")
        self.assertEqual(urlopen.call_count, 1)
        call = urlopen.call_args
        request = call.args[0]
        self.assertEqual(request.get_method(), "GET")
        self.assertIsNone(request.data)
        self.assertEqual(request.get_header("User-agent"), "review-critique-skill")
        self.assertEqual(request.full_url, "https://api.github.com/repos/acme/app/pulls/7")
        self.assertEqual(len(call.args), 1)
        self.assertNotIn("data", call.kwargs)

    def test_a_token_is_sent_as_a_bearer_header(self) -> None:
        get_pr_info.os.environ["GITHUB_TOKEN"] = "secret-token"
        with mock.patch.object(get_pr_info.urllib.request, "urlopen", return_value=FakeResponse(REST_PAYLOAD)) as urlopen:
            get_pr_info.via_api("7", "origin")
        self.assertEqual(urlopen.call_args.args[0].get_header("Authorization"), "Bearer secret-token")

    def test_a_private_repository_failure_hints_at_a_token_and_exits_2(self) -> None:
        error = urllib.error.HTTPError("https://api.github.com/repos/acme/app/pulls/7", 404, "Not Found", email.message.Message(), None)
        stderr = io.StringIO()
        with mock.patch.object(get_pr_info.urllib.request, "urlopen", side_effect=error), contextlib.redirect_stderr(stderr):
            code = get_pr_info.main(["get-pr-info.py", "7"])
        self.assertEqual(code, 2)
        self.assertIn("GITHUB_TOKEN", stderr.getvalue())
        self.assertIn("GH_TOKEN", stderr.getvalue())


class MainTests(unittest.TestCase):
    def test_a_missing_or_non_numeric_number_exits_2(self) -> None:
        for argv in (["get-pr-info.py"], ["get-pr-info.py", "abc"]):
            with self.subTest(argv=argv), contextlib.redirect_stderr(io.StringIO()):
                self.assertEqual(get_pr_info.main(argv), 2)

    def test_an_unreadable_remote_exits_2(self) -> None:
        stderr = io.StringIO()
        with mock.patch.object(get_pr_info, "_have", return_value=False), mock.patch.object(get_pr_info, "remote_url", return_value=None), contextlib.redirect_stderr(stderr):
            self.assertEqual(get_pr_info.main(["get-pr-info.py", "7"]), 2)
        self.assertIn("could not read git remote", stderr.getvalue())

    def test_prints_the_normalized_json_on_stdout(self) -> None:
        completed = subprocess.CompletedProcess(["gh"], 0, stdout=json.dumps(GH_OUTPUT), stderr="")
        stdout = io.StringIO()
        with mock.patch.object(get_pr_info, "_have", return_value=True), mock.patch.object(get_pr_info.subprocess, "run", return_value=completed), contextlib.redirect_stdout(stdout):
            self.assertEqual(get_pr_info.main(["get-pr-info.py", "#7"]), 0)
        self.assertEqual(json.loads(stdout.getvalue()), {**NORMALIZED, "source": "gh"})


if __name__ == "__main__":
    unittest.main()

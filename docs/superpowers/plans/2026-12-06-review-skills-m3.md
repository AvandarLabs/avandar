# Tool-Agnostic Review Skills Split (Milestone 3) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Split the legacy `/diff-review` skill into three independently installable public skills (`review-prep`, `review-critique`, `review-respond`) that read and write only the review protocol files under `$XDG_STATE_HOME/ava-review/`, with drift, coupling, self-containment, wiring, and per-script tests running in a dedicated CI job.

**Architecture:** Three sibling, self-contained folders under `agent-skills/public-skills/skills/`. Each vendors a byte-identical copy of the canonical review store helper (`review_store.py` plus `review_store_lib/`) and its own copy of the shared prose rules, and talks to the helper only as a subprocess. Internal cross-folder tests and a sync tool live in `agent-skills/tests/review-skills/`, outside the public package. The legacy `diff-review` skill, its symlinks, `apps/difit-wrapper/`, and the canonical helper stay byte-for-byte unchanged.

**Tech Stack:** Python 3.10+ standard library (`unittest`, `argparse`, `subprocess`, `ast`, `hashlib`), Bash, Git, GitHub Actions, pnpm scripts, Markdown.

**Design Spec:** `docs/superpowers/specs/2026-12-06-review-skills-m3-design.md` (approved; do not edit it).

**Base commit:** `1fcb092d4c3a7a7357b5e6d9fe53d23001f0992d` (local `develop` when this plan was written).

---

## Global constraints

- **Scope boundary:** Change only the paths in [File structure](#file-structure). `agent-skills/public-skills/skills/diff-review/**` (including its four symlinks), `agent-skills/public-skills/review-protocol/**`, `apps/difit-wrapper/**`, `AGENTS.md`, `CLAUDE.md`, `skills-lock.json`, `scripts/ci/should-skip-ci/**`, and every other worktree stay untouched. If the canonical helper turns out to have a defect, stop and escalate: the fix lands in a separate change and is synced afterwards.
- **No em dashes** anywhere: code, comments, docstrings, skill markdown, commit messages, or the walkthrough. Use periods, colons, or interjection hyphens. The coupling test enforces this inside the three skill folders.
- **Forbidden tokens inside the three skill folders:** never write `difit`, `dif` as a word, `jpr`, `localhost`, `diff-review`, `review-protocol`, a sibling skill's name, or any other token in `agent-skills/tests/review-skills/coupling_rules.py`. Cross-folder test files under `agent-skills/tests/review-skills/` may contain them.
- **No planning references in shipped text:** skill markdown, docstrings, and comments never say "M1", "M3", "Milestone", or "Phase". Say "the review store helper" or "the review protocol" (with a space, never the hyphenated folder name).
- **Helper access:** skill scripts call the vendored helper only as `[sys.executable, str(Path(__file__).with_name("review_store.py")), ...]`. Nothing imports `review_store_lib`.
- **Python:** standard library only, Python 3.10 compatible: no `typing.Self`, `datetime.UTC`, `tomllib`, or `ExceptionGroup`. Every new script and new test file starts with `from __future__ import annotations` after its docstring; verbatim and copied legacy files keep their legacy bytes apart from the edits this plan lists.
- **Tests never depend on global Git identity:** every test `git commit` passes `-c user.name=... -c user.email=...`, and test subprocess environments drop inherited `GIT_*` variables.
- **No bytecode in the tree:** run Python with `PYTHONDONTWRITEBYTECODE=1` (the runner exports it). `__pycache__/` is gitignored; never stage it.
- **CLI output contract:** every new or adapted script prints `-h`/`--help` to stdout and exits 0 before any side effect, writes data only to stdout, and writes progress and errors to stderr. Errors use `❌ <program>: <message>` followed by an indented `  ⚠️ <how to fix>` line, colored only on a TTY without `NO_COLOR` or `TERM=dumb`.
- **Supabase:** this branch changes nothing the local stack is built from. Do not run `ava supabase switch`, `pnpm db:*`, or any `supabase` command.
- **Git:** work only in this worktree. Rename the branch to `feat/review-skills-m3` in Task 1 before the first commit. Commit locally after each task with Conventional Commit subjects using only `feat`, `fix`, `refactor`, `chore`, `docs`, or `test` (CI wiring uses `chore`, because `ci` is not an allowed type). End every commit message with the executing agent's attribution trailer; the commands below show `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`, and a different executing model substitutes its own. Never put session or Slack links in commits. Never push, merge, open a PR, or publish.
- **Git identity:** commits use the repository's configured identity (`git config user.email` is `pablo@avandarlabs.com`). Never change Git config.
- **Run tests serially:** never run two test suites at the same time in this worktree.

## Spec interpretations fixed by this plan

The approved spec leaves these points open. The plan settles each one as follows, so implementers do not re-decide them.

| # | Question | Settled as |
| --- | --- | --- |
| I1 | `blast-radius.py` and `mark-glossary-terms.py` are "verbatim", but the Scripts section says every script prints `--help` with exit 0 | Verbatim wins. Both keep their legacy bytes, including exit 2 on `--help`. Every new or adapted script honors the help rule. |
| I2 | Exit codes for `list-changed-units.py` git and threads-file errors | Keep the legacy exit 2 (documented in its docstring), and move its diagnostics from stdout to stderr. |
| I3 | "pipe escaping in names and tags" for `render-guide.py` | Escape `\|` in table cells, which hold file names (paths) and tags. Group names sit in headings and stay unescaped. |
| I4 | Count nouns in `review-summary.py` | Pluralize (`1 thread`, `2 threads`, `1 file`). |
| I5 | Who syncs the shared `prose.md` copies | `sync_review_skills.py` syncs both the vendored helper and `review-prep/contracts/prose.md` into the other two skills, and `--check` covers both. |
| I6 | How `save-artifact.py` avoids leaving files on a failed save | It validates first and creates directories only after validation passes, so a failure leaves no files, no temporary files, and no new directories. |
| I7 | How `review-summary.py` reads `guide.json`, which the helper has no read command for | Validate it with the helper's `validate guide`, then read it with `json`. Threads and viewed state come from `threads list` and `viewed list`. |
| I8 | "transcript" becomes "the review threads" in walkthrough files | Applies to the legacy artifact only. The generic "verification transcript" in `structure.md` (a local log) stays. |
| I9 | Branch rename | `git branch -m` keeps the worktree directory in place. `wt move` would also move the directory and break the Orca workspace path. |
| I10 | Interactive wizards from the personal CLI conventions | Not added. The spec removes the legacy interactive prompt, and these scripts are agent-invoked and unattended. |
| I11 | Shared test fixtures | Each test file carries its own small repository helper, keeping the spec's one-test-file-per-script layout. |
| I12 | "Every `scripts/...` path in markdown must exist" versus the verbatim `walkthrough/code-and-citations.md`, whose example excerpt names another repository's `scripts/db/.../PrivilegeSql.ts` | The script-path rule checks code spans and `bash`, `sh`, `text`, and unlabeled fences, and skips fences labeled `markdown`, which quote example documents. Link closure still covers every file. |

## File structure

```text
agent-skills/public-skills/skills/
├── review-prep/                                  # Create (public skill: author voice)
│   ├── SKILL.md                                  # mode selection, prerequisites, reading table
│   ├── modes/{prepare,walkthrough,guide,summary,cleanup}.md
│   ├── contracts/{artifacts,guide,explainers,reporting,prose}.md   # prose.md is the sync source
│   ├── walkthrough/                              # 13 files copied from legacy, 5 with substitutions
│   ├── references/pipeline-explanation.md        # verbatim
│   ├── references/screenshot-examples.md         # verbatim
│   ├── references/screenshot-examples/*.png      # 8 PNGs, verbatim
│   └── scripts/
│       ├── review_store.py, review_store_lib/    # vendored by sync_review_skills.py
│       ├── save-artifact.py                      # new
│       ├── render-guide.py                       # new
│       ├── review-summary.py                     # new
│       ├── render-pdf.py                         # adapted (rewritten interface)
│       ├── list-changed-units.py                 # adapted
│       ├── blast-radius.py                       # verbatim
│       ├── mark-glossary-terms.py                # verbatim
│       └── tests/{__init__.py, test_*.py}        # one test file per script above
├── review-critique/                              # Create (public skill: reviewer voice)
│   ├── SKILL.md
│   ├── contracts/{findings,prose}.md
│   ├── references/review-comment-style.md        # adapted
│   └── scripts/{review_store.py, review_store_lib/, get-pr-info.py, tests/}
└── review-respond/                               # Create (public skill: engineer voice)
    ├── SKILL.md
    ├── contracts/{threads,git-policy,prose}.md
    ├── references/reply-style.md                 # adapted
    └── scripts/{review_store.py, review_store_lib/}

agent-skills/tests/review-skills/                 # Create (internal, never installed, no SKILL.md)
├── run-tests.sh                                  # runs canonical, per-skill, and cross-folder suites
├── sync_review_skills.py                         # helper + prose sync, --check
├── coupling_rules.py                             # forbidden tokens, network rule, links, script paths
├── test_vendored_helper_drift.py
├── test_shared_prose_drift.py
├── test_zero_coupling.py
├── test_skill_self_containment.py
└── test_wiring.py

.agents/skills/, .claude/skills/, .cursor/skills/, .opencode/skills/   # Create: 12 symlinks
agent-skills/public-skills/README.md              # Modify: three "Available Skills" sections
agent-skills/README.md                            # Modify: one Layout bullet
package.json                                      # Modify: test:review-skills script
.github/workflows/pr-develop.yaml                 # Modify: review-skills job
docs/code-walkthroughs/2026-12-06_m3-review-skills.md   # Create in Task 20 (legacy walkthrough copy)
```

## Interface contracts

These are the exact interfaces later tasks and tests rely on.

| Unit | Contract |
| --- | --- |
| `review_store.py resolve-dir` | JSON on stdout: `reviewDir`, `repoKey`, `branchKey`, `scopeKey`, `branch`, `comparison`, `scopeSlug`, `pdfName`. `--raw` prints only `reviewDir`. |
| `review_store.py validate guide <path>` | Exit 0 when valid; exit 1 with `{"ok": false, "errors": [...]}` on stdout. |
| `review_store.py [--comparison <c>] guide check-coverage <path>` | Exit 0 when `ok`; exit 1 with `missing` and `extra` lists on stdout. |
| `review_store.py threads list [--open-human] [--category <c>]` | `{"version": 1, "threads": [...]}` |
| `review_store.py viewed list` | `{"version": 1, "files": {<path>: {state, contentHash, updatedAt, source}}}` |
| `sync_review_skills.py` | `SKILL_NAMES`, `SKILLS_DIR`, `CANONICAL_TOOLS_DIR`, `SYNC_COMMAND`, `list_helper_files(dir) -> list[Path]`, `compare_helper_trees(canonical, vendored) -> list[str]`, `compare_prose_copies(skills_dir) -> list[str]`, `main(argv, *, stdout, stderr, canonical_dir, skills_dir) -> int` |
| `coupling_rules.py` | `SKILL_NAMES`, `SKILLS_DIR`, `FORBIDDEN_SUBSTRINGS`, `FORBIDDEN_PATTERNS`, `Violation(path, line, rule, detail)`, `find_skill_violations(skill_dir, skill_name)`, `find_network_violations(path, source)`, `strip_fenced_blocks(text)`, `slugify_heading(text)`, `heading_anchors(path)`, `find_link_violations(skill_dir)`, `script_path_candidates(line)`, `lines_outside_example_fences(text)`, `find_script_path_violations(skill_dir)`, `read_frontmatter(skill_md)`, `LINK_RE`, `CODE_SPAN_RE` |
| `render-guide.py` | `render_guide_markdown(guide: Mapping, branch: str) -> str`, `escape_cell(text) -> str`, `main(argv, *, stdout, stderr) -> int` |
| `save-artifact.py` | `main(argv, *, stdin, stdout, stderr, env) -> int`; stdout `{"written": [...]}` or the assets path; exit 0, 1, or 2 |
| `review-summary.py` | `main(argv, *, stdout, stderr, env) -> int`; exit 0, 1, 2, or 3 (no guide) |
| `render-pdf.py` | `main(argv, *, stdout, stderr, env) -> int`; stdout is the absolute PDF path; exit 0, 1, or 2 |
| `list-changed-units.py` | `parse_diff`, `excluded_category`, `summary_line`, `uncovered(units, threads)`, `read_threads(path)`, `_default_base(cwd=None)`, `diff_text`, `main(argv)` |
| `get-pr-info.py` | Legacy interface; only the REST `User-Agent` changes to `review-critique-skill` |

---

## Tasks

### Task 1: Rename the branch, confirm the baseline, and commit the spec and plan

help-me-pick: implement L1 (hours=0.25 cause=known material=familiar stakes=none verified=yes)

**Files:**
- Commit only: `docs/superpowers/specs/2026-12-06-review-skills-m3-design.md`, `docs/superpowers/plans/2026-12-06-review-skills-m3.md`

- [ ] **Step 1: Confirm the starting state**

Run:

```bash
git status --short && git branch --show-current && git rev-parse HEAD && git config user.email
```

Expected: only the spec and this plan are untracked (`?? docs/superpowers/...`); the branch is `jpsyx/review-skills-m3` (or already `feat/review-skills-m3`); `HEAD` is `1fcb092d4c3a7a7357b5e6d9fe53d23001f0992d`; the email is `pablo@avandarlabs.com`. Stop and report if any differs.

- [ ] **Step 2: Rename the branch safely, keeping the worktree directory**

Skip this step when Step 1 already showed `feat/review-skills-m3`. Otherwise run each check; every one must print nothing:

```bash
git rev-parse --verify --quiet refs/heads/feat/review-skills-m3
git ls-remote --heads origin feat/review-skills-m3
git rev-parse --abbrev-ref --symbolic-full-name '@{u}' 2>/dev/null
git worktree list --porcelain | grep -F 'branch refs/heads/feat/review-skills-m3'
```

Then rename (the directory stays where it is, per I9):

```bash
git branch -m jpsyx/review-skills-m3 feat/review-skills-m3 && git branch --show-current
```

Expected: `feat/review-skills-m3`.

- [ ] **Step 3: Record the green baseline**

Run:

```bash
(cd agent-skills/public-skills/review-protocol/tools && PYTHONDONTWRITEBYTECODE=1 python3 -m unittest discover -s tests -t .) && \
PYTHONDONTWRITEBYTECODE=1 python3 -m unittest discover -s agent-skills/public-skills/skills/diff-review/scripts -p "test_*.py"
```

Expected: `Ran 24 tests ... OK`, then `Ran 49 tests ... OK`.

- [ ] **Step 4: Commit the approved spec and this plan**

```bash
git add docs/superpowers/specs/2026-12-06-review-skills-m3-design.md docs/superpowers/plans/2026-12-06-review-skills-m3.md
git commit -m "docs(review-skills): add the review skills split design and plan" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 2: Vendor the helper with a sync tool and a drift test

help-me-pick: implement L2 (hours=1 cause=known material=familiar stakes=none verified=yes)

**Files:**
- Create: `agent-skills/tests/review-skills/sync_review_skills.py`
- Create: `agent-skills/tests/review-skills/test_vendored_helper_drift.py`
- Generate (by the sync tool): `agent-skills/public-skills/skills/{review-prep,review-critique,review-respond}/scripts/review_store.py` and `.../scripts/review_store_lib/*.py`

- [ ] **Step 1: Write the failing drift test**

Create `agent-skills/tests/review-skills/test_vendored_helper_drift.py`:

```python
"""Each review skill's vendored review store helper matches the canonical one."""

from __future__ import annotations

import io
import os
import shutil
import tempfile
import unittest
from pathlib import Path

import sync_review_skills

CANONICAL = sync_review_skills.CANONICAL_TOOLS_DIR


def _copy_helper(destination: Path) -> None:
    """Copy the canonical helper, without its tests or caches, to destination."""
    shutil.copytree(
        CANONICAL,
        destination,
        ignore=shutil.ignore_patterns("tests", "__pycache__"),
    )


class VendoredHelperDriftTests(unittest.TestCase):
    """The real skill folders carry byte-identical helper copies."""

    def test_every_skill_carries_a_byte_identical_helper(self) -> None:
        for name in sync_review_skills.SKILL_NAMES:
            with self.subTest(skill=name):
                vendored = sync_review_skills.SKILLS_DIR / name / "scripts"
                problems = sync_review_skills.compare_helper_trees(CANONICAL, vendored)
                self.assertEqual(
                    problems,
                    [],
                    f"Vendored helper drifted. Run: {sync_review_skills.SYNC_COMMAND}",
                )

    def test_the_vendored_set_excludes_tests_and_caches(self) -> None:
        files = sync_review_skills.list_helper_files(CANONICAL)
        self.assertIn(Path("review_store.py"), files)
        self.assertIn(Path("review_store_lib") / "__init__.py", files)
        self.assertFalse(any(path.parts[0] == "tests" for path in files))
        self.assertFalse(any("__pycache__" in path.parts for path in files))


class DriftDetectionSelfTests(unittest.TestCase):
    """The comparison reports every kind of drift, so it cannot pass by matching nothing."""

    def setUp(self) -> None:
        self._temp_dir = tempfile.TemporaryDirectory()
        self.vendored = Path(self._temp_dir.name) / "scripts"
        _copy_helper(self.vendored)

    def tearDown(self) -> None:
        self._temp_dir.cleanup()

    def _problems(self) -> list[str]:
        return sync_review_skills.compare_helper_trees(CANONICAL, self.vendored)

    def test_a_clean_copy_reports_nothing(self) -> None:
        self.assertEqual(self._problems(), [])

    def test_a_one_byte_change_is_reported(self) -> None:
        target = self.vendored / "review_store_lib" / "storage.py"
        data = bytearray(target.read_bytes())
        data[0] ^= 0x01
        target.write_bytes(bytes(data))
        self.assertTrue(any(p.startswith("changed ") and p.endswith("storage.py") for p in self._problems()))

    def test_an_extra_file_is_reported(self) -> None:
        (self.vendored / "review_store_lib" / "extra.py").write_text("VALUE = 1\n", encoding="utf-8")
        self.assertTrue(any(p.startswith("extra ") and p.endswith("extra.py") for p in self._problems()))

    def test_a_missing_file_is_reported(self) -> None:
        (self.vendored / "review_store_lib" / "operations.py").unlink()
        self.assertTrue(any(p.startswith("missing ") and p.endswith("operations.py") for p in self._problems()))

    def test_a_lost_executable_bit_is_reported(self) -> None:
        os.chmod(self.vendored / "review_store.py", 0o644)
        self.assertTrue(any(p.startswith("mode ") for p in self._problems()))


class SyncCommandTests(unittest.TestCase):
    """--check fails with the sync command, and a sync run repairs the drift."""

    def test_check_names_the_sync_command_and_sync_repairs_drift(self) -> None:
        with tempfile.TemporaryDirectory() as temp_dir:
            skills_dir = Path(temp_dir) / "skills"
            for name in sync_review_skills.SKILL_NAMES:
                _copy_helper(skills_dir / name / "scripts")
            (skills_dir / "review-critique" / "scripts" / "review_store.py").write_text("broken\n", encoding="utf-8")
            stderr = io.StringIO()
            code = sync_review_skills.main(
                ["sync_review_skills.py", "--check"],
                stdout=io.StringIO(),
                stderr=stderr,
                canonical_dir=CANONICAL,
                skills_dir=skills_dir,
            )
            self.assertEqual(code, 1)
            self.assertIn("sync_review_skills.py", stderr.getvalue())
            sync_review_skills.main(
                ["sync_review_skills.py"],
                stdout=io.StringIO(),
                stderr=io.StringIO(),
                canonical_dir=CANONICAL,
                skills_dir=skills_dir,
            )
            recheck = sync_review_skills.main(
                ["sync_review_skills.py", "--check"],
                stdout=io.StringIO(),
                stderr=io.StringIO(),
                canonical_dir=CANONICAL,
                skills_dir=skills_dir,
            )
            self.assertEqual(recheck, 0)

    def test_help_prints_usage_and_exits_zero(self) -> None:
        stdout = io.StringIO()
        code = sync_review_skills.main(["sync_review_skills.py", "--help"], stdout=stdout, stderr=io.StringIO())
        self.assertEqual(code, 0)
        self.assertIn("Usage:", stdout.getvalue())

    def test_an_unknown_argument_is_a_usage_error(self) -> None:
        code = sync_review_skills.main(["sync_review_skills.py", "--force"], stdout=io.StringIO(), stderr=io.StringIO())
        self.assertEqual(code, 2)


if __name__ == "__main__":
    unittest.main()
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `PYTHONDONTWRITEBYTECODE=1 python3 -m unittest discover -s agent-skills/tests/review-skills -p 'test_vendored_helper_drift.py' -v`

Expected: FAIL with `ModuleNotFoundError: No module named 'sync_review_skills'`.

- [ ] **Step 3: Write the sync tool**

Create `agent-skills/tests/review-skills/sync_review_skills.py` and make it executable (`chmod +x`):

```python
#!/usr/bin/env python3
"""Sync the vendored review files into the three public review skills.

Copies the canonical review store helper (review_store.py and every *.py file
under review_store_lib/) from agent-skills/public-skills/review-protocol/tools/
into each skill's scripts/ folder, preserving file modes and deleting vendored
helper files that no longer exist upstream. Also copies review-prep's
contracts/prose.md, the shared prose rules, into the other two skills.

Usage:
  python3 agent-skills/tests/review-skills/sync_review_skills.py [--check]

Options:
  --check     Report drift and change nothing. Exit 1 when any copy differs.
  -h, --help  Show this help on stdout and exit 0.

Examples:
  python3 agent-skills/tests/review-skills/sync_review_skills.py
  python3 agent-skills/tests/review-skills/sync_review_skills.py --check

Exit codes: 0 in sync or synced, 1 drift found by --check or a missing
canonical helper, 2 usage error.
"""

from __future__ import annotations

import os
import shutil
import stat
import sys
from collections.abc import Sequence
from pathlib import Path
from typing import TextIO

REPO_ROOT = Path(__file__).resolve().parents[3]
CANONICAL_TOOLS_DIR = REPO_ROOT / "agent-skills" / "public-skills" / "review-protocol" / "tools"
SKILLS_DIR = REPO_ROOT / "agent-skills" / "public-skills" / "skills"
SKILL_NAMES = ("review-prep", "review-critique", "review-respond")
PROSE_SOURCE_SKILL = "review-prep"
PROSE_RELATIVE_PATH = Path("contracts") / "prose.md"
SYNC_COMMAND = "python3 agent-skills/tests/review-skills/sync_review_skills.py"
PROGRAM_NAME = "sync_review_skills.py"


def _paint(stream: TextIO, code: str, text: str) -> str:
    """Color text for a terminal stream unless NO_COLOR or TERM=dumb is set."""
    is_tty = bool(getattr(stream, "isatty", lambda: False)())
    is_plain = bool(os.environ.get("NO_COLOR")) or os.environ.get("TERM") == "dumb"
    return f"\x1b[{code}m{text}\x1b[0m" if is_tty and not is_plain else text


def emit_error(stream: TextIO, message: str, remedy: str) -> None:
    """Write a red error line and a yellow indented recovery line."""
    stream.write(_paint(stream, "1;31", f"❌ {PROGRAM_NAME}: {message}") + "\n")
    stream.write(_paint(stream, "1;33", f"  ⚠️ {remedy}") + "\n")
    stream.flush()


def list_helper_files(tools_dir: Path) -> list[Path]:
    """Return the helper files to vendor, relative to tools_dir and sorted."""
    files = [Path("review_store.py")] if (tools_dir / "review_store.py").is_file() else []
    lib_dir = tools_dir / "review_store_lib"
    if lib_dir.is_dir():
        for path in lib_dir.rglob("*.py"):
            relative = path.relative_to(tools_dir)
            if "__pycache__" not in relative.parts:
                files.append(relative)
    return sorted(files)


def _is_executable(path: Path) -> bool:
    return bool(path.stat().st_mode & stat.S_IXUSR)


def compare_helper_trees(canonical_dir: Path, vendored_dir: Path) -> list[str]:
    """Describe every difference between the canonical and one vendored helper."""
    canonical = set(list_helper_files(canonical_dir))
    vendored = set(list_helper_files(vendored_dir))
    problems = [f"missing {vendored_dir / path}" for path in sorted(canonical - vendored)]
    problems += [f"extra {vendored_dir / path}" for path in sorted(vendored - canonical)]
    for relative in sorted(canonical & vendored):
        source, copy = canonical_dir / relative, vendored_dir / relative
        if source.read_bytes() != copy.read_bytes():
            problems.append(f"changed {copy}")
        elif _is_executable(source) != _is_executable(copy):
            problems.append(f"mode {copy}")
    return problems


def compare_prose_copies(skills_dir: Path) -> list[str]:
    """Describe every shared prose copy that differs from review-prep's source."""
    source = skills_dir / PROSE_SOURCE_SKILL / PROSE_RELATIVE_PATH
    if not source.is_file():
        return []
    expected = source.read_bytes()
    problems = []
    for name in SKILL_NAMES:
        copy = skills_dir / name / PROSE_RELATIVE_PATH
        if name == PROSE_SOURCE_SKILL:
            continue
        if not copy.is_file():
            problems.append(f"missing {copy}")
        elif copy.read_bytes() != expected:
            problems.append(f"changed {copy}")
    return problems


def find_drift(canonical_dir: Path, skills_dir: Path) -> list[str]:
    """Return every helper and prose difference across the three skills."""
    problems = []
    for name in SKILL_NAMES:
        problems += compare_helper_trees(canonical_dir, skills_dir / name / "scripts")
    return problems + compare_prose_copies(skills_dir)


def sync_helper(canonical_dir: Path, vendored_dir: Path) -> list[str]:
    """Copy the canonical helper into vendored_dir and delete stale copies."""
    actions = []
    canonical = list_helper_files(canonical_dir)
    for relative in canonical:
        source, target = canonical_dir / relative, vendored_dir / relative
        target.parent.mkdir(parents=True, exist_ok=True)
        if not target.is_file() or target.read_bytes() != source.read_bytes():
            shutil.copyfile(source, target)
            actions.append(f"copied {target}")
        shutil.copymode(source, target)
    for relative in sorted(set(list_helper_files(vendored_dir)) - set(canonical)):
        (vendored_dir / relative).unlink()
        actions.append(f"deleted {vendored_dir / relative}")
    return actions


def sync_prose(skills_dir: Path) -> list[str]:
    """Copy review-prep's contracts/prose.md into the other two skills."""
    source = skills_dir / PROSE_SOURCE_SKILL / PROSE_RELATIVE_PATH
    if not source.is_file():
        return []
    actions = []
    for name in SKILL_NAMES:
        target = skills_dir / name / PROSE_RELATIVE_PATH
        if name == PROSE_SOURCE_SKILL or (target.is_file() and target.read_bytes() == source.read_bytes()):
            continue
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(source, target)
        actions.append(f"copied {target}")
    return actions


def _run_check(canonical_dir: Path, skills_dir: Path, stderr: TextIO) -> int:
    problems = find_drift(canonical_dir, skills_dir)
    if not problems:
        stderr.write(_paint(stderr, "1;32", "✅ Vendored helper and shared prose copies are in sync.") + "\n")
        return 0
    for problem in problems:
        stderr.write(_paint(stderr, "1;31", f"❌ drift: {problem}") + "\n")
    stderr.write(_paint(stderr, "1;33", f"  ⚠️ Run {SYNC_COMMAND} to resync the copies.") + "\n")
    return 1


def main(
    argv: Sequence[str],
    *,
    stdout: TextIO | None = None,
    stderr: TextIO | None = None,
    canonical_dir: Path = CANONICAL_TOOLS_DIR,
    skills_dir: Path = SKILLS_DIR,
) -> int:
    """Sync or check the vendored copies; return 0, 1, or 2."""
    out = sys.stdout if stdout is None else stdout
    err = sys.stderr if stderr is None else stderr
    args = list(argv[1:])
    if any(arg in ("-h", "--help") for arg in args):
        out.write(__doc__ or "")
        return 0
    if args not in ([], ["--check"]):
        emit_error(err, f"Unsupported arguments: {' '.join(args)}", f"Run {SYNC_COMMAND} --help for usage.")
        err.write(__doc__ or "")
        return 2
    if not (canonical_dir / "review_store.py").is_file():
        emit_error(err, f"Canonical helper not found in {canonical_dir}.", "Run this from a full checkout of the repository.")
        return 1
    if args == ["--check"]:
        return _run_check(canonical_dir, skills_dir, err)
    err.write("⏳ Syncing the vendored helper and shared prose copies...\n")
    actions = [action for name in SKILL_NAMES for action in sync_helper(canonical_dir, skills_dir / name / "scripts")]
    actions += sync_prose(skills_dir)
    for action in actions:
        err.write(f"  {action}\n")
    err.write(_paint(err, "1;32", f"✅ Synced with {len(actions)} change(s).") + "\n")
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv))
```

- [ ] **Step 4: Run the tests again to see the real drift**

Run: `PYTHONDONTWRITEBYTECODE=1 python3 -m unittest discover -s agent-skills/tests/review-skills -p 'test_vendored_helper_drift.py' -v`

Expected: FAIL only in `test_every_skill_carries_a_byte_identical_helper`, with `missing .../review-prep/scripts/review_store.py` (the folders do not exist yet). Every self-test passes.

- [ ] **Step 5: Vendor the helper into the three skills**

Run:

```bash
PYTHONDONTWRITEBYTECODE=1 python3 agent-skills/tests/review-skills/sync_review_skills.py && \
PYTHONDONTWRITEBYTECODE=1 python3 agent-skills/tests/review-skills/sync_review_skills.py --check
```

Expected: the first command lists 30 `copied` actions (10 files per skill); the second prints `✅ Vendored helper and shared prose copies are in sync.` and exits 0.

- [ ] **Step 6: Run the drift tests to verify they pass**

Run: `PYTHONDONTWRITEBYTECODE=1 python3 -m unittest discover -s agent-skills/tests/review-skills -p 'test_vendored_helper_drift.py' -v`

Expected: all tests PASS.

- [ ] **Step 7: Commit**

```bash
git add agent-skills/tests/review-skills/sync_review_skills.py agent-skills/tests/review-skills/test_vendored_helper_drift.py \
  agent-skills/public-skills/skills/review-prep/scripts agent-skills/public-skills/skills/review-critique/scripts \
  agent-skills/public-skills/skills/review-respond/scripts
git diff --cached --name-only | grep -c '__pycache__'
git commit -m "test(review-skills): vendor the review store helper with a sync tool and drift test" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

Expected before the commit: the `grep -c` prints `0` (`__pycache__/` is gitignored, so bytecode is never staged).

---

### Task 3: Zero-coupling rules and their test

help-me-pick: implement L2 (hours=1.5 cause=known material=familiar stakes=none verified=yes)

**Files:**
- Create: `agent-skills/tests/review-skills/coupling_rules.py`
- Create: `agent-skills/tests/review-skills/test_zero_coupling.py`

- [ ] **Step 1: Write the failing zero-coupling test**

Create `agent-skills/tests/review-skills/test_zero_coupling.py`:

```python
"""No review skill folder couples to a viewer, the forge, a sibling, or the legacy skill."""

from __future__ import annotations

import tempfile
import unittest
from pathlib import Path

import coupling_rules

PATTERN_SAMPLES = (
    "run dif now",
    "the jpr tool",
    "import socket",
    "from socket import create_connection",
    "connect to /tmp/review.sock",
    "gh api repos/acme/app/pulls/1/comments -X POST",
    "gh api repos/acme/app/pulls/1 --method PATCH",
    "gh api repos/acme/app/issues/1/comments -f body=hi",
    "gh api repos/acme/app/issues/1/comments -F body=@reply.md",
    "gh api repos/acme/app/issues/1/comments --field body=hi",
    "gh api repos/acme/app/issues/1/comments --raw-field body=hi",
    "gh api repos/acme/app/pulls/1/reviews --input review.json",
)
NETWORK_VIOLATIONS = (
    'urllib.request.Request(url, data=b"x")',
    'urllib.request.Request(url, b"x")',
    'urllib.request.Request(url, method="POST")',
    "Request(url, method=verb)",
    'urllib.request.urlopen(url, b"x")',
    "urlopen(url, data=payload)",
)
NETWORK_ALLOWED = (
    "urllib.request.Request(url)",
    'urllib.request.Request(url, method="GET")',
    "urllib.request.urlopen(req, timeout=20)",
)


def _plant(skill_dir: Path, name: str, text: str) -> None:
    skill_dir.mkdir(parents=True, exist_ok=True)
    (skill_dir / name).write_text(text, encoding="utf-8")


class RealSkillFoldersTests(unittest.TestCase):
    """The three shipped folders break no coupling rule."""

    def test_no_skill_folder_breaks_a_coupling_rule(self) -> None:
        for name in coupling_rules.SKILL_NAMES:
            with self.subTest(skill=name):
                skill_dir = coupling_rules.SKILLS_DIR / name
                self.assertTrue(skill_dir.is_dir(), f"missing {skill_dir}")
                violations = coupling_rules.find_skill_violations(skill_dir, name)
                self.assertEqual([v.describe() for v in violations], [])


class ScannerSelfTests(unittest.TestCase):
    """Every rule fires on a planted violation, so the scanner cannot pass by matching nothing."""

    def setUp(self) -> None:
        self._temp_dir = tempfile.TemporaryDirectory()
        self.skill_dir = Path(self._temp_dir.name) / "review-prep"

    def tearDown(self) -> None:
        self._temp_dir.cleanup()

    def _details(self) -> list[str]:
        return [v.detail for v in coupling_rules.find_skill_violations(self.skill_dir, "review-prep")]

    def test_every_forbidden_substring_is_reported_in_any_case(self) -> None:
        for tokens in coupling_rules.FORBIDDEN_SUBSTRINGS.values():
            for token in tokens:
                with self.subTest(token=token):
                    _plant(self.skill_dir, "notes.md", f"See {token.upper()} here.\n")
                    self.assertIn(token, self._details())

    def test_every_forbidden_pattern_is_reported(self) -> None:
        for sample in PATTERN_SAMPLES:
            with self.subTest(sample=sample):
                _plant(self.skill_dir, "notes.md", f"{sample}\n")
                self.assertTrue(self._details(), sample)

    def test_sibling_and_legacy_names_are_reported_but_the_own_name_is_not(self) -> None:
        for token in ("review-critique", "review-respond", "diff-review", "review-protocol"):
            with self.subTest(token=token):
                _plant(self.skill_dir, "notes.md", f"Use {token} next.\n")
                self.assertIn(token, self._details())
        _plant(self.skill_dir, "notes.md", "This is review-prep.\n")
        self.assertEqual(self._details(), [])

    def test_an_em_dash_is_reported(self) -> None:
        _plant(self.skill_dir, "notes.md", "One clause \u2014 another.\n")
        self.assertIn("em dash (U+2014)", self._details())

    def test_python_requests_that_send_data_are_reported(self) -> None:
        for call in NETWORK_VIOLATIONS:
            with self.subTest(call=call):
                _plant(self.skill_dir, "tool.py", f"import urllib.request\nfrom urllib.request import Request, urlopen\n{call}\n")
                self.assertTrue(any(v.rule == "python network" for v in coupling_rules.find_skill_violations(self.skill_dir, "review-prep")))

    def test_read_only_requests_are_allowed(self) -> None:
        for call in NETWORK_ALLOWED:
            with self.subTest(call=call):
                _plant(self.skill_dir, "tool.py", f"import urllib.request\n{call}\n")
                self.assertEqual(self._details(), [])

    def test_png_files_are_skipped(self) -> None:
        self.skill_dir.mkdir(parents=True)
        (self.skill_dir / "shot.png").write_bytes(b"\x89PNG difit localhost")
        self.assertEqual(self._details(), [])

    def test_bytecode_caches_are_skipped(self) -> None:
        _plant(self.skill_dir / "scripts" / "__pycache__", "x.md", "difit\n")
        self.assertEqual(self._details(), [])


if __name__ == "__main__":
    unittest.main()
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `PYTHONDONTWRITEBYTECODE=1 python3 -m unittest discover -s agent-skills/tests/review-skills -p 'test_zero_coupling.py' -v`

Expected: FAIL with `ModuleNotFoundError: No module named 'coupling_rules'`.

- [ ] **Step 3: Write the coupling rules**

Create `agent-skills/tests/review-skills/coupling_rules.py`:

```python
"""Zero-coupling and self-containment rules for the public review skills.

Each public review skill must install and run alone. These rules reject any
file in a skill folder that names a viewer, a viewer transport, a remote
comment write, a sibling or legacy skill, or an em dash; any Python request
that sends a body or uses a method other than GET; and any markdown link or
script path that leaves the folder or points at nothing.
"""

from __future__ import annotations

import ast
import re
from collections.abc import Iterator
from dataclasses import dataclass
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[3]
SKILLS_DIR = REPO_ROOT / "agent-skills" / "public-skills" / "skills"
SKILL_NAMES = ("review-prep", "review-critique", "review-respond")
LEGACY_AND_PROTOCOL_NAMES = ("diff-review", "review-protocol")
BINARY_SUFFIXES = frozenset({".png"})
SKIPPED_DIR_NAMES = frozenset({"__pycache__"})
EM_DASH = "\u2014"

FORBIDDEN_SUBSTRINGS: dict[str, tuple[str, ...]] = {
    "viewer or legacy tooling": (
        "difit",
        ".difit",
        "jpr-review",
        "ava-review.nvim",
        "JPR_SOCKET",
        "-github.json",
        "-held.json",
        "ensure-command.py",
    ),
    "viewer transport": (
        "localhost",
        "127.0.0.1",
        "0.0.0.0",
        "comment-imports",
        "comparison_update_url",
        ".session-",
        "AF_UNIX",
        "socketserver",
        "http.server",
    ),
    "remote comment posting": (
        "gh pr comment",
        "gh pr review",
        "addPullRequestReview",
        "addPullRequestReviewComment",
    ),
}
FORBIDDEN_PATTERNS: dict[str, tuple[str, ...]] = {
    "viewer or legacy tooling": (r"\bdif\b", r"\bjpr\b"),
    "viewer transport": (r"\bimport socket\b", r"\bfrom socket\b", r"\.sock\b"),
    "remote comment posting": (
        r"\bgh api\b.*(?:(?<!\S)-X\b|--method\b|(?<!\S)-f\b|--field\b|--raw-field\b|--input\b)",
    ),
}
REQUEST_CALL_NAMES = frozenset({"Request", "request.Request", "urllib.request.Request"})
URLOPEN_CALL_NAMES = frozenset({"urlopen", "request.urlopen", "urllib.request.urlopen"})


@dataclass(frozen=True)
class Violation:
    """One rule a file breaks, with its location."""

    path: Path
    line: int
    rule: str
    detail: str

    def describe(self) -> str:
        """Return a one-line, clickable description of the violation."""
        return f"{self.path}:{self.line}: {self.rule}: {self.detail}"


def iter_skill_files(skill_dir: Path) -> Iterator[Path]:
    """Yield every regular file in a skill folder, skipping bytecode caches."""
    for path in sorted(skill_dir.rglob("*")):
        if path.is_file() and not SKIPPED_DIR_NAMES.intersection(path.relative_to(skill_dir).parts):
            yield path


def forbidden_name_tokens(skill_name: str) -> tuple[str, ...]:
    """Return the skill names a folder may not mention: legacy, protocol, and siblings."""
    return LEGACY_AND_PROTOCOL_NAMES + tuple(name for name in SKILL_NAMES if name != skill_name)


def find_line_violations(path: Path, text: str, skill_name: str) -> list[Violation]:
    """Return every forbidden token, pattern, name, and em dash in a text file."""
    violations: list[Violation] = []
    name_tokens = forbidden_name_tokens(skill_name)
    for number, line in enumerate(text.splitlines(), 1):
        lowered = line.lower()
        for rule, tokens in FORBIDDEN_SUBSTRINGS.items():
            violations += [Violation(path, number, rule, token) for token in tokens if token.lower() in lowered]
        for rule, patterns in FORBIDDEN_PATTERNS.items():
            violations += [
                Violation(path, number, rule, pattern)
                for pattern in patterns
                if re.search(pattern, line, re.IGNORECASE)
            ]
        violations += [Violation(path, number, "sibling or legacy skill", token) for token in name_tokens if token in lowered]
        if EM_DASH in line:
            violations.append(Violation(path, number, "typography", "em dash (U+2014)"))
    return violations


def _dotted_name(node: ast.AST) -> str:
    if isinstance(node, ast.Name):
        return node.id
    if isinstance(node, ast.Attribute):
        prefix = _dotted_name(node.value)
        return f"{prefix}.{node.attr}" if prefix else node.attr
    return ""


def _keyword_value(call: ast.Call, name: str) -> ast.AST | None:
    return next((keyword.value for keyword in call.keywords if keyword.arg == name), None)


def find_network_violations(path: Path, source: str) -> list[Violation]:
    """Reject urllib requests that carry a body or use a method other than GET."""
    violations = []
    for node in ast.walk(ast.parse(source, filename=str(path))):
        if not isinstance(node, ast.Call):
            continue
        name = _dotted_name(node.func)
        sends_data = len(node.args) >= 2 or _keyword_value(node, "data") is not None
        if name in REQUEST_CALL_NAMES:
            method = _keyword_value(node, "method") or (node.args[5] if len(node.args) >= 6 else None)
            if sends_data:
                violations.append(Violation(path, node.lineno, "python network", f"{name}(...) sends data"))
            if method is not None and not (isinstance(method, ast.Constant) and method.value == "GET"):
                violations.append(Violation(path, node.lineno, "python network", f"{name}(...) uses a non-GET method"))
        elif name in URLOPEN_CALL_NAMES and sends_data:
            violations.append(Violation(path, node.lineno, "python network", f"{name}(...) sends data"))
    return violations


def find_skill_violations(skill_dir: Path, skill_name: str) -> list[Violation]:
    """Return every coupling violation in one skill folder."""
    violations: list[Violation] = []
    for path in iter_skill_files(skill_dir):
        if path.suffix.lower() in BINARY_SUFFIXES:
            continue
        text = path.read_text(encoding="utf-8")
        violations += find_line_violations(path, text, skill_name)
        if path.suffix == ".py":
            violations += find_network_violations(path, text)
    return violations
```

The `-F` pattern is not listed separately: matching is case-insensitive, so `(?<!\S)-f\b` also catches `-F`.

- [ ] **Step 4: Run the tests to verify they pass**

Run: `PYTHONDONTWRITEBYTECODE=1 python3 -m unittest discover -s agent-skills/tests/review-skills -p 'test_zero_coupling.py' -v`

Expected: all tests PASS. The three real folders hold only the vendored helper so far, which the spec's design-time scan confirmed is clean.

- [ ] **Step 5: Commit**

```bash
git add agent-skills/tests/review-skills/coupling_rules.py agent-skills/tests/review-skills/test_zero_coupling.py
git commit -m "test(review-skills): add zero-coupling rules for the review skill folders" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 4: Self-containment rules, their test, and the three SKILL.md entry files

help-me-pick: implement L2 (hours=2 cause=known material=familiar stakes=none verified=yes)

**Files:**
- Modify: `agent-skills/tests/review-skills/coupling_rules.py` (append markdown and frontmatter rules)
- Create: `agent-skills/tests/review-skills/test_skill_self_containment.py`
- Create: `agent-skills/public-skills/skills/review-prep/SKILL.md` (entry stub; Task 14 writes the body)
- Create: `agent-skills/public-skills/skills/review-critique/SKILL.md` (entry stub; Task 16 writes the body)
- Create: `agent-skills/public-skills/skills/review-respond/SKILL.md` (entry stub; Task 17 writes the body)

- [ ] **Step 1: Write the failing self-containment test**

Create `agent-skills/tests/review-skills/test_skill_self_containment.py`:

```python
"""Each review skill folder is complete on its own: frontmatter, links, script paths, install."""

from __future__ import annotations

import os
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

import coupling_rules

EXPECTED_DESCRIPTIONS = {
    "review-prep": (
        "Use when preparing a branch or working-tree diff for code review, including writing the diff guide, "
        "summary, manual test plan, explainer threads, or an as-built walkthrough with a compact PDF, managing "
        "the guide and viewed files, reprinting the review summary, or pruning review state left by deleted "
        "branches. Writes only tool-agnostic review files under the XDG state directory."
    ),
    "review-critique": (
        "Use when asked to critique a pull request or a local diff as the reviewer, reading the change against "
        "the project's own rules and recording each finding, with a severity, as a local review thread. Never "
        "edits the code and never posts to the forge."
    ),
    "review-respond": (
        "Use when answering open human comments on local review threads as the engineer, including answering "
        "questions, applying requested fixes under the comparison's commit policy, replying on each thread, "
        "updating thread state, and refreshing viewed files."
    ),
}
GIT_IDENTITY = ("-c", "user.name=Review Skills Test", "-c", "user.email=review-skills-test@example.com")


def _clean_env(work_dir: Path) -> dict[str, str]:
    """Return an environment with no inherited Git overrides and a private HOME and XDG state."""
    env = {key: value for key, value in os.environ.items() if not key.startswith("GIT_")}
    env.update(
        {
            "HOME": str(work_dir / "home"),
            "XDG_STATE_HOME": str(work_dir / "state"),
            "GIT_CONFIG_NOSYSTEM": "1",
            "PYTHONDONTWRITEBYTECODE": "1",
        }
    )
    (work_dir / "home").mkdir(exist_ok=True)
    return env


def _run(command: list[str], cwd: Path, env: dict[str, str]) -> subprocess.CompletedProcess[str]:
    return subprocess.run(command, cwd=cwd, env=env, capture_output=True, text=True, check=False)


def _make_repo(work_dir: Path, env: dict[str, str]) -> Path:
    repo = work_dir / "repo"
    repo.mkdir()
    _run(["git", "init", "-b", "develop"], repo, env)
    (repo / "README.md").write_text("scratch\n", encoding="utf-8")
    _run(["git", "add", "README.md"], repo, env)
    _run(["git", *GIT_IDENTITY, "commit", "-m", "base"], repo, env)
    return repo


def run_standalone_install(skill_dir: Path, work_dir: Path) -> list[str]:
    """Copy one skill folder alone into work_dir and return every failed check."""
    copy = work_dir / skill_dir.name
    shutil.copytree(skill_dir, copy, ignore=shutil.ignore_patterns("__pycache__"))
    env = _clean_env(work_dir)
    failures = []
    scripts_dir = copy / "scripts"
    if (scripts_dir / "tests").is_dir():
        tests = _run([sys.executable, "-m", "unittest", "discover", "-s", "tests", "-t", "."], scripts_dir, env)
        if tests.returncode != 0:
            failures.append(f"scripts/tests failed:\n{tests.stderr[-4000:]}")
    helper = str(scripts_dir / "review_store.py")
    help_run = _run([sys.executable, helper, "--help"], work_dir, env)
    if help_run.returncode != 0 or "resolve-dir" not in help_run.stdout:
        failures.append(f"review_store.py --help failed: {help_run.stderr}")
    repo = _make_repo(work_dir, env)
    resolved = _run([sys.executable, helper, "--repo", str(repo), "resolve-dir", "--raw"], work_dir, env)
    expected_root = str(work_dir / "state" / "ava-review")
    if resolved.returncode != 0 or not resolved.stdout.strip().startswith(expected_root):
        failures.append(f"resolve-dir --raw failed: {resolved.stdout}{resolved.stderr}")
    return failures


class FrontmatterTests(unittest.TestCase):
    """Each SKILL.md names its folder and carries the approved description."""

    def test_frontmatter_names_the_folder_and_carries_the_description(self) -> None:
        for name in coupling_rules.SKILL_NAMES:
            with self.subTest(skill=name):
                fields = coupling_rules.read_frontmatter(coupling_rules.SKILLS_DIR / name / "SKILL.md")
                self.assertEqual(fields.get("name"), name)
                description = fields.get("description", "")
                self.assertTrue(description.startswith("Use when"))
                self.assertLessEqual(len(description), 1024)
                self.assertEqual(description, EXPECTED_DESCRIPTIONS[name])


class LinkAndPathTests(unittest.TestCase):
    """Every link, anchor, and script path in a skill resolves inside that skill."""

    def test_every_link_and_anchor_resolves_inside_the_skill(self) -> None:
        for name in coupling_rules.SKILL_NAMES:
            with self.subTest(skill=name):
                violations = coupling_rules.find_link_violations(coupling_rules.SKILLS_DIR / name)
                self.assertEqual([v.describe() for v in violations], [])

    def test_every_script_path_exists_inside_the_skill(self) -> None:
        for name in coupling_rules.SKILL_NAMES:
            with self.subTest(skill=name):
                violations = coupling_rules.find_script_path_violations(coupling_rules.SKILLS_DIR / name)
                self.assertEqual([v.describe() for v in violations], [])


class StandaloneInstallTests(unittest.TestCase):
    """Each folder, copied alone into an empty directory, passes its own checks."""

    def test_each_skill_runs_alone_from_an_empty_directory(self) -> None:
        for name in coupling_rules.SKILL_NAMES:
            with self.subTest(skill=name), tempfile.TemporaryDirectory() as temp_dir:
                failures = run_standalone_install(coupling_rules.SKILLS_DIR / name, Path(temp_dir))
                self.assertEqual(failures, [])


class RuleSelfTests(unittest.TestCase):
    """The link, anchor, path, and frontmatter rules fire on planted defects."""

    def setUp(self) -> None:
        self._temp_dir = tempfile.TemporaryDirectory()
        self.skill_dir = Path(self._temp_dir.name) / "review-prep"
        (self.skill_dir / "modes").mkdir(parents=True)
        (self.skill_dir / "scripts").mkdir()
        (self.skill_dir / "scripts" / "tool.py").write_text("VALUE = 1\n", encoding="utf-8")
        (self.skill_dir / "modes" / "target.md").write_text("# Target\n\n## Real heading, with a comma\n", encoding="utf-8")

    def tearDown(self) -> None:
        self._temp_dir.cleanup()

    def _write_skill(self, body: str) -> None:
        (self.skill_dir / "SKILL.md").write_text(f"---\nname: review-prep\ndescription: Use when testing.\n---\n\n{body}", encoding="utf-8")

    def _link_details(self) -> list[str]:
        return [v.detail for v in coupling_rules.find_link_violations(self.skill_dir)]

    def test_valid_links_and_anchors_pass(self) -> None:
        self._write_skill(
            "# Skill\n\n[target](modes/target.md#real-heading-with-a-comma), [self](#skill), "
            "[site](https://example.com/x), `[code](missing.md)`\n\n```text\n[fenced](missing.md)\n```\n"
        )
        self.assertEqual(self._link_details(), [])

    def test_a_missing_target_is_reported(self) -> None:
        self._write_skill("[gone](modes/gone.md)\n")
        self.assertTrue(any("does not exist" in d for d in self._link_details()))

    def test_a_missing_anchor_is_reported(self) -> None:
        self._write_skill("[bad](modes/target.md#no-such-heading)\n")
        self.assertTrue(any("anchor" in d for d in self._link_details()))

    def test_a_link_that_leaves_the_folder_is_reported(self) -> None:
        (self.skill_dir.parent / "outside.md").write_text("# Outside\n", encoding="utf-8")
        self._write_skill("[out](../outside.md)\n")
        self.assertTrue(any("leaves the skill folder" in d for d in self._link_details()))

    def test_script_paths_must_exist_and_stay_inside(self) -> None:
        self._write_skill(
            "Run `python3 <skill-dir>/scripts/tool.py`, then `scripts/missing.py`, "
            "then `scripts/../../escape.py`, but not `apps/other/scripts/elsewhere.py`.\n"
        )
        details = [v.detail for v in coupling_rules.find_script_path_violations(self.skill_dir)]
        self.assertEqual(len(details), 2, details)
        self.assertTrue(any("scripts/missing.py" in d and "does not exist" in d for d in details))
        self.assertTrue(any("escape.py" in d and "leaves the skill folder" in d for d in details))

    def test_script_paths_inside_markdown_example_fences_are_skipped(self) -> None:
        self._write_skill(
            "````markdown\n**File: `scripts/db/example.ts`**\n\n```ts\nconst x = 1;\n```\n````\n\n"
            "```bash\npython3 scripts/missing.py\n```\n"
        )
        details = [v.detail for v in coupling_rules.find_script_path_violations(self.skill_dir)]
        self.assertEqual(len(details), 1, details)
        self.assertIn("scripts/missing.py", details[0])

    def test_frontmatter_is_read_and_a_missing_block_yields_nothing(self) -> None:
        self._write_skill("# Skill\n")
        fields = coupling_rules.read_frontmatter(self.skill_dir / "SKILL.md")
        self.assertEqual(fields, {"name": "review-prep", "description": "Use when testing."})
        (self.skill_dir / "SKILL.md").write_text("# No frontmatter\n", encoding="utf-8")
        self.assertEqual(coupling_rules.read_frontmatter(self.skill_dir / "SKILL.md"), {})

    def test_heading_slugs_follow_github_rules(self) -> None:
        self.assertEqual(coupling_rules.slugify_heading("Size a diagram by its shape, not by shrinking its type"), "size-a-diagram-by-its-shape-not-by-shrinking-its-type")
        self.assertEqual(coupling_rules.slugify_heading("save-artifact.py"), "save-artifactpy")
        self.assertEqual(coupling_rules.slugify_heading("The default reply is `Done.`"), "the-default-reply-is-done")


if __name__ == "__main__":
    unittest.main()
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `PYTHONDONTWRITEBYTECODE=1 python3 -m unittest discover -s agent-skills/tests/review-skills -p 'test_skill_self_containment.py' -v`

Expected: FAIL with `AttributeError: module 'coupling_rules' has no attribute 'read_frontmatter'` (and the same for the other new functions).

- [ ] **Step 3: Append the markdown and frontmatter rules to `coupling_rules.py`**

Append to the end of `agent-skills/tests/review-skills/coupling_rules.py`:

```python
FENCE_RE = re.compile(r"^\s{0,3}(`{3,}|~{3,})")
HEADING_RE = re.compile(r"^\s{0,3}(#{1,6})\s+(.*?)\s*#*\s*$")
LINK_RE = re.compile(r"!?\[(?:[^\[\]]|\[[^\]]*\])*\]\(\s*<?([^)\s>]+)>?(?:\s+\"[^\"]*\")?\s*\)")
CODE_SPAN_RE = re.compile(r"(`+)(?:(?!\1).)+?\1")
URL_SCHEME_RE = re.compile(r"^[a-z][a-z0-9+.-]*:", re.IGNORECASE)
SCRIPT_TOKEN_RE = re.compile(r"(?<![\w./-])(?:<skill-dir>/)?(scripts/[^\s`'\")\]>,;|]*)")
FENCE_INFO_RE = re.compile(r"^\s{0,3}(`{3,}|~{3,})\s*([^\s`]*)")
EXAMPLE_FENCE_LANGUAGES = frozenset({"markdown", "md"})


def strip_fenced_blocks(text: str) -> list[str]:
    """Return text's lines with every fenced code block blanked out."""
    lines: list[str] = []
    fence: str | None = None
    for line in text.splitlines():
        match = FENCE_RE.match(line)
        if fence is not None:
            if match and match.group(1)[0] == fence[0] and len(match.group(1)) >= len(fence):
                fence = None
            lines.append("")
        elif match:
            fence = match.group(1)
            lines.append("")
        else:
            lines.append(line)
    return lines


def slugify_heading(heading: str) -> str:
    """Return the GitHub anchor slug for a markdown heading's text."""
    text = re.sub(r"<[^>]+>", "", heading).strip().lower()
    return re.sub(r"[^\w\- ]", "", text).replace(" ", "-")


def heading_anchors(markdown_path: Path) -> set[str]:
    """Return every heading anchor in a markdown file, with GitHub's duplicate suffixes."""
    anchors: set[str] = set()
    seen: dict[str, int] = {}
    for line in strip_fenced_blocks(markdown_path.read_text(encoding="utf-8")):
        match = HEADING_RE.match(line)
        if not match:
            continue
        base = slugify_heading(match.group(2))
        count = seen.get(base, 0)
        seen[base] = count + 1
        anchors.add(base if count == 0 else f"{base}-{count}")
    return anchors


def _is_inside(root: Path, path: Path) -> bool:
    return path == root or root in path.parents


def _link_problem(root: Path, markdown_path: Path, target: str) -> str | None:
    if URL_SCHEME_RE.match(target):
        return None
    path_text, _, anchor = target.partition("#")
    resolved = (markdown_path.parent / path_text).resolve() if path_text else markdown_path
    if not _is_inside(root, resolved):
        return "leaves the skill folder"
    if not resolved.exists():
        return "target does not exist"
    if anchor and resolved.suffix == ".md" and anchor not in heading_anchors(resolved):
        return "anchor matches no heading"
    return None


def find_link_violations(skill_dir: Path) -> list[Violation]:
    """Return every relative markdown link or anchor that does not resolve inside skill_dir."""
    root = skill_dir.resolve()
    violations = []
    for markdown_path in sorted(root.rglob("*.md")):
        lines = strip_fenced_blocks(markdown_path.read_text(encoding="utf-8"))
        for number, line in enumerate(lines, 1):
            for target in LINK_RE.findall(CODE_SPAN_RE.sub("", line)):
                problem = _link_problem(root, markdown_path, target)
                if problem:
                    violations.append(Violation(markdown_path, number, "link closure", f"{target}: {problem}"))
    return violations


def script_path_candidates(line: str) -> list[str]:
    """Return the scripts/... paths a markdown line names, skipping placeholders and globs."""
    candidates = []
    for match in SCRIPT_TOKEN_RE.finditer(line):
        candidate = match.group(1).rstrip(".:")
        if not any(marker in candidate for marker in ("*", "<", "{", "...")):
            candidates.append(candidate)
    return candidates


def lines_outside_example_fences(text: str) -> list[tuple[int, str]]:
    """Return numbered lines, skipping fenced blocks labeled markdown, which quote example documents."""
    kept: list[tuple[int, str]] = []
    fence: str | None = None
    is_example = False
    for number, line in enumerate(text.splitlines(), 1):
        match = FENCE_INFO_RE.match(line)
        if fence is not None:
            if match and match.group(1)[0] == fence[0] and len(match.group(1)) >= len(fence) and not match.group(2):
                fence = None
            elif not is_example:
                kept.append((number, line))
            continue
        if match:
            fence, is_example = match.group(1), match.group(2).lower() in EXAMPLE_FENCE_LANGUAGES
            continue
        kept.append((number, line))
    return kept


def find_script_path_violations(skill_dir: Path) -> list[Violation]:
    """Return every scripts/... path in markdown that is missing or leaves skill_dir.

    Commands in code spans and in bash, sh, text, or unlabeled fences are
    checked. A fence labeled markdown quotes an example document, such as a
    walkthrough excerpt from another repository, so its paths are skipped.
    """
    root = skill_dir.resolve()
    violations = []
    for markdown_path in sorted(root.rglob("*.md")):
        for number, line in lines_outside_example_fences(markdown_path.read_text(encoding="utf-8")):
            for candidate in script_path_candidates(line):
                resolved = (root / candidate).resolve()
                if not _is_inside(root, resolved):
                    violations.append(Violation(markdown_path, number, "script path", f"{candidate}: leaves the skill folder"))
                elif not resolved.exists():
                    violations.append(Violation(markdown_path, number, "script path", f"{candidate}: does not exist"))
    return violations


def read_frontmatter(skill_md: Path) -> dict[str, str]:
    """Parse the flat `key: value` frontmatter block at the top of a SKILL.md."""
    lines = skill_md.read_text(encoding="utf-8").splitlines()
    if not lines or lines[0].strip() != "---":
        return {}
    fields: dict[str, str] = {}
    for line in lines[1:]:
        if line.strip() == "---":
            return fields
        key, separator, value = line.partition(":")
        if separator and not line.startswith((" ", "\t")):
            fields[key.strip()] = value.strip()
    return {}
```

- [ ] **Step 4: Run the tests to see the real-folder failures**

Run: `PYTHONDONTWRITEBYTECODE=1 python3 -m unittest discover -s agent-skills/tests/review-skills -p 'test_skill_self_containment.py' -v`

Expected: every `RuleSelfTests` test PASSES; `test_frontmatter_names_the_folder_and_carries_the_description` FAILS with `FileNotFoundError` for `review-prep/SKILL.md`. The link, script-path, and standalone tests already PASS, since the folders hold only the vendored helper.

- [ ] **Step 5: Create the three SKILL.md entry files**

Each file holds its final frontmatter and a short body. Tasks 14, 16, and 17 replace each body.

`agent-skills/public-skills/skills/review-prep/SKILL.md`:

```markdown
---
name: review-prep
description: Use when preparing a branch or working-tree diff for code review, including writing the diff guide, summary, manual test plan, explainer threads, or an as-built walkthrough with a compact PDF, managing the guide and viewed files, reprinting the review summary, or pruning review state left by deleted branches. Writes only tool-agnostic review files under the XDG state directory.
---

# Review Prep

Prepare a diff for review as its author, writing only the review files that
`scripts/review_store.py` resolves under the XDG state directory.
```

`agent-skills/public-skills/skills/review-critique/SKILL.md`:

```markdown
---
name: review-critique
description: Use when asked to critique a pull request or a local diff as the reviewer, reading the change against the project's own rules and recording each finding, with a severity, as a local review thread. Never edits the code and never posts to the forge.
---

# Review Critique

Critique a pull request or a local diff as its reviewer, recording each finding
as a local review thread through `scripts/review_store.py`.
```

`agent-skills/public-skills/skills/review-respond/SKILL.md`:

```markdown
---
name: review-respond
description: Use when answering open human comments on local review threads as the engineer, including answering questions, applying requested fixes under the comparison's commit policy, replying on each thread, updating thread state, and refreshing viewed files.
---

# Review Respond

Answer open human comments on local review threads as the engineer, through
`scripts/review_store.py`.
```

- [ ] **Step 6: Run the cross-folder suite to verify it passes**

Run: `PYTHONDONTWRITEBYTECODE=1 python3 -m unittest discover -s agent-skills/tests/review-skills -p 'test_*.py' -v`

Expected: all tests in the three test files (`test_vendored_helper_drift.py`, `test_zero_coupling.py`, `test_skill_self_containment.py`) PASS.

- [ ] **Step 7: Commit**

```bash
git add agent-skills/tests/review-skills/coupling_rules.py agent-skills/tests/review-skills/test_skill_self_containment.py \
  agent-skills/public-skills/skills/review-prep/SKILL.md agent-skills/public-skills/skills/review-critique/SKILL.md \
  agent-skills/public-skills/skills/review-respond/SKILL.md
git commit -m "test(review-skills): add self-containment checks and skill entry files" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 5: Shared prose rules and their drift test

help-me-pick: implement L2 (hours=0.5 cause=known material=familiar stakes=published verified=yes)

**Files:**
- Create: `agent-skills/tests/review-skills/test_shared_prose_drift.py`
- Create: `agent-skills/public-skills/skills/review-prep/contracts/prose.md` (sync source, adapted from legacy `contracts/prose.md`)
- Generate (by the sync tool): `agent-skills/public-skills/skills/review-critique/contracts/prose.md`, `agent-skills/public-skills/skills/review-respond/contracts/prose.md`

- [ ] **Step 1: Write the failing prose drift test**

Create `agent-skills/tests/review-skills/test_shared_prose_drift.py`:

```python
"""The three shared prose copies are byte-identical and link only to their own headings."""

from __future__ import annotations

import unittest

import coupling_rules
import sync_review_skills

SOURCE = coupling_rules.SKILLS_DIR / "review-prep" / "contracts" / "prose.md"


class SharedProseDriftTests(unittest.TestCase):
    """review-prep's prose.md is the source; the other two skills carry exact copies."""

    def test_every_skill_carries_the_review_prep_copy(self) -> None:
        self.assertTrue(SOURCE.is_file(), f"missing {SOURCE}")
        expected = SOURCE.read_bytes()
        for name in coupling_rules.SKILL_NAMES:
            with self.subTest(skill=name):
                copy = coupling_rules.SKILLS_DIR / name / "contracts" / "prose.md"
                self.assertTrue(copy.is_file(), f"missing {copy}. Run: {sync_review_skills.SYNC_COMMAND}")
                self.assertEqual(copy.read_bytes(), expected, f"{copy} drifted. Run: {sync_review_skills.SYNC_COMMAND}")

    def test_every_link_is_a_same_file_anchor_that_resolves(self) -> None:
        anchors = coupling_rules.heading_anchors(SOURCE)
        targets = [
            target
            for line in coupling_rules.strip_fenced_blocks(SOURCE.read_text(encoding="utf-8"))
            for target in coupling_rules.LINK_RE.findall(coupling_rules.CODE_SPAN_RE.sub("", line))
        ]
        self.assertTrue(targets, "the contents list should link to the file's own headings")
        for target in targets:
            with self.subTest(target=target):
                self.assertTrue(target.startswith("#"), f"{target} leaves the file")
                self.assertIn(target[1:], anchors)


if __name__ == "__main__":
    unittest.main()
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `PYTHONDONTWRITEBYTECODE=1 python3 -m unittest discover -s agent-skills/tests/review-skills -p 'test_shared_prose_drift.py' -v`

Expected: FAIL with `missing .../review-prep/contracts/prose.md`, and `FileNotFoundError` in the link test.

- [ ] **Step 3: Copy the legacy prose rules and make them link-free**

Run:

```bash
mkdir -p agent-skills/public-skills/skills/review-prep/contracts && \
cp agent-skills/public-skills/skills/diff-review/contracts/prose.md agent-skills/public-skills/skills/review-prep/contracts/prose.md
```

Then make exactly these two edits in `agent-skills/public-skills/skills/review-prep/contracts/prose.md`. Every other sentence and table stays byte-for-byte.

Edit 1, the opening paragraph. Replace:

```markdown
Every piece of prose this skill writes follows these rules: the walkthrough,
explainer threads, PR findings, review summaries, Continue-mode replies, and
chat reports. They say what each sentence must do for a reader. The voice files,
[`review-comment-style.md`](../references/review-comment-style.md) and
[`reply-style.md`](../references/reply-style.md), say how long a comment runs
and in what voice, and the walkthrough files add what a document needs; none of
them relaxes a rule here.
```

with:

```markdown
Every piece of prose a review skill writes follows these rules: every
walkthrough, explainer thread, finding, reply, and chat report. They say what
each sentence must do for a reader. This skill's voice reference says how long
a comment or reply runs and in what voice, and the walkthrough files add what a
document needs; none of them relaxes a rule here.
```

Edit 2, in "Writing for a reader new to this code". Replace:

```markdown
it. In a walkthrough, that is the [Glossary](../walkthrough/glossary.md).
```

with:

```markdown
it. In a walkthrough, that is a walkthrough's glossary appendix.
```

- [ ] **Step 4: Sync the copies and verify the file is link-free and clean**

Run:

```bash
PYTHONDONTWRITEBYTECODE=1 python3 agent-skills/tests/review-skills/sync_review_skills.py && \
grep -n -E '\]\((\.\./|[a-z])' agent-skills/public-skills/skills/review-prep/contracts/prose.md; \
grep -n -i -E 'difit|diff-review|continue-mode' agent-skills/public-skills/skills/review-prep/contracts/prose.md; \
echo "grep done"
```

Expected: the sync lists two `copied` actions (review-critique and review-respond); both `grep` commands print nothing before `grep done`. The zero-coupling test in Step 5 also rejects any em dash.

- [ ] **Step 5: Run the cross-folder suite to verify it passes**

Run: `PYTHONDONTWRITEBYTECODE=1 python3 -m unittest discover -s agent-skills/tests/review-skills -p 'test_*.py' -v`

Expected: all tests PASS, including both prose drift tests.

- [ ] **Step 6: Commit**

```bash
git add agent-skills/tests/review-skills/test_shared_prose_drift.py agent-skills/public-skills/skills/*/contracts/prose.md
git commit -m "feat(review-skills): add the shared prose rules to each review skill" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 6: Test runner, package script, and CI job

help-me-pick: implement L1 (hours=0.5 cause=known material=familiar stakes=none verified=yes)

**Files:**
- Create: `agent-skills/tests/review-skills/run-tests.sh`
- Modify: `package.json` (add `test:review-skills` after `test:pipeline-server`, line 31)
- Modify: `.github/workflows/pr-develop.yaml` (append the `review-skills` job after the `difit-wrapper` job)

- [ ] **Step 1: Confirm the runner and script are missing**

Run: `bash agent-skills/tests/review-skills/run-tests.sh; pnpm run test:review-skills`

Expected: both fail (`No such file or directory`, then `Missing script: "test:review-skills"` or the equivalent pnpm error).

- [ ] **Step 2: Write the runner**

Create `agent-skills/tests/review-skills/run-tests.sh` and make it executable (`chmod +x`):

```bash
#!/usr/bin/env bash
#
# run-tests.sh
#
# Runs every check for the public review skills, in order:
#   1. the canonical review store helper suite;
#   2. each review skill's own script tests, skipping a skill without
#      scripts/tests;
#   3. the cross-folder drift, coupling, self-containment, and wiring tests.
#
# Usage:
#   bash agent-skills/tests/review-skills/run-tests.sh [-h | --help]
#
# Exit codes: 0 when every suite passes, 1 when python3 is missing or older
# than 3.10, 2 on a usage error, or the failing suite's own nonzero status.
set -euo pipefail

usage() {
  cat <<'EOF'
run-tests.sh: Run the review skills' helper, script, drift, coupling, and wiring tests.

Usage:
  bash agent-skills/tests/review-skills/run-tests.sh [-h | --help]

Options:
  -h, --help  Show this help on stdout and exit 0.

Examples:
  bash agent-skills/tests/review-skills/run-tests.sh
  pnpm test:review-skills
EOF
}

for arg in "$@"; do
  case "$arg" in
    -h | --help)
      usage
      exit 0
      ;;
  esac
done
if [ "$#" -gt 0 ]; then
  echo "❌ run-tests.sh: Unexpected argument '$1'." >&2
  echo "  ⚠️ Run it with no arguments, or pass --help for usage." >&2
  usage >&2
  exit 2
fi

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/../../.." && pwd)"
SKILLS_DIR="$REPO_ROOT/agent-skills/public-skills/skills"
export PYTHONDONTWRITEBYTECODE=1

if ! python3 -c 'import sys; sys.exit(0 if sys.version_info >= (3, 10) else 1)' 2>/dev/null; then
  echo "❌ run-tests.sh: python3 3.10 or later is required." >&2
  echo "  ⚠️ Install Python 3.10 or later, confirm python3 --version, and retry." >&2
  exit 1
fi

echo "⏳ Canonical review store helper suite" >&2
(cd "$REPO_ROOT/agent-skills/public-skills/review-protocol/tools" && python3 -m unittest discover -s tests -t .)

for skill in review-prep review-critique review-respond; do
  scripts_dir="$SKILLS_DIR/$skill/scripts"
  if [ ! -d "$scripts_dir/tests" ]; then
    echo "⏭️  $skill has no scripts/tests; skipping its script suite" >&2
    continue
  fi
  echo "⏳ $skill script suite" >&2
  (cd "$scripts_dir" && python3 -m unittest discover -s tests -t .)
done

echo "⏳ Cross-folder review skills suite" >&2
(cd "$REPO_ROOT" && python3 -m unittest discover -s agent-skills/tests/review-skills -p 'test_*.py')
echo "✅ All review skills suites passed." >&2
```

- [ ] **Step 3: Add the package script**

In `package.json`, replace:

```json
    "test:pipeline-server": "pnpm --filter @avandar/pipeline-server test",
```

with:

```json
    "test:pipeline-server": "pnpm --filter @avandar/pipeline-server test",
    "test:review-skills": "bash agent-skills/tests/review-skills/run-tests.sh",
```

Do not add it to `scripts/test-runners/run-workspace-tests.sh`: the dedicated CI job owns the Python floor.

- [ ] **Step 4: Add the CI job**

Append to the end of `.github/workflows/pr-develop.yaml`, after the `difit-wrapper` job's last step (keep one blank line between jobs):

```yaml

  # Review skills: canonical protocol helper tests, per-skill script tests,
  # vendored-helper drift, shared-prose drift, zero coupling, and link closure.
  # Not gated on check-skip: markdown-only skill edits must still run the
  # coupling and link checks.
  review-skills:
    runs-on: ubuntu-latest
    timeout-minutes: 10
    steps:
      - uses: actions/checkout@v5
      - uses: actions/setup-python@v5
        with:
          python-version: "3.10"
      - run: bash agent-skills/tests/review-skills/run-tests.sh
```

- [ ] **Step 5: Verify the runner, the script, the workflow, and the skip rules**

Run:

```bash
bash agent-skills/tests/review-skills/run-tests.sh --help && \
bash agent-skills/tests/review-skills/run-tests.sh && \
pnpm test:review-skills && \
ruby -ryaml -e 'job = YAML.load_file(".github/workflows/pr-develop.yaml")["jobs"]["review-skills"]; abort("missing review-skills job") unless job; abort("review-skills must not depend on check-skip") if job.key?("needs") || job.key?("if"); puts "YAML OK"' && \
pnpm vitest run scripts/ci/should-skip-ci/__tests__/ShouldSkipCi.test.ts
```

Expected: help prints `Usage:`; both runs end with `✅ All review skills suites passed.` (the skill script suites are skipped for now); the Ruby check prints `YAML OK`; every `ShouldSkipCi` test PASSES. If `ruby` is unavailable, run `uv run --no-project --with pyyaml python -c 'import yaml; job = yaml.safe_load(open(".github/workflows/pr-develop.yaml"))["jobs"]["review-skills"]; assert "needs" not in job and "if" not in job; print("YAML OK")'` instead.

- [ ] **Step 6: Commit**

```bash
git add agent-skills/tests/review-skills/run-tests.sh package.json .github/workflows/pr-develop.yaml
git commit -m "chore(review-skills): run the review skills suites locally and in CI" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 7: Symlink wiring and README entries

help-me-pick: implement L2 (hours=0.5 cause=known material=familiar stakes=published verified=yes)

**Files:**
- Create: `agent-skills/tests/review-skills/test_wiring.py`
- Create (by script): 12 symlinks, `{.agents,.claude,.cursor,.opencode}/skills/{review-prep,review-critique,review-respond}`
- Modify: `agent-skills/public-skills/README.md` (three sections under "Available Skills", after `avandar-code-review`)
- Modify: `agent-skills/README.md` (one Layout bullet)

- [ ] **Step 1: Write the failing wiring test**

Create `agent-skills/tests/review-skills/test_wiring.py`:

```python
"""The review skills are symlinked for every agent, documented, and in sync."""

from __future__ import annotations

import os
import subprocess
import sys
import unittest

import coupling_rules
import sync_review_skills

AGENT_SKILL_DIRS = (".agents/skills", ".claude/skills", ".cursor/skills", ".opencode/skills")
PUBLIC_README = coupling_rules.REPO_ROOT / "agent-skills" / "public-skills" / "README.md"
INSTALL_URL = "https://github.com/AvandarLabs/avandar/tree/develop/agent-skills/public-skills/skills/{name}"


class WiringTests(unittest.TestCase):
    """Symlinks, the public README, and the sync check."""

    def test_each_agent_directory_links_every_review_skill(self) -> None:
        for agent_dir in AGENT_SKILL_DIRS:
            for name in coupling_rules.SKILL_NAMES:
                with self.subTest(agent_dir=agent_dir, skill=name):
                    link = coupling_rules.REPO_ROOT / agent_dir / name
                    self.assertTrue(link.is_symlink(), f"missing symlink {link}")
                    self.assertEqual(os.readlink(link), f"../../agent-skills/public-skills/skills/{name}")
                    self.assertTrue((link / "SKILL.md").is_file())

    def test_the_public_readme_names_each_skill_and_its_install_url(self) -> None:
        text = PUBLIC_README.read_text(encoding="utf-8")
        for name in coupling_rules.SKILL_NAMES:
            with self.subTest(skill=name):
                self.assertIn(f"### {name}", text)
                self.assertIn(INSTALL_URL.format(name=name), text)

    def test_the_sync_check_passes(self) -> None:
        script = coupling_rules.REPO_ROOT / "agent-skills" / "tests" / "review-skills" / "sync_review_skills.py"
        completed = subprocess.run([sys.executable, str(script), "--check"], capture_output=True, text=True, check=False)
        self.assertEqual(completed.returncode, 0, completed.stderr + f"\nRun: {sync_review_skills.SYNC_COMMAND}")


if __name__ == "__main__":
    unittest.main()
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `PYTHONDONTWRITEBYTECODE=1 python3 -m unittest discover -s agent-skills/tests/review-skills -p 'test_wiring.py' -v`

Expected: FAIL in the symlink and README tests (`missing symlink .../.agents/skills/review-prep`, `'### review-prep' not found`); the sync test PASSES.

- [ ] **Step 3: Create the symlinks with the repository script**

Run:

```bash
./agent-skills/symlink-skills-dirs.sh && git status --short .agents .claude .cursor .opencode
```

Expected: the script ends with `Linked <n> symlink(s); skipped 0.`; `git status` lists exactly 12 untracked entries, one per skill per agent directory, and no modified entries (the script recreates existing links byte-identically). Confirm the targets:

```bash
for dir in .agents .claude .cursor .opencode; do for name in review-prep review-critique review-respond; do printf '%s -> %s\n' "$dir/skills/$name" "$(readlink "$dir/skills/$name")"; done; done
```

Expected: every line ends with `-> ../../agent-skills/public-skills/skills/<name>`.

- [ ] **Step 4: Document the skills in the public README**

In `agent-skills/public-skills/README.md`, insert after the `avandar-code-review` section's paragraph (before `## Adding Skills`):

````markdown
### review-prep

Prepares a branch or working-tree diff for code review as its author: a diff
guide, a short summary, a manual test plan, explainer threads on the diff's
core units, and an as-built walkthrough with a compact PDF. It also manages
which files are viewed, reprints the review summary, and prunes review state
left by deleted branches. Every file lives under
`$XDG_STATE_HOME/ava-review/`, never in the repository.

```bash
npx skills add https://github.com/AvandarLabs/avandar/tree/develop/agent-skills/public-skills/skills/review-prep
```

**Prerequisites:** Python 3.10 or later and Git. Walkthrough PDFs also need
`markdown-to-pdf` on `PATH`. POSIX only (macOS and Linux).

### review-critique

Critiques a pull request or a local diff as the reviewer, against the
project's own rules, and records each finding, with a severity, as a local
review thread. It never edits the code and never posts to the forge.

```bash
npx skills add https://github.com/AvandarLabs/avandar/tree/develop/agent-skills/public-skills/skills/review-critique
```

**Prerequisites:** Python 3.10 or later and Git, plus Git access to `origin`
for a pull request. `gh` is optional: without it, pull request metadata comes
from the GitHub REST API, and a private repository then needs `GITHUB_TOKEN`
or `GH_TOKEN`. POSIX only.

**Personal style override:** put your own reviewer voice rules in
`${XDG_CONFIG_HOME:-$HOME/.config}/ava-review/review-comment-style.md`. It wins
on any conflict with the bundled voice.

### review-respond

Answers open human comments on local review threads as the engineer: it
answers questions, applies requested fixes under the comparison's commit
policy, replies on every thread it handles, and refreshes viewed files.

```bash
npx skills add https://github.com/AvandarLabs/avandar/tree/develop/agent-skills/public-skills/skills/review-respond
```

**Prerequisites:** Python 3.10 or later and Git. POSIX only.

**Personal style override:** put your own reply voice rules in
`${XDG_CONFIG_HOME:-$HOME/.config}/ava-review/reply-style.md`. It wins on any
conflict with the bundled voice.

The three review skills install and run independently; each carries its own
copy of the review store helper. Personal overrides at the legacy
`~/.diff-review/` location are not read: copy them once to
`${XDG_CONFIG_HOME:-$HOME/.config}/ava-review/`.
````

- [ ] **Step 5: Document the internal test folder**

In `agent-skills/README.md`, under `## Layout`, add this bullet after the `private-skills/` bullet. The neighboring bullets use em dashes, which this branch never adds, so the new bullet uses a colon:

```markdown
- [`tests/review-skills/`](./tests/review-skills): **internal** cross-skill
  tests for the public review skills (vendored helper drift, shared prose
  drift, zero coupling, self-containment, and wiring) plus the sync tool. It
  holds no `SKILL.md` and is never installed.
```

- [ ] **Step 6: Run the cross-folder suite to verify it passes**

Run: `PYTHONDONTWRITEBYTECODE=1 python3 -m unittest discover -s agent-skills/tests/review-skills -p 'test_*.py' -v`

Expected: all tests PASS, including the three wiring tests.

- [ ] **Step 7: Commit**

```bash
git add .agents/skills/review-prep .agents/skills/review-critique .agents/skills/review-respond \
  .claude/skills/review-prep .claude/skills/review-critique .claude/skills/review-respond \
  .cursor/skills/review-prep .cursor/skills/review-critique .cursor/skills/review-respond \
  .opencode/skills/review-prep .opencode/skills/review-critique .opencode/skills/review-respond \
  agent-skills/tests/review-skills/test_wiring.py agent-skills/public-skills/README.md agent-skills/README.md
git ls-files -s .agents/skills .claude/skills .cursor/skills .opencode/skills | grep -E 'review-(prep|critique|respond)$'
git commit -m "feat(review-skills): link the review skills for every agent and document them" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

Expected before the commit: the `git ls-files` line lists 12 entries, each with mode `120000`.

---

### Task 8: `render-guide.py`, the deterministic guide renderer

help-me-pick: implement L2 (hours=0.5 cause=known material=familiar stakes=published verified=yes)

**Files:**
- Create: `agent-skills/public-skills/skills/review-prep/scripts/tests/__init__.py` (empty)
- Create: `agent-skills/public-skills/skills/review-prep/scripts/tests/test_render_guide.py`
- Create: `agent-skills/public-skills/skills/review-prep/scripts/render-guide.py` (executable)

- [ ] **Step 1: Write the failing tests**

Create the empty `agent-skills/public-skills/skills/review-prep/scripts/tests/__init__.py`, then `agent-skills/public-skills/skills/review-prep/scripts/tests/test_render_guide.py`:

```python
"""Tests for render-guide.py."""

from __future__ import annotations

import copy
import importlib.util
import io
import json
import sys
import tempfile
import unittest
from pathlib import Path

SCRIPTS_DIR = Path(__file__).resolve().parents[1]


def _load(module_name: str, file_name: str):
    spec = importlib.util.spec_from_file_location(module_name, SCRIPTS_DIR / file_name)
    module = importlib.util.module_from_spec(spec)
    sys.modules[module_name] = module
    spec.loader.exec_module(module)
    return module


render_guide = _load("render_guide", "render-guide.py")

GUIDE = {
    "version": 1,
    "comparison": "develop",
    "generatedAt": "2026-12-06T12:00:00Z",
    "groups": [
        {
            "n": 2,
            "kind": "feature",
            "ticket": "AVA-412",
            "name": "review store core",
            "orient": "Adds the canonical schemas.",
            "files": [
                {"path": "src/a.ts", "tag": "schema validator"},
                {"path": "src/b.ts", "tag": "path helpers"},
            ],
        },
        {
            "n": 1,
            "kind": "generated",
            "ticket": None,
            "name": "Generated: review not required",
            "orient": "",
            "files": [{"path": "pnpm-lock.yaml", "tag": "lockfile"}],
        },
    ],
}

EXPECTED = """\
# Diff guide: feat/share vs develop

_3 files · 2 groups · generated 2026-12-06T12:00:00Z_

## Group 2. review store core

_feature_ · AVA-412

Adds the canonical schemas.

| File | Note |
| --- | --- |
| `src/a.ts` | schema validator |
| `src/b.ts` | path helpers |

## Group 1. Generated: review not required

_generated_

| File | Note |
| --- | --- |
| `pnpm-lock.yaml` | lockfile |
"""


class RenderGuideMarkdownTests(unittest.TestCase):
    """render_guide_markdown is a pure, deterministic function of guide.json and the branch."""

    def test_golden_output_for_a_multi_group_guide(self) -> None:
        self.assertEqual(render_guide.render_guide_markdown(GUIDE, "feat/share"), EXPECTED)

    def test_group_order_follows_the_array_not_n(self) -> None:
        output = render_guide.render_guide_markdown(GUIDE, "feat/share")
        self.assertLess(output.index("## Group 2."), output.index("## Group 1."))

    def test_a_ticket_follows_the_kind_and_a_null_ticket_is_omitted(self) -> None:
        output = render_guide.render_guide_markdown(GUIDE, "feat/share")
        self.assertIn("\n_feature_ · AVA-412\n", output)
        self.assertIn("\n_generated_\n", output)
        self.assertNotIn("_generated_ ·", output)

    def test_an_empty_orient_omits_the_paragraph(self) -> None:
        output = render_guide.render_guide_markdown(GUIDE, "feat/share")
        self.assertIn("_generated_\n\n| File | Note |", output)

    def test_pipes_are_escaped_in_file_names_and_tags(self) -> None:
        guide = copy.deepcopy(GUIDE)
        guide["groups"][0]["files"] = [{"path": "src/a|b.ts", "tag": "reads | writes"}]
        output = render_guide.render_guide_markdown(guide, "feat/share")
        self.assertIn("| `src/a\\|b.ts` | reads \\| writes |", output)

    def test_output_ends_with_exactly_one_newline(self) -> None:
        empty = {**GUIDE, "groups": []}
        for guide in (GUIDE, empty):
            output = render_guide.render_guide_markdown(guide, "main")
            self.assertTrue(output.endswith("\n"))
            self.assertFalse(output.endswith("\n\n"))


class RenderGuideCliTests(unittest.TestCase):
    """The CLI prints the markdown, help, and usage errors on the right streams."""

    def _main(self, *args: str) -> tuple[int, str, str]:
        stdout, stderr = io.StringIO(), io.StringIO()
        code = render_guide.main(["render-guide.py", *args], stdout=stdout, stderr=stderr)
        return code, stdout.getvalue(), stderr.getvalue()

    def test_prints_the_rendered_guide(self) -> None:
        with tempfile.TemporaryDirectory() as temp_dir:
            guide_path = Path(temp_dir) / "guide.json"
            guide_path.write_text(json.dumps(GUIDE), encoding="utf-8")
            self.assertEqual(self._main(str(guide_path), "--branch", "feat/share"), (0, EXPECTED, ""))

    def test_help_prints_to_stdout_and_exits_zero(self) -> None:
        code, stdout, stderr = self._main("--help")
        self.assertEqual(code, 0)
        self.assertIn("usage:", stdout.lower())
        self.assertIn("--branch", stdout)
        self.assertEqual(stderr, "")

    def test_a_missing_branch_is_a_usage_error(self) -> None:
        code, stdout, stderr = self._main("guide.json")
        self.assertEqual((code, stdout), (2, ""))
        self.assertIn("❌ render-guide.py:", stderr)
        self.assertIn("⚠️", stderr)

    def test_an_unreadable_guide_is_a_runtime_error(self) -> None:
        code, _, stderr = self._main("/nonexistent/guide.json", "--branch", "main")
        self.assertEqual(code, 1)
        self.assertIn("❌ render-guide.py:", stderr)


if __name__ == "__main__":
    unittest.main()
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `cd agent-skills/public-skills/skills/review-prep/scripts && PYTHONDONTWRITEBYTECODE=1 python3 -m unittest discover -s tests -t . -p 'test_render_guide.py' -v; cd -`

Expected: FAIL (error) with `FileNotFoundError` for `render-guide.py`.

- [ ] **Step 3: Write `render-guide.py`**

Create `agent-skills/public-skills/skills/review-prep/scripts/render-guide.py` and `chmod +x` it:

```python
#!/usr/bin/env python3
"""Render a review's guide.md from its guide.json.

guide.md is a deterministic rendering of guide.json and the branch name, and
is never written by hand. It carries no thread counts and no viewed-state
columns: viewers compute those live, and any copy here would go stale as soon
as a reviewer or another tool writes threads or viewed state.

Usage:
  python3 render-guide.py <guide.json> --branch <name>

Prints the markdown on stdout. Exit 0 on success, 1 when the guide cannot be
read or rendered, 2 on a usage error.
"""

from __future__ import annotations

import argparse
import json
import os
import sys
from collections.abc import Mapping, Sequence
from pathlib import Path
from typing import Any, NoReturn, TextIO

PROGRAM_NAME = "render-guide.py"
EXAMPLES = """examples:
  python3 render-guide.py "$REVIEW_DIR/guide.json" --branch feat/share
  python3 render-guide.py guide.json --branch main > guide.md
"""


class UsageError(Exception):
    """A command line the parser rejects."""


class _Parser(argparse.ArgumentParser):
    def error(self, message: str) -> NoReturn:
        raise UsageError(message)


def _paint(stream: TextIO, code: str, text: str) -> str:
    """Color text for a terminal stream unless NO_COLOR or TERM=dumb is set."""
    is_tty = bool(getattr(stream, "isatty", lambda: False)())
    is_plain = bool(os.environ.get("NO_COLOR")) or os.environ.get("TERM") == "dumb"
    return f"\x1b[{code}m{text}\x1b[0m" if is_tty and not is_plain else text


def emit_error(stream: TextIO, message: str, remedy: str) -> None:
    """Write a red error line and a yellow indented recovery line."""
    stream.write(_paint(stream, "1;31", f"❌ {PROGRAM_NAME}: {message}") + "\n")
    stream.write(_paint(stream, "1;33", f"  ⚠️ {remedy}") + "\n")
    stream.flush()


def escape_cell(text: str) -> str:
    """Escape pipes so a value stays inside one markdown table cell."""
    return text.replace("|", "\\|")


def render_group(group: Mapping[str, Any]) -> list[str]:
    """Render one guide group: heading, kind and ticket, orient, and file table."""
    kind_line = f"_{group['kind']}_"
    if group.get("ticket") is not None:
        kind_line += f" · {group['ticket']}"
    lines = [f"## Group {group['n']}. {group['name']}", "", kind_line, ""]
    orient = str(group.get("orient") or "")
    if orient.strip():
        lines += [orient, ""]
    lines += ["| File | Note |", "| --- | --- |"]
    lines += [f"| `{escape_cell(entry['path'])}` | {escape_cell(entry['tag'])} |" for entry in group["files"]]
    return lines


def render_guide_markdown(guide: Mapping[str, Any], branch: str) -> str:
    """Return guide.md for a guide.json document, ending with exactly one newline."""
    groups = guide["groups"]
    file_count = sum(len(group["files"]) for group in groups)
    lines = [
        f"# Diff guide: {branch} vs {guide['comparison']}",
        "",
        f"_{file_count} files · {len(groups)} groups · generated {guide['generatedAt']}_",
    ]
    for group in groups:
        lines += ["", *render_group(group)]
    return "\n".join(lines) + "\n"


def build_parser() -> _Parser:
    """Build the command line parser, the single source of the help text."""
    parser = _Parser(
        prog=PROGRAM_NAME,
        allow_abbrev=False,
        description="Render a review's guide.md from its guide.json and print it on stdout.",
        epilog=EXAMPLES,
        formatter_class=argparse.RawDescriptionHelpFormatter,
    )
    parser.add_argument("guide_path", metavar="<guide.json>", help="path to the review's guide.json")
    parser.add_argument("--branch", required=True, metavar="<name>", help="branch name shown in the guide's title")
    return parser


def main(argv: Sequence[str], *, stdout: TextIO | None = None, stderr: TextIO | None = None) -> int:
    """Print guide.md for a guide.json; return 0, 1, or 2."""
    out = sys.stdout if stdout is None else stdout
    err = sys.stderr if stderr is None else stderr
    parser = build_parser()
    if any(arg in ("-h", "--help") for arg in argv[1:]):
        out.write(parser.format_help())
        return 0
    try:
        args = parser.parse_args(list(argv[1:]))
    except UsageError as exc:
        emit_error(err, str(exc), f"Run: python3 {PROGRAM_NAME} <guide.json> --branch <name>")
        err.write(parser.format_usage())
        return 2
    try:
        guide = json.loads(Path(args.guide_path).read_text(encoding="utf-8"))
        markdown = render_guide_markdown(guide, args.branch)
    except (OSError, ValueError, KeyError, TypeError) as exc:
        emit_error(
            err,
            f"Cannot render {args.guide_path}: {exc}",
            "Check it with review_store.py validate guide <path>, fix it, and retry.",
        )
        return 1
    out.write(markdown)
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv))
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `cd agent-skills/public-skills/skills/review-prep/scripts && PYTHONDONTWRITEBYTECODE=1 python3 -m unittest discover -s tests -t . -v; cd -`

Expected: all `test_render_guide` tests PASS.

- [ ] **Step 5: Run the full review skills suite**

Run: `bash agent-skills/tests/review-skills/run-tests.sh`

Expected: `✅ All review skills suites passed.` (review-prep's script suite now runs, and the standalone-install test runs it from an isolated copy).

- [ ] **Step 6: Commit**

```bash
git add agent-skills/public-skills/skills/review-prep/scripts/render-guide.py agent-skills/public-skills/skills/review-prep/scripts/tests
git commit -m "feat(review-prep): render guide.md deterministically from guide.json" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 9: `save-artifact.py`, the validated atomic writer

help-me-pick: implement L2 (hours=1.5 cause=known material=familiar stakes=published verified=yes)

**Files:**
- Create: `agent-skills/public-skills/skills/review-prep/scripts/tests/test_save_artifact.py`
- Create: `agent-skills/public-skills/skills/review-prep/scripts/save-artifact.py` (executable)

- [ ] **Step 1: Write the failing tests**

Create `agent-skills/public-skills/skills/review-prep/scripts/tests/test_save_artifact.py`:

```python
"""Tests for save-artifact.py, run in temporary Git repositories and XDG state."""

from __future__ import annotations

import importlib.util
import io
import json
import os
import re
import stat
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

SCRIPTS_DIR = Path(__file__).resolve().parents[1]
GIT_IDENTITY = ("-c", "user.name=Review Prep Test", "-c", "user.email=review-prep-test@example.com")
CLEAN_ENV = {key: value for key, value in os.environ.items() if not key.startswith("GIT_")}


def _load(module_name: str, file_name: str):
    spec = importlib.util.spec_from_file_location(module_name, SCRIPTS_DIR / file_name)
    module = importlib.util.module_from_spec(spec)
    sys.modules[module_name] = module
    spec.loader.exec_module(module)
    return module


save_artifact = _load("save_artifact", "save-artifact.py")
render_guide = _load("render_guide", "render-guide.py")


def git(repo: Path, *args: str) -> str:
    completed = subprocess.run(["git", *GIT_IDENTITY, *args], cwd=repo, env=CLEAN_ENV, check=True, capture_output=True, text=True)
    return completed.stdout


def make_repo(root: Path) -> Path:
    """Create a repository whose feat/share branch adds two files on top of develop."""
    repo = root / "repo"
    repo.mkdir()
    git(repo, "init", "-b", "develop")
    (repo / "base.txt").write_text("base\n", encoding="utf-8")
    git(repo, "add", ".")
    git(repo, "commit", "-m", "base")
    git(repo, "checkout", "-b", "feat/share")
    (repo / "src").mkdir()
    (repo / "src" / "a.ts").write_text("export const a = 1;\n", encoding="utf-8")
    (repo / "pnpm-lock.yaml").write_text("lockfileVersion: 9\n", encoding="utf-8")
    git(repo, "add", ".")
    git(repo, "commit", "-m", "change")
    return repo


def guide_doc(comparison: str = "develop", files=(("src/a.ts", "adds a"),), generated=(("pnpm-lock.yaml", "lockfile"),)) -> dict:
    return {
        "version": 1,
        "comparison": comparison,
        "generatedAt": "2000-01-01T00:00:00Z",
        "groups": [
            {"n": 1, "kind": "feature", "ticket": None, "name": "core", "orient": "", "files": [{"path": p, "tag": t} for p, t in files]},
            {"n": 2, "kind": "generated", "ticket": None, "name": "Generated: review not required", "orient": "", "files": [{"path": p, "tag": t} for p, t in generated]},
        ],
    }


class SaveArtifactTests(unittest.TestCase):
    def setUp(self) -> None:
        self._temp_dir = tempfile.TemporaryDirectory()
        self.root = Path(self._temp_dir.name)
        self.repo = make_repo(self.root)
        self.state = self.root / "state"
        self.env = {**CLEAN_ENV, "XDG_STATE_HOME": str(self.state), "PYTHONDONTWRITEBYTECODE": "1"}

    def tearDown(self) -> None:
        self._temp_dir.cleanup()

    def run_save(self, *args: str, stdin_text: str = "") -> tuple[int, str, str]:
        stdout, stderr = io.StringIO(), io.StringIO()
        code = save_artifact.main(
            ["save-artifact.py", "--repo", str(self.repo), *args],
            stdin=io.StringIO(stdin_text),
            stdout=stdout,
            stderr=stderr,
            env=self.env,
        )
        return code, stdout.getvalue(), stderr.getvalue()

    def source(self, name: str, content: str) -> str:
        path = self.root / name
        path.write_text(content, encoding="utf-8")
        return str(path)

    def review_dir(self) -> Path:
        completed = subprocess.run(
            [sys.executable, str(SCRIPTS_DIR / "review_store.py"), "--repo", str(self.repo), "--comparison", "develop", "resolve-dir", "--raw"],
            env=self.env,
            capture_output=True,
            text=True,
            check=True,
        )
        return Path(completed.stdout.strip())

    def state_files(self) -> list[Path]:
        return sorted(path for path in self.state.rglob("*") if path.is_file()) if self.state.exists() else []

    def save_guide(self, guide: dict) -> tuple[int, str, str]:
        return self.run_save("--comparison", "develop", "guide.json", self.source("guide.json", json.dumps(guide)))

    def test_guide_json_and_guide_md_are_written_in_lockstep(self) -> None:
        code, stdout, _ = self.save_guide(guide_doc())
        self.assertEqual(code, 0)
        review_dir = self.review_dir()
        self.assertEqual(json.loads(stdout), {"written": [str(review_dir / "guide.json"), str(review_dir / "guide.md")]})
        saved = json.loads((review_dir / "guide.json").read_text(encoding="utf-8"))
        self.assertEqual((review_dir / "guide.md").read_text(encoding="utf-8"), render_guide.render_guide_markdown(saved, "feat/share"))

    def test_generated_at_is_stamped_in_utc(self) -> None:
        self.assertEqual(self.save_guide(guide_doc())[0], 0)
        saved = json.loads((self.review_dir() / "guide.json").read_text(encoding="utf-8"))
        self.assertNotEqual(saved["generatedAt"], "2000-01-01T00:00:00Z")
        self.assertRegex(saved["generatedAt"], r"^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$")

    def test_directories_are_0700_and_files_are_0600(self) -> None:
        self.assertEqual(self.save_guide(guide_doc())[0], 0)
        review_dir = self.review_dir()
        directory = review_dir
        while directory != self.state:
            self.assertEqual(stat.S_IMODE(directory.stat().st_mode), 0o700, directory)
            directory = directory.parent
        for name in ("guide.json", "guide.md"):
            self.assertEqual(stat.S_IMODE((review_dir / name).stat().st_mode), 0o600, name)

    def test_a_comparison_mismatch_writes_nothing(self) -> None:
        code, _, stderr = self.save_guide(guide_doc(comparison="main"))
        self.assertEqual(code, 1)
        self.assertIn("does not match", stderr)
        self.assertEqual(self.state_files(), [])

    def test_a_schema_failure_writes_nothing(self) -> None:
        guide = guide_doc()
        del guide["groups"][0]["kind"]
        code, _, stderr = self.save_guide(guide)
        self.assertEqual(code, 1)
        self.assertIn("schema", stderr)
        self.assertEqual(self.state_files(), [])

    def test_a_coverage_failure_reports_missing_and_extra_and_writes_nothing(self) -> None:
        guide = guide_doc(files=(("src/a.ts", "adds a"), ("src/ghost.ts", "not in diff")), generated=())
        code, _, stderr = self.save_guide(guide)
        self.assertEqual(code, 1)
        self.assertIn("pnpm-lock.yaml", stderr)
        self.assertIn("src/ghost.ts", stderr)
        self.assertEqual(self.state_files(), [])

    def test_no_temporary_file_survives_a_failed_write(self) -> None:
        self.assertEqual(self.save_guide(guide_doc())[0], 0)
        with mock.patch.object(save_artifact.os, "replace", side_effect=OSError("disk full")):
            code, _, _ = self.run_save("--comparison", "develop", "summary.md", self.source("s.md", "- Adds a.\n"))
        self.assertEqual(code, 1)
        self.assertEqual([path for path in self.state_files() if path.name.endswith(".tmp")], [])

    def test_a_direct_guide_md_save_is_refused(self) -> None:
        code, _, stderr = self.run_save("--comparison", "develop", "guide.md", self.source("g.md", "# x\n"))
        self.assertEqual(code, 2)
        self.assertIn("guide.md", stderr)
        self.assertEqual(self.state_files(), [])

    def test_summary_allows_one_to_three_bullets_and_nothing_else(self) -> None:
        cases = {
            "- One.\n- Two.\n- Three.\n": 0,
            "- One.\n- Two.\n- Three.\n- Four.\n": 1,
            "- One.\nA trailing note.\n": 1,
            "\n": 1,
        }
        for content, expected in cases.items():
            with self.subTest(content=content):
                self.assertEqual(self.run_save("--comparison", "develop", "summary.md", self.source("s.md", content))[0], expected)

    def test_test_plan_needs_a_numbered_step(self) -> None:
        self.assertEqual(self.run_save("--comparison", "develop", "test-plan.md", self.source("t.md", "Steps:\n- click\n"))[0], 1)
        self.assertEqual(self.run_save("--comparison", "develop", "test-plan.md", self.source("t.md", "1. Run the app.\n"))[0], 0)

    def test_walkthrough_must_open_with_an_h1(self) -> None:
        self.assertEqual(self.run_save("--comparison", "develop", "walkthrough.md", self.source("w.md", "Intro\n# Title\n"))[0], 1)
        self.assertEqual(self.run_save("--comparison", "develop", "walkthrough.md", self.source("w.md", "\n# Title\n\nBody\n"))[0], 0)

    def test_stdin_is_read_for_a_dash_source(self) -> None:
        code, _, _ = self.run_save("--comparison", "develop", "summary.md", "-", stdin_text="- Adds a guide.\n")
        self.assertEqual(code, 0)
        self.assertEqual((self.review_dir() / "summary.md").read_text(encoding="utf-8"), "- Adds a guide.\n")

    def test_assets_dir_is_created_private_and_printed(self) -> None:
        code, stdout, _ = self.run_save("--comparison", "develop", "--assets-dir")
        assets = self.review_dir() / "walkthrough-assets"
        self.assertEqual((code, stdout), (0, f"{assets}\n"))
        self.assertEqual(stat.S_IMODE(assets.stat().st_mode), 0o700)

    def test_usage_errors_exit_2(self) -> None:
        for args in (
            ("--comparison", "develop", "notes.md", "x"),
            ("--comparison", "develop", "summary.md"),
            ("--comparison", "develop", "--assets-dir", "summary.md"),
            ("summary.md", "x"),
        ):
            with self.subTest(args=args):
                code, _, stderr = self.run_save(*args)
                self.assertEqual(code, 2)
                self.assertIn("❌ save-artifact.py:", stderr)

    def test_help_exits_zero_without_side_effects(self) -> None:
        code, stdout, _ = self.run_save("--help")
        self.assertEqual(code, 0)
        self.assertIn("usage:", stdout.lower())
        self.assertFalse(self.state.exists())


if __name__ == "__main__":
    unittest.main()
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `cd agent-skills/public-skills/skills/review-prep/scripts && PYTHONDONTWRITEBYTECODE=1 python3 -m unittest discover -s tests -t . -p 'test_save_artifact.py' -v; cd -`

Expected: FAIL (error) with `FileNotFoundError` for `save-artifact.py`.

- [ ] **Step 3: Write `save-artifact.py`**

Create `agent-skills/public-skills/skills/review-prep/scripts/save-artifact.py` and `chmod +x` it:

```python
#!/usr/bin/env python3
"""Save one review file into the review directory, validated and atomic.

The review directory comes from review_store.py resolve-dir, never from the
caller, so no artifact can land anywhere else. A guide.json is checked against
the resolved comparison, stamped with generatedAt, validated by the review
store helper, and checked for exact diff coverage before anything is written;
guide.md is then rendered from it by render-guide.py. Markdown files are
checked against their structural rules. Every file is written through a
temporary sibling, fsynced, and renamed into place with mode 0600, and every
directory this script creates gets mode 0700.

Usage:
  python3 save-artifact.py [--repo <path>] --comparison <c> <artifact> <source-path | ->
  python3 save-artifact.py [--repo <path>] --comparison <c> --assets-dir

Prints {"written": [<absolute paths>]} on stdout, or the assets directory.
Exit 0 on success, 1 on a validation or runtime error, 2 on a usage error.
"""

from __future__ import annotations

import argparse
import importlib.util
import json
import os
import re
import secrets
import subprocess
import sys
import tempfile
from collections.abc import Mapping, Sequence
from datetime import datetime, timezone
from pathlib import Path, PurePosixPath
from types import ModuleType
from typing import Any, NoReturn, TextIO

PROGRAM_NAME = "save-artifact.py"
HELPER_PATH = Path(__file__).with_name("review_store.py")
RENDER_GUIDE_PATH = Path(__file__).with_name("render-guide.py")
ARTIFACTS = ("guide.json", "summary.md", "test-plan.md", "walkthrough.md")
NUMBERED_STEP_RE = re.compile(r"^\d+\. ", re.MULTILINE)
EXAMPLES = """artifacts:
  guide.json, summary.md, test-plan.md, or walkthrough.md. guide.md is refused:
  it is only ever rendered from guide.json.

examples:
  python3 save-artifact.py --comparison develop guide.json /tmp/guide.json
  python3 save-artifact.py --comparison . summary.md - < /tmp/summary.md
  python3 save-artifact.py --comparison develop --assets-dir
"""


class UsageError(Exception):
    """A command line the parser rejects."""


class ArtifactError(Exception):
    """A validation or runtime failure that writes nothing and exits 1."""

    def __init__(self, message: str, remedy: str, details: str = "") -> None:
        super().__init__(message)
        self.remedy = remedy
        self.details = details


class _Parser(argparse.ArgumentParser):
    def error(self, message: str) -> NoReturn:
        raise UsageError(message)


def _paint(stream: TextIO, code: str, text: str) -> str:
    """Color text for a terminal stream unless NO_COLOR or TERM=dumb is set."""
    is_tty = bool(getattr(stream, "isatty", lambda: False)())
    is_plain = bool(os.environ.get("NO_COLOR")) or os.environ.get("TERM") == "dumb"
    return f"\x1b[{code}m{text}\x1b[0m" if is_tty and not is_plain else text


def emit_error(stream: TextIO, message: str, remedy: str) -> None:
    """Write a red error line and a yellow indented recovery line."""
    stream.write(_paint(stream, "1;31", f"❌ {PROGRAM_NAME}: {message}") + "\n")
    stream.write(_paint(stream, "1;33", f"  ⚠️ {remedy}") + "\n")
    stream.flush()


def repo_args(repo: str | None) -> list[str]:
    return ["--repo", repo] if repo else []


def run_helper(args: Sequence[str], env: Mapping[str, str]) -> subprocess.CompletedProcess[str]:
    """Run the vendored review store helper as a subprocess."""
    return subprocess.run(
        [sys.executable, str(HELPER_PATH), *args],
        capture_output=True,
        text=True,
        env=dict(env),
        check=False,
    )


def resolve_review(repo: str | None, comparison: str, env: Mapping[str, str]) -> dict[str, str]:
    """Return resolve-dir's JSON for the repository and comparison."""
    completed = run_helper([*repo_args(repo), "--comparison", comparison, "resolve-dir"], env)
    if completed.returncode != 0:
        raise ArtifactError(
            "review_store.py resolve-dir failed.",
            "Run inside a Git repository or pass --repo <path>.",
            completed.stderr.strip(),
        )
    return json.loads(completed.stdout)


def state_root_for(paths: Mapping[str, str]) -> Path:
    """Return the XDG state root above <root>/<repoKey>/<branchKey>/<scopeKey>."""
    root = Path(paths["reviewDir"])
    for _ in range(len(PurePosixPath(paths["repoKey"]).parts) + 2):
        root = root.parent
    return root


def ensure_private_dirs(target: Path, state_root: Path) -> None:
    """Create every missing directory from state_root down to target with mode 0700."""
    state_root.parent.mkdir(parents=True, exist_ok=True)
    chain = [target, *target.parents]
    missing = [directory for directory in chain[: chain.index(state_root) + 1] if not directory.exists()]
    for directory in reversed(missing):
        try:
            directory.mkdir(mode=0o700)
        except FileExistsError:
            continue
        os.chmod(directory, 0o700)


def fsync_directory(directory: Path) -> None:
    """fsync a directory so a rename into it is durable, best effort."""
    try:
        descriptor = os.open(directory, os.O_RDONLY)
    except OSError:
        return
    try:
        os.fsync(descriptor)
    except OSError:
        pass
    finally:
        os.close(descriptor)


def atomic_write(target: Path, payload: bytes) -> None:
    """Write payload through a fsynced 0600 sibling and os.replace; leave no temp file."""
    temp_path = target.with_name(f".{target.name}.{os.getpid()}.{secrets.token_hex(6)}.tmp")
    descriptor = os.open(temp_path, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600)
    try:
        with os.fdopen(descriptor, "wb") as handle:
            handle.write(payload)
            handle.flush()
            os.fsync(handle.fileno())
        os.chmod(temp_path, 0o600)
        os.replace(temp_path, target)
    except BaseException:
        temp_path.unlink(missing_ok=True)
        raise
    fsync_directory(target.parent)


def utc_now() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def check_helper_report(completed: subprocess.CompletedProcess[str], message: str) -> None:
    if completed.returncode != 0:
        raise ArtifactError(message, "Fix the guide from the report above and save again.", (completed.stdout + completed.stderr).strip())


def prepare_guide(source_text: str, paths: Mapping[str, str], repo: str | None, env: Mapping[str, str]) -> dict[str, Any]:
    """Parse, check, stamp, validate, and coverage-check a guide before any write."""
    try:
        guide = json.loads(source_text)
    except json.JSONDecodeError as exc:
        raise ArtifactError(f"guide.json is not valid JSON: {exc}", "Fix the JSON and save again.") from exc
    if not isinstance(guide, dict):
        raise ArtifactError("guide.json must be a JSON object.", "Write an object with version, comparison, generatedAt, and groups.")
    if guide.get("comparison") != paths["comparison"]:
        raise ArtifactError(
            f"guide.json comparison {guide.get('comparison')!r} does not match the resolved comparison {paths['comparison']!r}.",
            f"Set \"comparison\" to \"{paths['comparison']}\" and save again.",
        )
    guide["generatedAt"] = utc_now()
    with tempfile.TemporaryDirectory(prefix="save-artifact-") as staging_dir:
        staged = Path(staging_dir) / "guide.json"
        staged.write_text(json.dumps(guide, indent=2) + "\n", encoding="utf-8")
        check_helper_report(run_helper(["validate", "guide", str(staged)], env), "guide.json failed schema validation.")
        coverage_args = [*repo_args(repo), "--comparison", paths["comparison"], "guide", "check-coverage", str(staged)]
        check_helper_report(run_helper(coverage_args, env), "guide.json does not partition the diff exactly.")
    return guide


def check_markdown(artifact: str, text: str) -> None:
    """Raise ArtifactError when a markdown artifact breaks its structural rule."""
    lines = text.rstrip("\n").split("\n") if text.strip() else []
    if artifact == "summary.md":
        if not 1 <= len(lines) <= 3 or not all(line.startswith("- ") and line[2:].strip() for line in lines):
            raise ArtifactError(
                "summary.md must be one to three lines, each starting with '- ', and nothing else.",
                "Rewrite it as one to three one-sentence bullets and save again.",
            )
    elif artifact == "test-plan.md":
        if not NUMBERED_STEP_RE.search(text):
            raise ArtifactError(
                "test-plan.md has no numbered step (a line starting like '1. ').",
                "Write the plan as a numbered list of concrete manual steps and save again.",
            )
    elif artifact == "walkthrough.md":
        first_line = next((line for line in lines if line.strip()), "")
        if not first_line.startswith("# "):
            raise ArtifactError("walkthrough.md must open with its '# ' title line.", "Start the walkthrough with its H1 title and save again.")


def load_render_guide() -> ModuleType:
    """Load the sibling render-guide.py by file name."""
    spec = importlib.util.spec_from_file_location("render_guide", RENDER_GUIDE_PATH)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def read_source(source: str, stdin: TextIO) -> str:
    if source == "-":
        return stdin.read()
    try:
        return Path(source).read_text(encoding="utf-8")
    except OSError as exc:
        raise ArtifactError(f"Cannot read {source}: {exc.strerror}", "Pass an existing file, or - to read stdin.") from exc


def build_outputs(artifact: str, text: str, paths: Mapping[str, str], repo: str | None, env: Mapping[str, str]) -> list[tuple[Path, bytes]]:
    """Return every (target, bytes) pair to write, after all validation."""
    review_dir = Path(paths["reviewDir"])
    if artifact == "guide.json":
        guide = prepare_guide(text, paths, repo, env)
        guide_md = load_render_guide().render_guide_markdown(guide, paths["branch"])
        return [
            (review_dir / "guide.json", (json.dumps(guide, indent=2) + "\n").encode("utf-8")),
            (review_dir / "guide.md", guide_md.encode("utf-8")),
        ]
    check_markdown(artifact, text)
    return [(review_dir / artifact, (text.rstrip("\n") + "\n").encode("utf-8"))]


def save(args: argparse.Namespace, stdin: TextIO, env: Mapping[str, str]) -> list[Path]:
    """Resolve, validate, then write; return the written paths or the assets directory."""
    paths = resolve_review(args.repo, args.comparison, env)
    state_root = state_root_for(paths)
    if args.assets_dir:
        assets_dir = Path(paths["reviewDir"]) / "walkthrough-assets"
        ensure_private_dirs(assets_dir, state_root)
        return [assets_dir]
    outputs = build_outputs(args.artifact, read_source(args.source, stdin), paths, args.repo, env)
    ensure_private_dirs(Path(paths["reviewDir"]), state_root)
    for target, payload in outputs:
        atomic_write(target, payload)
    return [target for target, _ in outputs]


def build_parser() -> _Parser:
    """Build the command line parser, the single source of the help text."""
    parser = _Parser(
        prog=PROGRAM_NAME,
        allow_abbrev=False,
        description="Save one review file into the review directory, validated and atomic.",
        epilog=EXAMPLES,
        formatter_class=argparse.RawDescriptionHelpFormatter,
    )
    parser.add_argument("--repo", metavar="<path>", help="repository to resolve (default: current directory)")
    parser.add_argument("--comparison", required=True, metavar="<c>", help="., working, staged, or a base ref")
    parser.add_argument("--assets-dir", action="store_true", help="create <reviewDir>/walkthrough-assets/ and print its path")
    parser.add_argument("artifact", nargs="?", metavar="<artifact>", help="the review file to save")
    parser.add_argument("source", nargs="?", metavar="<source-path | ->", help="file holding the content, or - for stdin")
    return parser


def usage_problem(args: argparse.Namespace) -> str | None:
    """Return a usage error message, or None when the arguments fit one form."""
    if args.assets_dir:
        return "--assets-dir takes no <artifact> or <source-path>." if args.artifact or args.source else None
    if args.artifact == "guide.md":
        return "guide.md is rendered from guide.json and cannot be saved directly; save guide.json instead."
    if args.artifact not in ARTIFACTS:
        return f"<artifact> must be one of {', '.join(ARTIFACTS)}."
    return "Missing <source-path | ->." if args.source is None else None


def main(
    argv: Sequence[str],
    *,
    stdin: TextIO | None = None,
    stdout: TextIO | None = None,
    stderr: TextIO | None = None,
    env: Mapping[str, str] | None = None,
) -> int:
    """Save one review file; return 0, 1, or 2."""
    out = sys.stdout if stdout is None else stdout
    err = sys.stderr if stderr is None else stderr
    parser = build_parser()
    if any(arg in ("-h", "--help") for arg in argv[1:]):
        out.write(parser.format_help())
        return 0
    try:
        args = parser.parse_args(list(argv[1:]))
        problem = usage_problem(args)
        if problem:
            raise UsageError(problem)
    except UsageError as exc:
        emit_error(err, str(exc), f"Run python3 {PROGRAM_NAME} --help for usage.")
        err.write(parser.format_usage())
        return 2
    err.write(f"⏳ Saving {'walkthrough-assets/' if args.assets_dir else args.artifact} for comparison {args.comparison}...\n")
    try:
        written = save(args, sys.stdin if stdin is None else stdin, dict(os.environ if env is None else env))
    except ArtifactError as exc:
        if exc.details:
            err.write(exc.details + "\n")
        emit_error(err, str(exc), exc.remedy)
        return 1
    except OSError as exc:
        emit_error(err, f"Write failed: {exc}", "Check permissions on the review directory and retry.")
        return 1
    out.write(f"{written[0]}\n" if args.assets_dir else json.dumps({"written": [str(path) for path in written]}) + "\n")
    err.write(_paint(err, "1;32", f"✅ Saved {len(written)} path(s).") + "\n")
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv))
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `cd agent-skills/public-skills/skills/review-prep/scripts && PYTHONDONTWRITEBYTECODE=1 python3 -m unittest discover -s tests -t . -v; cd -`

Expected: every `test_save_artifact` and `test_render_guide` test PASSES.

- [ ] **Step 5: Run the full review skills suite**

Run: `bash agent-skills/tests/review-skills/run-tests.sh`

Expected: `✅ All review skills suites passed.`

- [ ] **Step 6: Commit**

```bash
git add agent-skills/public-skills/skills/review-prep/scripts/save-artifact.py agent-skills/public-skills/skills/review-prep/scripts/tests/test_save_artifact.py
git commit -m "feat(review-prep): save review files through a validated atomic writer" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 10: `review-summary.py`, the read-only navigation summary

help-me-pick: implement L2 (hours=1 cause=known material=familiar stakes=published verified=yes)

**Files:**
- Create: `agent-skills/public-skills/skills/review-prep/scripts/tests/test_review_summary.py`
- Create: `agent-skills/public-skills/skills/review-prep/scripts/review-summary.py` (executable)

- [ ] **Step 1: Write the failing tests**

Create `agent-skills/public-skills/skills/review-prep/scripts/tests/test_review_summary.py`:

```python
"""Tests for review-summary.py, run in temporary Git repositories and XDG state."""

from __future__ import annotations

import importlib.util
import io
import json
import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

SCRIPTS_DIR = Path(__file__).resolve().parents[1]
GIT_IDENTITY = ("-c", "user.name=Review Prep Test", "-c", "user.email=review-prep-test@example.com")
CLEAN_ENV = {key: value for key, value in os.environ.items() if not key.startswith("GIT_")}


def _load(module_name: str, file_name: str):
    spec = importlib.util.spec_from_file_location(module_name, SCRIPTS_DIR / file_name)
    module = importlib.util.module_from_spec(spec)
    sys.modules[module_name] = module
    spec.loader.exec_module(module)
    return module


review_summary = _load("review_summary", "review-summary.py")


def git(repo: Path, *args: str) -> None:
    subprocess.run(["git", *GIT_IDENTITY, *args], cwd=repo, env=CLEAN_ENV, check=True, capture_output=True, text=True)


def line_thread(path: str, line: int, role: str = "agent", category: str = "explainer", state: str = "open") -> dict:
    return {
        "anchor": {"kind": "line", "file": path, "side": "RIGHT", "start": line, "end": line},
        "category": category,
        "state": state,
        "author": "claude" if role == "agent" else "jpsyx",
        "authorRole": role,
        "body": "Body.",
    }


class ReviewSummaryTests(unittest.TestCase):
    def setUp(self) -> None:
        self._temp_dir = tempfile.TemporaryDirectory()
        self.root = Path(self._temp_dir.name)
        self.repo = self.root / "repo"
        self.repo.mkdir()
        git(self.repo, "init", "-b", "develop")
        (self.repo / "base.txt").write_text("base\n", encoding="utf-8")
        git(self.repo, "add", ".")
        git(self.repo, "commit", "-m", "base")
        git(self.repo, "checkout", "-b", "feat/share")
        (self.repo / "src").mkdir()
        for name in ("a", "b", "c"):
            (self.repo / "src" / f"{name}.ts").write_text(f"export const {name} = 1;\n", encoding="utf-8")
        (self.repo / "pnpm-lock.yaml").write_text("lockfileVersion: 9\n", encoding="utf-8")
        git(self.repo, "add", ".")
        git(self.repo, "commit", "-m", "change")
        self.env = {**CLEAN_ENV, "XDG_STATE_HOME": str(self.root / "state"), "PYTHONDONTWRITEBYTECODE": "1"}
        self.review_dir = Path(self.helper("resolve-dir", "--raw").strip())

    def tearDown(self) -> None:
        self._temp_dir.cleanup()

    def helper(self, *args: str) -> str:
        completed = subprocess.run(
            [sys.executable, str(SCRIPTS_DIR / "review_store.py"), "--repo", str(self.repo), "--comparison", "develop", *args],
            env=self.env,
            capture_output=True,
            text=True,
            check=True,
        )
        return completed.stdout

    def write_guide(self, groups: list[dict]) -> None:
        self.review_dir.mkdir(parents=True, exist_ok=True)
        guide = {"version": 1, "comparison": "develop", "generatedAt": "2026-12-06T12:00:00Z", "groups": groups}
        (self.review_dir / "guide.json").write_text(json.dumps(guide, indent=2) + "\n", encoding="utf-8")

    def standard_guide(self) -> None:
        self.write_guide(
            [
                {"n": 1, "kind": "feature", "ticket": None, "name": "core", "orient": "Start here.", "files": [
                    {"path": "src/a.ts", "tag": "adds a"},
                    {"path": "src/b.ts", "tag": "adds b"},
                    {"path": "src/c.ts", "tag": "adds c"},
                ]},
                {"n": 2, "kind": "generated", "ticket": None, "name": "Generated: review not required", "orient": "", "files": [
                    {"path": "pnpm-lock.yaml", "tag": "lockfile"},
                ]},
            ]
        )

    def create_threads(self, threads: list[dict]) -> None:
        input_path = self.root / "threads-input.json"
        input_path.write_text(json.dumps(threads), encoding="utf-8")
        self.helper("threads", "create", "--input", str(input_path))

    def run_summary(self) -> tuple[int, str, str]:
        stdout, stderr = io.StringIO(), io.StringIO()
        code = review_summary.main(
            ["review-summary.py", "--repo", str(self.repo), "--comparison", "develop"],
            stdout=stdout,
            stderr=stderr,
            env=self.env,
        )
        return code, stdout.getvalue(), stderr.getvalue()

    def state_snapshot(self) -> dict[str, bytes]:
        state = self.root / "state"
        if not state.exists():
            return {}
        return {str(path): path.read_bytes() for path in sorted(state.rglob("*")) if path.is_file()}

    def test_no_guide_exits_3_with_one_line(self) -> None:
        code, stdout, _ = self.run_summary()
        self.assertEqual(code, 3)
        self.assertEqual(len(stdout.strip().splitlines()), 1)
        self.assertIn("No review is prepared", stdout)
        self.assertEqual(self.state_snapshot(), {})

    def test_counts_threads_by_state_and_awaiting_agent(self) -> None:
        self.standard_guide()
        self.create_threads(
            [
                line_thread("src/a.ts", 1),
                line_thread("src/a.ts", 1, role="human", category="comment"),
                {**line_thread("src/b.ts", 1, category="finding", state="resolved"), "severity": "low", "anchor": {"kind": "file", "file": "src/b.ts", "side": "RIGHT"}},
                {**line_thread("src/a.ts", 1), "anchor": {"kind": "diff", "side": "RIGHT"}},
            ]
        )
        code, stdout, _ = self.run_summary()
        self.assertEqual(code, 0)
        self.assertIn("4 threads (3 open, 1 awaiting agent) · 4 files", stdout)
        self.assertIn("`src/a.ts`  [2 threads] · adds a", stdout)
        self.assertIn("`src/b.ts`  [1 thread] · adds b", stdout)
        self.assertIn("`src/c.ts`  [0 threads] · adds c", stdout)

    def test_viewed_marks_use_in_memory_hashes_and_write_nothing(self) -> None:
        self.standard_guide()
        self.helper("viewed", "set", "src/a.ts", "VIEWED")
        self.helper("viewed", "set", "src/b.ts", "VIEWED")
        self.helper("viewed", "set", "src/c.ts", "DISMISSED")
        (self.repo / "src" / "b.ts").write_text("export const b = 2;\n", encoding="utf-8")
        before = self.state_snapshot()
        code, stdout, _ = self.run_summary()
        self.assertEqual(code, 0)
        self.assertIn("`src/a.ts`  [0 threads] · adds a ✅", stdout)
        self.assertIn("`src/b.ts`  [0 threads] · adds b ⚠️", stdout)
        self.assertIn("`src/c.ts`  [0 threads] · adds c ⚠️", stdout)
        self.assertIn("1/3 reviewable files viewed", stdout)
        self.assertEqual(self.state_snapshot(), before)

    def test_the_generated_group_is_one_line(self) -> None:
        self.standard_guide()
        _, stdout, _ = self.run_summary()
        self.assertIn("**GENERATED:** 1 file, review not required", stdout)
        self.assertNotIn("pnpm-lock.yaml", stdout)
        self.assertIn("**GROUP 1: core**  *(Start here.)*", stdout)

    def test_a_roster_over_30_lines_collapses_to_one_line_per_group(self) -> None:
        files = [{"path": f"src/f{index:02d}.ts", "tag": "fixture"} for index in range(30)]
        self.write_guide([{"n": 1, "kind": "feature", "ticket": None, "name": "core", "orient": "", "files": files}])
        _, stdout, _ = self.run_summary()
        self.assertIn("**GROUP 1: core** · 30 files · 0 threads · 0/30 viewed", stdout)
        self.assertNotIn("├─", stdout)

    def test_a_roster_of_exactly_30_lines_is_listed_per_file(self) -> None:
        files = [{"path": f"src/f{index:02d}.ts", "tag": "fixture"} for index in range(29)]
        self.write_guide([{"n": 1, "kind": "feature", "ticket": None, "name": "core", "orient": "", "files": files}])
        _, stdout, _ = self.run_summary()
        self.assertIn("├─ `src/f00.ts`", stdout)
        self.assertIn("└─ `src/f28.ts`", stdout)

    def test_the_last_line_names_the_review_directory(self) -> None:
        self.standard_guide()
        _, stdout, _ = self.run_summary()
        self.assertEqual(stdout.rstrip("\n").splitlines()[-1], f"→ Review files: {self.review_dir}")
        self.assertTrue(stdout.startswith("┌─ REVIEW · feat/share vs develop "))

    def test_help_exits_zero(self) -> None:
        stdout = io.StringIO()
        self.assertEqual(review_summary.main(["review-summary.py", "--help"], stdout=stdout, stderr=io.StringIO(), env=self.env), 0)
        self.assertIn("usage:", stdout.getvalue().lower())


if __name__ == "__main__":
    unittest.main()
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `cd agent-skills/public-skills/skills/review-prep/scripts && PYTHONDONTWRITEBYTECODE=1 python3 -m unittest discover -s tests -t . -p 'test_review_summary.py' -v; cd -`

Expected: FAIL (error) with `FileNotFoundError` for `review-summary.py`.

- [ ] **Step 3: Write `review-summary.py`**

Create `agent-skills/public-skills/skills/review-prep/scripts/review-summary.py` and `chmod +x` it:

```python
#!/usr/bin/env python3
"""Print a prepared review's navigation summary without writing anything.

Reads guide.json from the review directory, after the review store helper
validates it, and the threads and viewed state through review_store.py. Then
prints a summary block: thread and file counts, viewed progress over the
reviewable files, each group's files with their thread counts and viewed
marks, the generated group as one line, and the review directory. A file
viewed earlier whose content has since changed shows as changed by hashing it
in memory: this script never runs viewed refresh and never writes viewed.json.

Usage:
  python3 review-summary.py [--repo <path>] --comparison <c>

Exit 0 on success, 1 on a helper or runtime error, 2 on a usage error, and 3
when no guide.json exists, which means no review is prepared.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import subprocess
import sys
from collections.abc import Mapping, Sequence
from dataclasses import dataclass
from pathlib import Path
from typing import Any, NoReturn, TextIO

PROGRAM_NAME = "review-summary.py"
HELPER_PATH = Path(__file__).with_name("review_store.py")
ROSTER_LINE_LIMIT = 30
NO_REVIEW_EXIT = 3
FILE_ANCHOR_KINDS = frozenset({"line", "range", "file"})
VIEWED_MARK = "✅"
CHANGED_MARK = "⚠️"
EXAMPLES = """examples:
  python3 review-summary.py --comparison develop
  python3 review-summary.py --repo ../app --comparison .
"""


class UsageError(Exception):
    """A command line the parser rejects."""


class SummaryError(Exception):
    """A helper or runtime failure that exits 1."""

    def __init__(self, message: str, remedy: str, details: str = "") -> None:
        super().__init__(message)
        self.remedy = remedy
        self.details = details


class _Parser(argparse.ArgumentParser):
    def error(self, message: str) -> NoReturn:
        raise UsageError(message)


@dataclass(frozen=True)
class FileRow:
    """One reviewable file's line in the roster."""

    path: str
    tag: str
    threads: int
    mark: str


@dataclass(frozen=True)
class GroupRows:
    """One reviewable guide group with its file rows."""

    n: int
    name: str
    orient: str
    files: tuple[FileRow, ...]


def _paint(stream: TextIO, code: str, text: str) -> str:
    """Color text for a terminal stream unless NO_COLOR or TERM=dumb is set."""
    is_tty = bool(getattr(stream, "isatty", lambda: False)())
    is_plain = bool(os.environ.get("NO_COLOR")) or os.environ.get("TERM") == "dumb"
    return f"\x1b[{code}m{text}\x1b[0m" if is_tty and not is_plain else text


def emit_error(stream: TextIO, message: str, remedy: str) -> None:
    """Write a red error line and a yellow indented recovery line."""
    stream.write(_paint(stream, "1;31", f"❌ {PROGRAM_NAME}: {message}") + "\n")
    stream.write(_paint(stream, "1;33", f"  ⚠️ {remedy}") + "\n")
    stream.flush()


def plural(count: int, noun: str) -> str:
    return f"{count} {noun}" if count == 1 else f"{count} {noun}s"


def run_helper_json(args: Sequence[str], env: Mapping[str, str]) -> Any:
    """Run the vendored review store helper and parse its JSON stdout."""
    completed = subprocess.run([sys.executable, str(HELPER_PATH), *args], capture_output=True, text=True, env=dict(env), check=False)
    if completed.returncode != 0:
        raise SummaryError("review_store.py failed.", "Fix the reported problem and retry.", (completed.stdout + completed.stderr).strip())
    return json.loads(completed.stdout)


def disk_content_hash(repo_root: Path, rel_path: str) -> str:
    """Hash a file the way the review store helper does: sha256 bytes, link text, or deleted."""
    full_path = repo_root / rel_path
    if not full_path.exists():
        return "deleted"
    if full_path.is_symlink():
        return "sha256:" + hashlib.sha256(str(os.readlink(full_path)).encode("utf-8")).hexdigest()
    return "sha256:" + hashlib.sha256(full_path.read_bytes()).hexdigest()


def viewed_mark(entry: Mapping[str, Any] | None, repo_root: Path, rel_path: str) -> str:
    """Return the viewed mark for a file, comparing hashes in memory only."""
    if not entry or entry["state"] == "UNVIEWED":
        return ""
    if entry["state"] == "DISMISSED":
        return CHANGED_MARK
    stored_hash = entry.get("contentHash")
    return VIEWED_MARK if stored_hash is None or stored_hash == disk_content_hash(repo_root, rel_path) else CHANGED_MARK


def thread_counts(threads: Sequence[Mapping[str, Any]]) -> dict[str, int]:
    """Count threads per file over line, range, and file anchors."""
    counts: dict[str, int] = {}
    for thread in threads:
        anchor = thread["anchor"]
        if anchor.get("kind") in FILE_ANCHOR_KINDS and anchor.get("file"):
            counts[anchor["file"]] = counts.get(anchor["file"], 0) + 1
    return counts


def build_groups(guide: Mapping[str, Any], threads: Sequence[Mapping[str, Any]], viewed: Mapping[str, Any], repo_root: Path) -> tuple[list[GroupRows], int]:
    """Split the guide into reviewable group rows and a generated file count."""
    counts = thread_counts(threads)
    groups: list[GroupRows] = []
    generated_count = 0
    for group in guide["groups"]:
        if group["kind"] == "generated":
            generated_count += len(group["files"])
            continue
        rows = tuple(
            FileRow(entry["path"], entry["tag"], counts.get(entry["path"], 0), viewed_mark(viewed.get(entry["path"]), repo_root, entry["path"]))
            for entry in group["files"]
        )
        groups.append(GroupRows(group["n"], group["name"], group.get("orient") or "", rows))
    return groups, generated_count


def render_box(title: str, rows: Sequence[str]) -> list[str]:
    """Draw the summary's header box around its rows."""
    heading = f"─ {title} "
    cells = [f"  {row} " for row in rows]
    width = max(len(heading), *(len(cell) for cell in cells))
    return [
        "┌" + heading + "─" * (width - len(heading)) + "┐",
        *("│" + cell + " " * (width - len(cell)) + "│" for cell in cells),
        "└" + "─" * width + "┘",
    ]


def render_group_files(group: GroupRows) -> list[str]:
    """List one group's files with tree branches, thread counts, tags, and marks."""
    heading = f"**GROUP {group.n}: {group.name}**" + (f"  *({group.orient})*" if group.orient else "")
    lines = [heading]
    for index, row in enumerate(group.files):
        branch = "└─" if index == len(group.files) - 1 else "├─"
        mark = f" {row.mark}" if row.mark else ""
        lines.append(f"  {branch} `{row.path}`  [{plural(row.threads, 'thread')}] · {row.tag}{mark}")
    return lines


def render_group_line(group: GroupRows) -> str:
    """Summarize one group in a single line for a long roster."""
    threads = sum(row.threads for row in group.files)
    viewed = sum(1 for row in group.files if row.mark == VIEWED_MARK)
    return f"**GROUP {group.n}: {group.name}** · {plural(len(group.files), 'file')} · {plural(threads, 'thread')} · {viewed}/{len(group.files)} viewed"


def render_summary(paths: Mapping[str, str], threads: Sequence[Mapping[str, Any]], groups: Sequence[GroupRows], generated_count: int) -> str:
    """Return the full navigation summary block."""
    reviewable = [row for group in groups for row in group.files]
    open_threads = [thread for thread in threads if thread["state"] == "open"]
    awaiting = [thread for thread in open_threads if thread["messages"][-1]["authorRole"] == "human"]
    viewed = sum(1 for row in reviewable if row.mark == VIEWED_MARK)
    sections = [
        render_box(
            f"REVIEW · {paths['branch']} vs {paths['comparison']}",
            [
                f"{plural(len(threads), 'thread')} ({len(open_threads)} open, {len(awaiting)} awaiting agent) · {plural(len(reviewable) + generated_count, 'file')}",
                f"{viewed}/{len(reviewable)} reviewable files viewed",
            ],
        )
    ]
    if sum(1 + len(group.files) for group in groups) > ROSTER_LINE_LIMIT:
        sections.append([render_group_line(group) for group in groups])
    else:
        sections.extend(render_group_files(group) for group in groups)
    if generated_count:
        sections.append([f"**GENERATED:** {plural(generated_count, 'file')}, review not required"])
    sections.append([f"→ Review files: {paths['reviewDir']}"])
    return "\n\n".join("\n".join(section) for section in sections) + "\n"


def repo_root_for(repo: str | None, env: Mapping[str, str]) -> Path:
    completed = subprocess.run(["git", "rev-parse", "--show-toplevel"], cwd=repo or None, capture_output=True, text=True, env=dict(env), check=False)
    if completed.returncode != 0:
        raise SummaryError("Not inside a Git repository.", "Run inside the repository or pass --repo <path>.", completed.stderr.strip())
    return Path(completed.stdout.strip())


def summarize(repo: str | None, comparison: str, env: Mapping[str, str]) -> tuple[int, str]:
    """Return the exit code and the text to print on stdout."""
    scope = (["--repo", repo] if repo else []) + ["--comparison", comparison]
    paths = run_helper_json([*scope, "resolve-dir"], env)
    guide_path = Path(paths["reviewDir"]) / "guide.json"
    if not guide_path.is_file():
        return NO_REVIEW_EXIT, f"No review is prepared for {paths['branch']} vs {paths['comparison']}: guide.json is missing.\n"
    run_helper_json(["validate", "guide", str(guide_path)], env)
    guide = json.loads(guide_path.read_text(encoding="utf-8"))
    threads = run_helper_json([*scope, "threads", "list"], env)["threads"]
    viewed = run_helper_json([*scope, "viewed", "list"], env)["files"]
    groups, generated_count = build_groups(guide, threads, viewed, repo_root_for(repo, env))
    return 0, render_summary(paths, threads, groups, generated_count)


def build_parser() -> _Parser:
    """Build the command line parser, the single source of the help text."""
    parser = _Parser(
        prog=PROGRAM_NAME,
        allow_abbrev=False,
        description="Print a prepared review's navigation summary. Writes nothing.",
        epilog=EXAMPLES,
        formatter_class=argparse.RawDescriptionHelpFormatter,
    )
    parser.add_argument("--repo", metavar="<path>", help="repository to resolve (default: current directory)")
    parser.add_argument("--comparison", required=True, metavar="<c>", help="., working, staged, or a base ref")
    return parser


def main(argv: Sequence[str], *, stdout: TextIO | None = None, stderr: TextIO | None = None, env: Mapping[str, str] | None = None) -> int:
    """Print the summary; return 0, 1, 2, or 3."""
    out = sys.stdout if stdout is None else stdout
    err = sys.stderr if stderr is None else stderr
    parser = build_parser()
    if any(arg in ("-h", "--help") for arg in argv[1:]):
        out.write(parser.format_help())
        return 0
    try:
        args = parser.parse_args(list(argv[1:]))
    except UsageError as exc:
        emit_error(err, str(exc), f"Run python3 {PROGRAM_NAME} --help for usage.")
        err.write(parser.format_usage())
        return 2
    try:
        code, text = summarize(args.repo, args.comparison, dict(os.environ if env is None else env))
    except SummaryError as exc:
        if exc.details:
            err.write(exc.details + "\n")
        emit_error(err, str(exc), exc.remedy)
        return 1
    out.write(text)
    return code


if __name__ == "__main__":
    raise SystemExit(main(sys.argv))
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `cd agent-skills/public-skills/skills/review-prep/scripts && PYTHONDONTWRITEBYTECODE=1 python3 -m unittest discover -s tests -t . -v; cd -`

Expected: every review-prep script test PASSES.

- [ ] **Step 5: Run the full review skills suite**

Run: `bash agent-skills/tests/review-skills/run-tests.sh`

Expected: `✅ All review skills suites passed.`

- [ ] **Step 6: Commit**

```bash
git add agent-skills/public-skills/skills/review-prep/scripts/review-summary.py agent-skills/public-skills/skills/review-prep/scripts/tests/test_review_summary.py
git commit -m "feat(review-prep): print the review navigation summary without writing" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 11: `render-pdf.py`, adapted to the resolved PDF location

help-me-pick: implement L2 (hours=1 cause=known material=familiar stakes=published verified=yes)

**Files:**
- Create: `agent-skills/public-skills/skills/review-prep/scripts/tests/test_render_pdf.py` (replaces the legacy test's cases with the review directory interface)
- Create: `agent-skills/public-skills/skills/review-prep/scripts/render-pdf.py` (executable; adapted from legacy `scripts/render-pdf.py`)

The legacy script took a markdown path and wrote beside it, with an interactive prompt. The adapted script takes no positional path, no output path, and no converter flags: it resolves `reviewDir` and `pdfName` through the helper, so no caller can invent a PDF location. The staging, atomic replace, and converter invocation carry over.

- [ ] **Step 1: Write the failing tests**

Create `agent-skills/public-skills/skills/review-prep/scripts/tests/test_render_pdf.py`:

```python
"""Tests for render-pdf.py with a fake markdown-to-pdf on PATH."""

from __future__ import annotations

import importlib.util
import io
import json
import os
import shutil
import stat
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

SCRIPTS_DIR = Path(__file__).resolve().parents[1]
GIT_IDENTITY = ("-c", "user.name=Review Prep Test", "-c", "user.email=review-prep-test@example.com")
CLEAN_ENV = {key: value for key, value in os.environ.items() if not key.startswith("GIT_")}
GIT_DIR = str(Path(shutil.which("git") or "/usr/bin/git").parent)
SYSTEM_PATH = f"{GIT_DIR}:/usr/bin:/bin"
FAKE_CONVERTER = """#!/bin/sh
set -eu
printf '%s\\n' "$*" >> "{log}"
md=""
out=""
while [ $# -gt 0 ]; do
  case "$1" in
    --out) out="$2"; shift 2 ;;
    --compact) shift ;;
    *) md="$1"; shift ;;
  esac
done
if [ -e "$out" ]; then
  out="${{out%.pdf}}-v2.pdf"
fi
printf '%%PDF-1.4\\nrendered:%s\\n' "$(cat "$md")" > "$out"
"""
FAILING_CONVERTER = """#!/bin/sh
echo "mermaid parse error" >&2
exit 3
"""


def _load(module_name: str, file_name: str):
    spec = importlib.util.spec_from_file_location(module_name, SCRIPTS_DIR / file_name)
    module = importlib.util.module_from_spec(spec)
    sys.modules[module_name] = module
    spec.loader.exec_module(module)
    return module


render_pdf = _load("render_pdf", "render-pdf.py")


def _write_executable(path: Path, body: str) -> None:
    path.write_text(body, encoding="utf-8")
    path.chmod(path.stat().st_mode | stat.S_IXUSR | stat.S_IXGRP | stat.S_IXOTH)


class RenderPdfTests(unittest.TestCase):
    def setUp(self) -> None:
        self._temp_dir = tempfile.TemporaryDirectory()
        self.root = Path(self._temp_dir.name)
        self.repo = self.root / "repo"
        self.repo.mkdir()
        for args in (("init", "-b", "feat/a"), ("commit", "--allow-empty", "-m", "base")):
            subprocess.run(["git", *GIT_IDENTITY, *args], cwd=self.repo, env=CLEAN_ENV, check=True, capture_output=True)
        self.bin_dir = self.root / "bin"
        self.bin_dir.mkdir()
        self.log = self.root / "invocations.log"
        _write_executable(self.bin_dir / "markdown-to-pdf", FAKE_CONVERTER.format(log=self.log))
        self.env = {**CLEAN_ENV, "PATH": f"{self.bin_dir}:{SYSTEM_PATH}", "XDG_STATE_HOME": str(self.root / "state"), "PYTHONDONTWRITEBYTECODE": "1"}
        resolved = subprocess.run(
            [sys.executable, str(SCRIPTS_DIR / "review_store.py"), "--repo", str(self.repo), "--comparison", ".", "resolve-dir"],
            env=self.env,
            capture_output=True,
            text=True,
            check=True,
        )
        paths = json.loads(resolved.stdout)
        self.review_dir = Path(paths["reviewDir"])
        self.pdf = self.review_dir / "pdfs" / paths["pdfName"]

    def tearDown(self) -> None:
        self._temp_dir.cleanup()

    def write_walkthrough(self, text: str = "# Walkthrough\n\nBody.\n") -> None:
        self.review_dir.mkdir(parents=True, exist_ok=True)
        (self.review_dir / "walkthrough.md").write_text(text, encoding="utf-8")

    def run_render(self, *args: str, env: dict[str, str] | None = None) -> tuple[int, str, str]:
        stdout, stderr = io.StringIO(), io.StringIO()
        code = render_pdf.main(
            ["render-pdf.py", "--repo", str(self.repo), "--comparison", ".", *args],
            stdout=stdout,
            stderr=stderr,
            env=self.env if env is None else env,
        )
        return code, stdout.getvalue(), stderr.getvalue()

    def test_renders_the_resolved_pdf_with_private_modes(self) -> None:
        self.write_walkthrough()
        code, stdout, _ = self.run_render()
        self.assertEqual((code, stdout), (0, f"{self.pdf}\n"))
        self.assertTrue(self.pdf.read_text(encoding="utf-8").startswith("%PDF-1.4\nrendered:# Walkthrough"))
        self.assertEqual(stat.S_IMODE(self.pdf.stat().st_mode), 0o600)
        self.assertEqual(stat.S_IMODE(self.pdf.parent.stat().st_mode), 0o700)
        self.assertEqual(sorted(entry.name for entry in self.pdf.parent.iterdir()), [self.pdf.name])
        logged = self.log.read_text(encoding="utf-8")
        self.assertIn("--compact", logged)
        self.assertIn("--out", logged)

    def test_replaces_an_existing_pdf_without_copies(self) -> None:
        self.write_walkthrough("# New\n")
        self.pdf.parent.mkdir(parents=True)
        self.pdf.write_text("old", encoding="utf-8")
        self.assertEqual(self.run_render()[0], 0)
        self.assertIn("rendered:# New", self.pdf.read_text(encoding="utf-8"))
        self.assertEqual(sorted(entry.name for entry in self.pdf.parent.iterdir()), [self.pdf.name])

    def test_a_missing_converter_exits_1_with_remediation(self) -> None:
        if shutil.which("markdown-to-pdf", path=SYSTEM_PATH):
            self.skipTest("a real markdown-to-pdf is on the system PATH")
        self.write_walkthrough()
        code, stdout, stderr = self.run_render(env={**self.env, "PATH": SYSTEM_PATH})
        self.assertEqual((code, stdout), (1, ""))
        self.assertIn("markdown-to-pdf", stderr)
        self.assertIn("⚠️", stderr)
        self.assertFalse(self.pdf.parent.exists())

    def test_a_missing_walkthrough_exits_1(self) -> None:
        code, _, stderr = self.run_render()
        self.assertEqual(code, 1)
        self.assertIn("walkthrough.md", stderr)
        self.assertFalse(self.pdf.parent.exists())

    def test_a_converter_failure_keeps_the_previous_pdf(self) -> None:
        self.write_walkthrough()
        self.pdf.parent.mkdir(parents=True)
        self.pdf.write_text("previous", encoding="utf-8")
        _write_executable(self.bin_dir / "markdown-to-pdf", FAILING_CONVERTER)
        code, _, stderr = self.run_render()
        self.assertEqual(code, 1)
        self.assertIn("mermaid parse error", stderr)
        self.assertEqual(self.pdf.read_text(encoding="utf-8"), "previous")
        self.assertEqual(sorted(entry.name for entry in self.pdf.parent.iterdir()), [self.pdf.name])

    def test_unknown_flags_and_positional_paths_are_usage_errors(self) -> None:
        for args in (("--out", "elsewhere.pdf"), ("walkthrough.md",), ("--compact",)):
            with self.subTest(args=args):
                code, _, stderr = self.run_render(*args)
                self.assertEqual(code, 2)
                self.assertIn("❌ render-pdf.py:", stderr)

    def test_help_exits_zero_without_dependencies(self) -> None:
        stdout, stderr = io.StringIO(), io.StringIO()
        code = render_pdf.main(["render-pdf.py", "--help"], stdout=stdout, stderr=stderr, env={"PATH": ""})
        self.assertEqual(code, 0)
        self.assertIn("usage:", stdout.getvalue().lower())
        self.assertIn("--comparison", stdout.getvalue())
        self.assertEqual(stderr.getvalue(), "")


if __name__ == "__main__":
    unittest.main()
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `cd agent-skills/public-skills/skills/review-prep/scripts && PYTHONDONTWRITEBYTECODE=1 python3 -m unittest discover -s tests -t . -p 'test_render_pdf.py' -v; cd -`

Expected: FAIL (error) with `FileNotFoundError` for `render-pdf.py`.

- [ ] **Step 3: Write the adapted `render-pdf.py`**

Create `agent-skills/public-skills/skills/review-prep/scripts/render-pdf.py` and `chmod +x` it:

```python
#!/usr/bin/env python3
"""Render a review's walkthrough.md to its PDF in the review directory.

The caller never chooses the PDF location: review_store.py resolve-dir names
the review directory and the PDF file name, and this script always writes
<reviewDir>/pdfs/<pdfName> with markdown-to-pdf --compact. It renders into a
staging directory inside pdfs/ and replaces the PDF atomically with mode 0600,
so a failed render leaves the previous PDF intact.

Usage:
  python3 render-pdf.py [--repo <path>] [--comparison <c>]

Prints the absolute PDF path on stdout; progress and errors go to stderr.
Exit 0 on success, 1 on a missing converter, a missing walkthrough.md, or a
failed render, 2 on a usage error.
"""

from __future__ import annotations

import argparse
import json
import os
import shutil
import subprocess
import sys
import tempfile
from collections.abc import Mapping, Sequence
from pathlib import Path
from typing import NoReturn, TextIO

PROGRAM_NAME = "render-pdf.py"
HELPER_PATH = Path(__file__).with_name("review_store.py")
EXAMPLES = """examples:
  python3 render-pdf.py --comparison develop
  python3 render-pdf.py --repo ../app --comparison .
"""


class UsageError(Exception):
    """A command line the parser rejects."""


class RenderError(Exception):
    """A missing dependency or failed render that exits 1."""

    def __init__(self, message: str, remedy: str) -> None:
        super().__init__(message)
        self.remedy = remedy


class _Parser(argparse.ArgumentParser):
    def error(self, message: str) -> NoReturn:
        raise UsageError(message)


def _paint(stream: TextIO, code: str, text: str) -> str:
    """Color text for a terminal stream unless NO_COLOR or TERM=dumb is set."""
    is_tty = bool(getattr(stream, "isatty", lambda: False)())
    is_plain = bool(os.environ.get("NO_COLOR")) or os.environ.get("TERM") == "dumb"
    return f"\x1b[{code}m{text}\x1b[0m" if is_tty and not is_plain else text


def emit_error(stream: TextIO, message: str, remedy: str) -> None:
    """Write a red error line and a yellow indented recovery line."""
    stream.write(_paint(stream, "1;31", f"❌ {PROGRAM_NAME}: {message}") + "\n")
    stream.write(_paint(stream, "1;33", f"  ⚠️ {remedy}") + "\n")
    stream.flush()


def resolve_review(repo: str | None, comparison: str | None, env: Mapping[str, str]) -> dict[str, str]:
    """Return resolve-dir's JSON through the vendored review store helper."""
    args = (["--repo", repo] if repo else []) + (["--comparison", comparison] if comparison else [])
    completed = subprocess.run([sys.executable, str(HELPER_PATH), *args, "resolve-dir"], capture_output=True, text=True, env=dict(env), check=False)
    if completed.returncode != 0:
        raise RenderError(f"review_store.py resolve-dir failed: {completed.stderr.strip()}", "Run inside a Git repository or pass --repo <path>.")
    return json.loads(completed.stdout)


def fsync_directory(directory: Path) -> None:
    """fsync a directory so a rename into it is durable, best effort."""
    try:
        descriptor = os.open(directory, os.O_RDONLY)
    except OSError:
        return
    try:
        os.fsync(descriptor)
    except OSError:
        pass
    finally:
        os.close(descriptor)


def run_converter(converter: str, markdown: Path, target: Path, env: Mapping[str, str]) -> None:
    """Render into a staging directory inside pdfs/ and atomically replace target."""
    with tempfile.TemporaryDirectory(dir=target.parent, prefix=".tmp-pdf-") as staging_dir:
        staged = Path(staging_dir) / target.name
        completed = subprocess.run(
            [converter, str(markdown), "--out", str(staged), "--compact"],
            stdin=subprocess.DEVNULL,
            capture_output=True,
            text=True,
            env=dict(env),
            check=False,
        )
        if completed.returncode != 0:
            details = (completed.stderr or completed.stdout).strip() or f"exit status {completed.returncode}"
            raise RenderError(f"markdown-to-pdf failed: {details}", "Fix the Markdown or Mermaid syntax in walkthrough.md and retry.")
        if not staged.is_file() or staged.stat().st_size == 0:
            raise RenderError("markdown-to-pdf exited 0 without writing the PDF.", "Check that markdown-to-pdf supports --out and retry.")
        os.chmod(staged, 0o600)
        os.replace(staged, target)
    fsync_directory(target.parent)


def render(repo: str | None, comparison: str | None, env: Mapping[str, str], stderr: TextIO) -> Path:
    """Render the walkthrough PDF and return its absolute path."""
    converter = shutil.which("markdown-to-pdf", path=env.get("PATH"))
    if converter is None:
        raise RenderError(
            "Required command 'markdown-to-pdf' was not found on PATH.",
            "Install markdown-to-pdf, confirm `command -v markdown-to-pdf` succeeds, and retry.",
        )
    paths = resolve_review(repo, comparison, env)
    markdown = Path(paths["reviewDir"]) / "walkthrough.md"
    if not markdown.is_file():
        raise RenderError(f"No walkthrough.md in {paths['reviewDir']}.", "Save the walkthrough with save-artifact.py walkthrough.md first, then retry.")
    pdfs_dir = markdown.parent / "pdfs"
    was_created = not pdfs_dir.exists()
    pdfs_dir.mkdir(mode=0o700, exist_ok=True)
    os.chmod(pdfs_dir, 0o700)
    target = pdfs_dir / paths["pdfName"]
    stderr.write(f"⏳ Rendering {markdown} -> {target} (--compact)...\n")
    try:
        run_converter(converter, markdown, target, env)
    except RenderError:
        if was_created and not any(pdfs_dir.iterdir()):
            pdfs_dir.rmdir()
        raise
    return target


def build_parser() -> _Parser:
    """Build the command line parser, the single source of the help text."""
    parser = _Parser(
        prog=PROGRAM_NAME,
        allow_abbrev=False,
        description="Render <reviewDir>/walkthrough.md to <reviewDir>/pdfs/<pdfName> with markdown-to-pdf --compact.",
        epilog=EXAMPLES,
        formatter_class=argparse.RawDescriptionHelpFormatter,
    )
    parser.add_argument("--repo", metavar="<path>", help="repository to resolve (default: current directory)")
    parser.add_argument("--comparison", metavar="<c>", help="., working, staged, or a base ref (default: the helper's default base)")
    return parser


def main(argv: Sequence[str], *, stdout: TextIO | None = None, stderr: TextIO | None = None, env: Mapping[str, str] | None = None) -> int:
    """Render the walkthrough PDF; return 0, 1, or 2."""
    out = sys.stdout if stdout is None else stdout
    err = sys.stderr if stderr is None else stderr
    parser = build_parser()
    if any(arg in ("-h", "--help") for arg in argv[1:]):
        out.write(parser.format_help())
        return 0
    try:
        args = parser.parse_args(list(argv[1:]))
    except UsageError as exc:
        emit_error(err, str(exc), f"The PDF location and converter flags are fixed. Run python3 {PROGRAM_NAME} --help for usage.")
        err.write(parser.format_usage())
        return 2
    try:
        target = render(args.repo, args.comparison, dict(os.environ if env is None else env), err)
    except RenderError as exc:
        emit_error(err, str(exc), exc.remedy)
        return 1
    err.write(_paint(err, "1;32", f"✅ Wrote {target}") + "\n")
    out.write(f"{target}\n")
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv))
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `cd agent-skills/public-skills/skills/review-prep/scripts && PYTHONDONTWRITEBYTECODE=1 python3 -m unittest discover -s tests -t . -v; cd -`

Expected: every review-prep script test PASSES. `test_a_missing_converter_exits_1_with_remediation` may report `skipped` only when a real `markdown-to-pdf` sits in `git`'s directory, `/usr/bin`, or `/bin`.

- [ ] **Step 5: Run the full review skills suite**

Run: `bash agent-skills/tests/review-skills/run-tests.sh`

Expected: `✅ All review skills suites passed.`

- [ ] **Step 6: Commit**

```bash
git add agent-skills/public-skills/skills/review-prep/scripts/render-pdf.py agent-skills/public-skills/skills/review-prep/scripts/tests/test_render_pdf.py
git commit -m "feat(review-prep): render the walkthrough PDF at the resolved review location" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 12: `list-changed-units.py`, adapted to review threads

help-me-pick: implement L2 (hours=1 cause=known material=familiar stakes=published verified=yes)

**Files:**
- Create: `agent-skills/public-skills/skills/review-prep/scripts/tests/test_list_changed_units.py` (copied from legacy `scripts/test_list_changed_units.py`, then adapted)
- Create: `agent-skills/public-skills/skills/review-prep/scripts/list-changed-units.py` (copied from legacy `scripts/list-changed-units.py`, then adapted; mode `100644` as in legacy)

- [ ] **Step 1: Copy the legacy test and adapt it (the failing tests)**

Run:

```bash
cp agent-skills/public-skills/skills/diff-review/scripts/test_list_changed_units.py \
  agent-skills/public-skills/skills/review-prep/scripts/tests/test_list_changed_units.py
```

In the copy, make three edits.

Edit 1, the loader. Replace:

```python
import importlib.util
import unittest
from pathlib import Path

_spec = importlib.util.spec_from_file_location(
    "list_changed_units", Path(__file__).with_name("list-changed-units.py")
)
```

with:

```python
import importlib.util
import json
import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

SCRIPT_PATH = Path(__file__).resolve().parents[1] / "list-changed-units.py"
GIT_IDENTITY = ("-c", "user.name=Review Prep Test", "-c", "user.email=review-prep-test@example.com")
CLEAN_ENV = {key: value for key, value in os.environ.items() if not key.startswith("GIT_")}

_spec = importlib.util.spec_from_file_location("list_changed_units", SCRIPT_PATH)
```

Edit 2, replace the whole legacy `class Uncovered(unittest.TestCase):` block (from that line down to, but not including, `if __name__ == "__main__":`) with:

```python
def explainer(path, side, start, end=None, category="explainer"):
    end = start if end is None else end
    kind = "line" if start == end else "range"
    return {"category": category, "anchor": {"kind": kind, "file": path, "side": side, "start": start, "end": end}}


class Uncovered(unittest.TestCase):
    def test_a_right_line_anchor_inside_a_units_new_range_covers_it(self):
        merge, default = units_module.parse_diff(NEW_FILE)
        threads = [explainer("src/merge.ts", "RIGHT", 4)]
        self.assertEqual(units_module.uncovered([merge, default], threads), [default])

    def test_a_right_range_anchor_overlapping_the_unit_covers_it(self):
        merge, _ = units_module.parse_diff(NEW_FILE)
        self.assertEqual(units_module.uncovered([merge], [explainer("src/merge.ts", "RIGHT", 1, 3)]), [])

    def test_a_left_line_anchor_covers_a_deletion_on_the_old_side(self):
        run, cancel = units_module.parse_diff(CHANGED_FILE)
        threads = [explainer("src/run.ts", "LEFT", 40)]
        self.assertEqual(units_module.uncovered([run, cancel], threads), [run])

    def test_a_left_range_anchor_covers_a_deleted_file(self):
        (unit,) = units_module.parse_diff(DELETED_FILE)
        self.assertEqual(units_module.uncovered([unit], [explainer("src/old.ts", "LEFT", 1, 2)]), [])

    def test_a_right_anchor_never_covers_old_lines(self):
        (unit,) = units_module.parse_diff(DELETED_FILE)
        self.assertEqual(units_module.uncovered([unit], [explainer("src/old.ts", "RIGHT", 2)]), [unit])

    def test_file_and_diff_anchors_cover_nothing(self):
        merge, default = units_module.parse_diff(NEW_FILE)
        threads = [
            {"category": "explainer", "anchor": {"kind": "file", "file": "src/merge.ts", "side": "RIGHT", "start": None, "end": None}},
            {"category": "explainer", "anchor": {"kind": "diff", "file": None, "side": "RIGHT", "start": None, "end": None}},
        ]
        self.assertEqual(units_module.uncovered([merge, default], threads), [merge, default])

    def test_finding_and_comment_threads_cover_nothing(self):
        merge, default = units_module.parse_diff(NEW_FILE)
        threads = [
            explainer("src/merge.ts", "RIGHT", 4, category="finding"),
            explainer("src/merge.ts", "RIGHT", 8, category="comment"),
        ]
        self.assertEqual(units_module.uncovered([merge, default], threads), [merge, default])


def git(repo, *args):
    subprocess.run(["git", *GIT_IDENTITY, *args], cwd=repo, env=CLEAN_ENV, check=True, capture_output=True)


def make_repo(root, branch):
    repo = Path(root) / "repo"
    repo.mkdir()
    git(repo, "init", "-b", branch)
    (repo / "base.txt").write_text("base\n", encoding="utf-8")
    git(repo, "add", ".")
    git(repo, "commit", "-m", "base")
    return repo


class DefaultBase(unittest.TestCase):
    def default_for(self, branch, refs=()):
        with tempfile.TemporaryDirectory() as root:
            repo = make_repo(root, branch)
            for ref in refs:
                git(repo, "update-ref", ref, "HEAD")
            return units_module._default_base(cwd=repo)

    def test_prefers_local_develop(self):
        self.assertEqual(self.default_for("develop", ["refs/remotes/origin/develop", "refs/heads/main"]), "develop")

    def test_then_origin_develop(self):
        self.assertEqual(self.default_for("feature", ["refs/remotes/origin/develop", "refs/heads/main"]), "origin/develop")

    def test_then_local_main(self):
        self.assertEqual(self.default_for("main", ["refs/remotes/origin/main"]), "main")

    def test_then_origin_main(self):
        self.assertEqual(self.default_for("feature", ["refs/remotes/origin/main"]), "origin/main")

    def test_else_the_literal_main(self):
        self.assertEqual(self.default_for("feature"), "main")


class ThreadsOption(unittest.TestCase):
    def setUp(self):
        self._temp_dir = tempfile.TemporaryDirectory()
        self.root = Path(self._temp_dir.name)
        self.repo = make_repo(self.root, "develop")
        git(self.repo, "checkout", "-b", "feat/merge")
        (self.repo / "src").mkdir()
        (self.repo / "src" / "merge.ts").write_text(
            'import { a } from "./a";\n\nexport function mergeEdit(edit) {\n  return a(edit);\n}\n\n'
            'export const DEFAULT_EDIT = {\n  kind: "none",\n};\n',
            encoding="utf-8",
        )
        git(self.repo, "add", ".")
        git(self.repo, "commit", "-m", "merge")

    def tearDown(self):
        self._temp_dir.cleanup()

    def run_script(self, *args):
        env = {**CLEAN_ENV, "PYTHONDONTWRITEBYTECODE": "1"}
        return subprocess.run([sys.executable, str(SCRIPT_PATH), *args], cwd=self.repo, env=env, capture_output=True, text=True, check=False)

    def test_a_missing_threads_file_means_no_threads(self):
        completed = self.run_script("develop", "--threads", str(self.root / "missing" / "threads.json"))
        self.assertEqual(completed.returncode, 0, completed.stderr)
        self.assertEqual(completed.stdout.splitlines()[0], "2 of 2 units have no explainer thread (comparison: develop).")

    def test_an_explainer_in_the_threads_file_covers_its_unit(self):
        threads_path = self.root / "threads.json"
        threads_path.write_text(json.dumps({"version": 1, "threads": [explainer("src/merge.ts", "RIGHT", 4)]}), encoding="utf-8")
        completed = self.run_script("develop", "--threads", str(threads_path))
        self.assertEqual(completed.returncode, 0, completed.stderr)
        self.assertEqual(completed.stdout.splitlines()[0], "1 of 2 units have no explainer thread (comparison: develop).")
        self.assertIn("DEFAULT_EDIT", completed.stdout)
        self.assertNotIn("mergeEdit", completed.stdout)

    def test_an_unreadable_threads_file_exits_2_on_stderr(self):
        threads_path = self.root / "threads.json"
        threads_path.write_text("[]", encoding="utf-8")
        completed = self.run_script("develop", "--threads", str(threads_path))
        self.assertEqual(completed.returncode, 2)
        self.assertIn("cannot read threads", completed.stderr)

    def test_help_prints_to_stdout_and_exits_zero(self):
        completed = self.run_script("--help")
        self.assertEqual(completed.returncode, 0)
        self.assertIn("--threads", completed.stdout)
        self.assertNotIn("--transcript", completed.stdout)
```

Edit 3, the first docstring line. Replace:

```python
"""Tests for list-changed-units.py. Run: python3 test_list_changed_units.py"""
```

with:

```python
"""Tests for list-changed-units.py. Run from scripts/: python3 -m unittest tests.test_list_changed_units"""
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `cd agent-skills/public-skills/skills/review-prep/scripts && PYTHONDONTWRITEBYTECODE=1 python3 -m unittest discover -s tests -t . -p 'test_list_changed_units.py' -v; cd -`

Expected: FAIL (error) with `FileNotFoundError` for `list-changed-units.py`.

- [ ] **Step 3: Copy the legacy script, then confirm the new tests fail for the right reason**

Run:

```bash
cp agent-skills/public-skills/skills/diff-review/scripts/list-changed-units.py \
  agent-skills/public-skills/skills/review-prep/scripts/list-changed-units.py && \
(cd agent-skills/public-skills/skills/review-prep/scripts && PYTHONDONTWRITEBYTECODE=1 python3 -m unittest discover -s tests -t . -p 'test_list_changed_units.py')
```

Expected: `FAILED (failures=8, errors=5)`. The four `Uncovered` tests that expect coverage and all four `ThreadsOption` tests FAIL, and all five `DefaultBase` tests ERROR (legacy `uncovered` reads the old transcript shape, `_default_base` takes no `cwd`, and `--threads` is unknown). The legacy parser, summary, and exclusion tests and the three "covers nothing" `Uncovered` tests PASS.

- [ ] **Step 4: Adapt the script**

Make these four edits in `agent-skills/public-skills/skills/review-prep/scripts/list-changed-units.py`.

Edit 1, the module docstring. Replace everything from `Usage:` through `Exit 0 on success, 2 on a usage or git error.` with:

```python
Usage:
    list-changed-units.py [comparison] [--threads <threads.json>] [--all]
    list-changed-units.py -h | --help

comparison follows the review protocol's comparison semantics:
    .           git diff HEAD plus untracked files
    working     git diff plus untracked files
    staged      git diff --staged
    <base-ref>  git diff <base-ref>...HEAD (three-dot: merge-base)
It defaults to the first of develop, origin/develop, main, and origin/main
that exists, else main.

The summary line counts the units, files, and changed lines listed, which the
walkthrough report sets beside the walkthrough's own size. With --threads,
print only the units that no explainer thread's line or range anchor overlaps,
so the explainer round can see what it has not yet covered or exempted. A
missing threads file means no threads. Only threads with category explainer
count: a RIGHT anchor covers a unit's new lines and a LEFT anchor its old
lines, and file and diff anchors cover nothing.

Examples:
    list-changed-units.py develop
    list-changed-units.py develop --threads "$REVIEW_DIR/threads.json"

Exit 0 on success, 2 on a usage error, a git error, or an unreadable threads
file. Errors go to stderr.
```

Edit 2, the coverage check. Replace the legacy `_overlaps` and `uncovered` functions (from `def _overlaps(start, end, line):` through the end of `uncovered`'s `return [unit for unit in units if not covered(unit)]`) with:

```python
def _anchor_overlaps(anchor, start, end):
    """True when a line or range anchor's lines overlap start..end."""
    if start is None or anchor.get("start") is None:
        return False
    anchor_end = anchor.get("end") or anchor["start"]
    return anchor["start"] <= end and anchor_end >= start


def uncovered(units, threads):
    """Units that no explainer thread's line or range anchor overlaps."""
    anchors = [
        thread["anchor"]
        for thread in threads
        if thread.get("category") == "explainer"
        and thread.get("anchor", {}).get("kind") in ("line", "range")
    ]

    def covered(unit):
        for anchor in anchors:
            if anchor.get("file") != unit.path:
                continue
            if anchor.get("side") == "LEFT":
                if _anchor_overlaps(anchor, unit.old_start, unit.old_end):
                    return True
            elif _anchor_overlaps(anchor, unit.new_start, unit.new_end):
                return True
        return False

    return [unit for unit in units if not covered(unit)]


def read_threads(path):
    """Threads from a threads.json file; a missing file means no threads."""
    try:
        with open(path, encoding="utf-8") as handle:
            return json.load(handle).get("threads", [])
    except FileNotFoundError:
        return []
```

Edit 3, the default base. Replace the legacy `_default_base` function with:

```python
DEFAULT_BASES = (
    ("refs/heads/develop", "develop"),
    ("refs/remotes/origin/develop", "origin/develop"),
    ("refs/heads/main", "main"),
    ("refs/remotes/origin/main", "origin/main"),
)


def _default_base(cwd=None):
    """The review protocol's default comparison: develop, origin/develop, main, origin/main, else main."""
    for ref, name in DEFAULT_BASES:
        result = subprocess.run(["git", "rev-parse", "--verify", "--quiet", ref], capture_output=True, cwd=cwd)
        if result.returncode == 0:
            return name
    return "main"
```

Edit 4, `main`. Replace the legacy `main` function with:

```python
def main(argv):
    args = argv[1:]
    if any(arg in ("-h", "--help") for arg in args):
        print(__doc__)
        return 0
    include_all = "--all" in args
    args = [arg for arg in args if arg != "--all"]
    threads_path = None
    if "--threads" in args:
        index = args.index("--threads")
        if index + 1 >= len(args):
            print(__doc__, file=sys.stderr)
            return 2
        threads_path = args[index + 1]
        del args[index : index + 2]
    comparison = args[0] if args else _default_base()

    try:
        units = parse_diff(diff_text(comparison))
    except subprocess.CalledProcessError as err:
        print(f"ERROR: git diff failed for '{comparison}': {err.stderr.strip()}", file=sys.stderr)
        return 2

    skipped = {}
    if not include_all:
        kept = []
        for unit in units:
            category = excluded_category(unit.path)
            if category:
                skipped.setdefault(category, set()).add(unit.path)
            else:
                kept.append(unit)
        units = kept

    heading = summary_line(units, comparison)
    if threads_path:
        try:
            threads = read_threads(threads_path)
        except (OSError, ValueError, AttributeError) as err:
            print(f"ERROR: cannot read threads ({threads_path}): {err}", file=sys.stderr)
            return 2
        total = len(units)
        units = uncovered(units, threads)
        heading = f"{len(units)} of {total} units have no explainer thread (comparison: {comparison})."

    print(heading)
    if skipped:
        counts = ", ".join(f"{len(paths)} {category}" for category, paths in sorted(skipped.items()))
        print(f"Left out, by file: {counts}. Pass --all to include them.")
    path = None
    for unit in units:
        if unit.path != path:
            path = unit.path
            print(f"\n{path}")
        print(format_unit(unit))
    return 0
```

`json` stays imported (the legacy file already imports it).

- [ ] **Step 5: Run the tests to verify they pass and the file is clean**

Run:

```bash
(cd agent-skills/public-skills/skills/review-prep/scripts && PYTHONDONTWRITEBYTECODE=1 python3 -m unittest discover -s tests -t . -v) && \
grep -n -E '\bdif\b|transcript|claude' agent-skills/public-skills/skills/review-prep/scripts/list-changed-units.py; echo "grep done"
```

Expected: every review-prep script test PASSES; the `grep` prints nothing before `grep done`.

- [ ] **Step 6: Commit**

```bash
git add agent-skills/public-skills/skills/review-prep/scripts/list-changed-units.py agent-skills/public-skills/skills/review-prep/scripts/tests/test_list_changed_units.py
git commit -m "feat(review-prep): list changed units uncovered by explainer threads" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 13: Carry `blast-radius.py` and `mark-glossary-terms.py` verbatim

help-me-pick: implement L2 (hours=0.25 cause=known material=familiar stakes=published verified=yes)

**Files:**
- Create: `agent-skills/public-skills/skills/review-prep/scripts/blast-radius.py` (verbatim copy, mode `100755`)
- Create: `agent-skills/public-skills/skills/review-prep/scripts/mark-glossary-terms.py` (verbatim copy, mode `100755`)
- Create: `agent-skills/public-skills/skills/review-prep/scripts/tests/test_blast_radius.py` (copied; loader line only)
- Create: `agent-skills/public-skills/skills/review-prep/scripts/tests/test_mark_glossary_terms.py` (copied; loader line only)

Per interpretation I1, both scripts stay byte-identical to legacy, including their legacy `--help` behavior. `blast-radius.py` loads the sibling `list-changed-units.py` by file name, so it inherits the review protocol's default base from Task 12.

- [ ] **Step 1: Copy the tests and point them at the parent folder (the failing tests)**

Run:

```bash
SRC=agent-skills/public-skills/skills/diff-review/scripts
DEST=agent-skills/public-skills/skills/review-prep/scripts
cp "$SRC/test_blast_radius.py" "$DEST/tests/test_blast_radius.py" && \
cp "$SRC/test_mark_glossary_terms.py" "$DEST/tests/test_mark_glossary_terms.py"
```

In `tests/test_blast_radius.py`, replace `Path(__file__).with_name("blast-radius.py")` with `Path(__file__).resolve().parents[1] / "blast-radius.py"`. In `tests/test_mark_glossary_terms.py`, replace `Path(__file__).with_name("mark-glossary-terms.py")` with `Path(__file__).resolve().parents[1] / "mark-glossary-terms.py"`. Change nothing else.

Run: `cd agent-skills/public-skills/skills/review-prep/scripts && PYTHONDONTWRITEBYTECODE=1 python3 -m unittest discover -s tests -t . -p 'test_[bm]*.py' -v; cd -`

Expected: FAIL (error) with `FileNotFoundError` for both scripts.

- [ ] **Step 2: Copy the scripts verbatim**

Run:

```bash
SRC=agent-skills/public-skills/skills/diff-review/scripts
DEST=agent-skills/public-skills/skills/review-prep/scripts
cp -p "$SRC/blast-radius.py" "$SRC/mark-glossary-terms.py" "$DEST/" && \
cmp "$SRC/blast-radius.py" "$DEST/blast-radius.py" && cmp "$SRC/mark-glossary-terms.py" "$DEST/mark-glossary-terms.py" && \
diff <(sed 's#Path(__file__).with_name("blast-radius.py")#X#' "$SRC/test_blast_radius.py") <(sed 's#Path(__file__).resolve().parents\[1\] / "blast-radius.py"#X#' "$DEST/tests/test_blast_radius.py") && \
diff <(sed 's#Path(__file__).with_name("mark-glossary-terms.py")#X#' "$SRC/test_mark_glossary_terms.py") <(sed 's#Path(__file__).resolve().parents\[1\] / "mark-glossary-terms.py"#X#' "$DEST/tests/test_mark_glossary_terms.py") && \
echo "verbatim OK"
```

Expected: `verbatim OK`.

- [ ] **Step 3: Run the tests to verify they pass**

Run: `bash agent-skills/tests/review-skills/run-tests.sh`

Expected: `✅ All review skills suites passed.`, with the copied blast radius and glossary tests passing inside review-prep's script suite and the standalone-install run.

- [ ] **Step 4: Commit**

```bash
git add agent-skills/public-skills/skills/review-prep/scripts/blast-radius.py agent-skills/public-skills/skills/review-prep/scripts/mark-glossary-terms.py \
  agent-skills/public-skills/skills/review-prep/scripts/tests/test_blast_radius.py agent-skills/public-skills/skills/review-prep/scripts/tests/test_mark_glossary_terms.py
git commit -m "feat(review-prep): carry the blast radius and glossary marker scripts" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 14: review-prep instructions: contracts, modes, walkthrough, references, and SKILL.md

help-me-pick: implement L2 (hours=3 cause=known material=familiar stakes=published verified=yes)

**Files:**
- Create: `agent-skills/public-skills/skills/review-prep/contracts/artifacts.md`, `contracts/guide.md`, `contracts/explainers.md`, `contracts/reporting.md`
- Create: `agent-skills/public-skills/skills/review-prep/modes/prepare.md`, `modes/guide.md`, `modes/summary.md`, `modes/cleanup.md`
- Create: `agent-skills/public-skills/skills/review-prep/modes/walkthrough.md` (copied from legacy `modes/walkthrough.md`, then adapted)
- Create: `agent-skills/public-skills/skills/review-prep/walkthrough/*.md` (13 files copied from legacy `walkthrough/`; 5 adapted)
- Create: `agent-skills/public-skills/skills/review-prep/references/pipeline-explanation.md`, `references/screenshot-examples.md`, `references/screenshot-examples/*.png` (verbatim)
- Modify: `agent-skills/public-skills/skills/review-prep/SKILL.md` (full body)

The files link to each other in cycles (walkthrough files link to `modes/walkthrough.md` and the contracts, and the contracts link back), so the link-closure test only passes once every file exists. Write them all, then run the suite once and commit once. The self-containment test is the failing test for this task: it fails on every new link until its target exists.

- [ ] **Step 1: Copy the carried files**

Run:

```bash
SRC=agent-skills/public-skills/skills/diff-review
DEST=agent-skills/public-skills/skills/review-prep
mkdir -p "$DEST/modes" "$DEST/walkthrough" "$DEST/references/screenshot-examples" && \
cp "$SRC"/walkthrough/*.md "$DEST/walkthrough/" && \
cp "$SRC/references/pipeline-explanation.md" "$SRC/references/screenshot-examples.md" "$DEST/references/" && \
cp "$SRC"/references/screenshot-examples/*.png "$DEST/references/screenshot-examples/" && \
cp "$SRC/modes/walkthrough.md" "$DEST/modes/walkthrough.md" && \
ls "$DEST/walkthrough" | wc -l && ls "$DEST/references/screenshot-examples" | wc -l
```

Expected: `13`, then `8`.

- [ ] **Step 2: Run the self-containment and coupling tests to see the failures**

Run: `PYTHONDONTWRITEBYTECODE=1 python3 -m unittest discover -s agent-skills/tests/review-skills -p 'test_[sz]*.py'`

Expected: FAIL. The coupling test reports the legacy artifact directory token in `walkthrough/structure.md`, `figures.md`, `pass-content-review.md`, `pass-style-check.md`, and `modes/walkthrough.md`; the link test reports missing targets such as `../contracts/transcript.md`, `../contracts/explainers.md`, and `../contracts/artifacts.md`.

- [ ] **Step 3: Adapt the five walkthrough files**

Apply each replacement exactly; leave every other byte as copied.

`walkthrough/structure.md`, replacement 1 (line 8), replace:

```markdown
[Explainer threads](../contracts/transcript.md#explainer-threads), and a
```

with:

```markdown
[Explainer threads](../contracts/explainers.md#explainer-threads), and a
```

`walkthrough/structure.md`, replacement 2 (lines 14-21), replace:

```markdown
The walkthrough is always a markdown file in `.difit/`, named from the same
stem as every other artifact (see [Artifact names](../SKILL.md#artifact-names)),
with its co-located PDF rendered automatically to
`.difit/pdfs/<stem>-walkthrough.pdf` via
`python3 <skill-dir>/scripts/render-pdf.py <walkthrough-md-path>` (`--compact`).
Never place PDFs in the top-level `.difit/` directory, never publish the
walkthrough to a hosting service, and never substitute a hosted page for the
file.
```

with:

```markdown
The walkthrough is always `<reviewDir>/walkthrough.md`, in the review directory
beside every other review file (see
[the review directory and its artifacts](../contracts/artifacts.md)), first
written through
`python3 <skill-dir>/scripts/save-artifact.py --comparison <comparison> walkthrough.md <draft-path>`,
with its co-located PDF rendered automatically to `<reviewDir>/pdfs/<pdfName>`
via `python3 <skill-dir>/scripts/render-pdf.py --comparison <comparison>`
(`--compact`). Never place PDFs anywhere else, never publish the walkthrough to
a hosting service, and never substitute a hosted page for the file.
```

`walkthrough/structure.md`, replacement 3 (lines 33-36), replace:

```markdown
The walkthrough is published with the pull request, for reviewers who have the
repository and nothing else. Everything in `.difit/` is gitignored, so none of
it exists for them, and neither does anything else local to the author's
checkout. The walkthrough therefore never cites:
```

with:

```markdown
The walkthrough is published with the pull request, for reviewers who have the
repository and nothing else. Everything in the review directory lives outside
the repository, so none of it exists for them, and neither does anything else
local to the author's checkout. The walkthrough therefore never cites:
```

`walkthrough/structure.md`, replacement 4 (lines 38-39), replace:

```markdown
- the diff guide, its group numbers, the transcript, its threads, the summary,
  the test plan, or any other `.difit/` artifact,
```

with:

```markdown
- the diff guide, its group numbers, the review threads, the summary, the
  test plan, or any other file in the review directory,
```

Keep line 41's "verification transcript" (a local log, per interpretation I8).

`walkthrough/structure.md`, replacement 5 (line 46), replace:

```markdown
`.difit/<stem>-walkthrough-assets/` are part of the document rather than a
```

with:

```markdown
`<reviewDir>/walkthrough-assets/` are part of the document rather than a
```

`walkthrough/structure.md`, replacement 6 (line 275), replace:

```markdown
the explainer threads' job, per [Explainer threads](../contracts/transcript.md#explainer-threads), because
```

with:

```markdown
the explainer threads' job, per [Explainer threads](../contracts/explainers.md#explainer-threads), because
```

`walkthrough/planning.md` (line 12), replace:

```markdown
[Explainer threads](../contracts/transcript.md#explainer-threads), so a plan that
```

with:

```markdown
[Explainer threads](../contracts/explainers.md#explainer-threads), so a plan that
```

`walkthrough/figures.md` (lines 179-180), replace:

```markdown
Save captures under `.difit/<stem>-walkthrough-assets/` and reference them
with relative paths, so the links resolve from the markdown file itself.
```

with:

```markdown
Save captures in the `<reviewDir>/walkthrough-assets/` directory that
`python3 <skill-dir>/scripts/save-artifact.py --comparison <comparison> --assets-dir`
creates and prints, and reference them as `walkthrough-assets/<name>.png`, so
the links resolve from the markdown file itself.
```

`walkthrough/pass-content-review.md` (line 98), replace:

```markdown
  `.difit/` artifact, a gitignored file, or a local-only path is a defect, per
```

with:

```markdown
  review directory file, a gitignored file, or a local-only path is a defect, per
```

`walkthrough/pass-style-check.md`, replacement 1 (lines 18-20), replace:

```markdown
**Authority:** edit the walkthrough file and render its companion PDF at
`.difit/pdfs/<stem>-walkthrough.pdf` with `scripts/render-pdf.py`; change
nothing else in the repository.
```

with:

```markdown
**Authority:** edit the walkthrough file and render its companion PDF at
`<reviewDir>/pdfs/<pdfName>` with `scripts/render-pdf.py`; change nothing
else in the repository.
```

`walkthrough/pass-style-check.md`, replacement 2 (lines 51-61), replace:

````markdown
1. Render the walkthrough to `.difit/pdfs/<stem>-walkthrough.pdf`:

   ```sh
   python3 <skill-dir>/scripts/render-pdf.py <file.md>
   ```

   `<skill-dir>` is the directory above this `walkthrough/` folder. The script
   creates `.difit/pdfs/` if needed, runs `markdown-to-pdf --compact`,
   atomically overwrites `.difit/pdfs/<stem>-walkthrough.pdf` in place without
   creating `-v2` copies, and prints the written PDF path on stdout. Never run
   `markdown-to-pdf` directly against `.difit/` or invent custom PDF paths.
````

with:

````markdown
1. Render the walkthrough to `<reviewDir>/pdfs/<pdfName>`:

   ```sh
   python3 <skill-dir>/scripts/render-pdf.py --comparison <comparison>
   ```

   `<skill-dir>` is the directory above this `walkthrough/` folder. The script
   resolves the review directory itself, creates its `pdfs/` folder if needed,
   runs `markdown-to-pdf --compact`, atomically overwrites
   `<reviewDir>/pdfs/<pdfName>` in place without creating `-v2` copies, and
   prints the written PDF path on stdout. Never run `markdown-to-pdf` directly
   against the review directory or invent custom PDF paths.
````

`walkthrough/pass-style-check.md`, replacement 3 (line 65), replace:

```markdown
   outside `.difit/`, and **look at each image**.
```

with:

```markdown
   outside the review directory, and **look at each image**.
```

`walkthrough/pass-style-check.md`, replacement 4 (line 216), replace:

```markdown
   `.difit`, `guide`, `group`, `transcript`, `test plan`, `thread`,
```

with:

```markdown
   `ava-review`, `guide`, `group`, `review threads`, `test plan`, `thread`,
```

`walkthrough/pass-style-check.md`, replacement 5 (lines 229-231), replace:

```markdown
    passes, run `python3 <skill-dir>/scripts/render-pdf.py <file.md>` as the
    final action of this pass so `.difit/pdfs/<stem>-walkthrough.pdf` matches
    the marked markdown, and return its page count to the parent.
```

with:

```markdown
    passes, run `python3 <skill-dir>/scripts/render-pdf.py --comparison <comparison>`
    as the final action of this pass so `<reviewDir>/pdfs/<pdfName>` matches
    the marked markdown, and return its page count to the parent.
```

Then confirm nothing legacy is left in the walkthrough folder:

```bash
grep -rn -i -E 'difit|transcript\.md|SKILL\.md#artifact-names|<stem>|/diff-review|<file\.md>|walkthrough-md-path' agent-skills/public-skills/skills/review-prep/walkthrough; echo "grep done"
```

Expected: nothing before `grep done`.

- [ ] **Step 4: Adapt `modes/walkthrough.md`**

Apply each replacement exactly in `agent-skills/public-skills/skills/review-prep/modes/walkthrough.md`; the read-first list, steps 3 to 6 and 8 to 11, "Review passes", and "Applying the clarity pass" stay as copied.

Replacement 1, the introduction (lines 3-7). Replace:

```markdown
Selected only by an explicit request, such as `/diff-review walkthrough`, and
the only mode that changes an existing walkthrough. Initial and PR review run
steps 2 to 12 when no walkthrough exists, and a plain `/diff-review` on a
prepared review with no walkthrough runs steps 2 to 13. Apart from what Initial
does when step 1 runs it, read-only with respect to source.
```

with:

```markdown
Selected only by an explicit walkthrough request, and the only mode that
changes an existing `walkthrough.md`. Prepare runs steps 2 to 12 when no
walkthrough exists; an explicit walkthrough request runs all 13 steps.
Read-only with respect to source.
```

Replacement 2, step 1 (from `1. Resolve the artifacts for the selected comparison.` through `step 2: this request asked for it to change.`). Replace that whole step with:

```markdown
1. Resolve the review per
   [Resolving the review](../contracts/artifacts.md#resolving-the-review). No
   guide is required: a walkthrough can be the first file written for a
   comparison. Confirm `command -v markdown-to-pdf` succeeds before drafting;
   when it fails, stop and tell the user to install `markdown-to-pdf` and
   confirm `command -v markdown-to-pdf` succeeds.
```

Replacement 3, step 2's opening (lines 37-40). Replace:

```markdown
2. Start from what `.difit/` already holds, then go past it. The guide's
   grouping and file tags, the transcript's threads, `-summary.md`,
   `-test-plan.md`, any `<branch>_explanations.md`, and the current
   `-walkthrough.md` when one is being regenerated are a prepared map of this
```

with:

```markdown
2. Start from what the review directory already holds, then go past it.
   `guide.json`, the review threads, `summary.md`, `test-plan.md`, and the
   current `walkthrough.md` when one is being regenerated are optional
   orientation inputs, and whichever exist are a prepared map of this
```

Replacement 4, step 7's first line (line 64). Replace:

```markdown
7. Write `-walkthrough.md` in the form the plan chose, opening with the
```

with:

```markdown
7. Write the draft in a scratch file outside the repository, then save it with
   `python3 <skill-dir>/scripts/save-artifact.py --comparison <comparison> walkthrough.md <draft-path>`.
   Later steps and passes edit `<reviewDir>/walkthrough.md` in place. Write it in the form the plan chose, opening with the
```

Replacement 5, step 7's do-not-touch sentence (lines 78-79). Replace:

```markdown
   and list the affected threads in step 13. Do not touch
   the transcript, the guides, the reviewed state, or any source file. When a
```

with:

```markdown
   and list the affected explainer threads in step 13. Do not touch the
   review threads, `guide.json`, `guide.md`, `viewed.json`, or any source
   file. When a
```

Replacement 6, the end of step 12 (lines 133-136). Replace:

```markdown
    style check settles, run
    `python3 <skill-dir>/scripts/render-pdf.py <walkthrough-md-path>` so
    `.difit/pdfs/<stem>-walkthrough.pdf` is guaranteed to exist and match the
    final marked `-walkthrough.md`.
```

with:

```markdown
    style check settles, run
    `python3 <skill-dir>/scripts/render-pdf.py --comparison <comparison>` so
    `<reviewDir>/pdfs/<pdfName>` is guaranteed to exist and match the final
    marked `walkthrough.md`.
```

Replacement 7, inside step 13 (lines 140-142). Replace:

```markdown
    and printed pages (from `.difit/pdfs/<stem>-walkthrough.pdf`), its strand count,
    and the summary line of
    `python3 <skill-dir>/scripts/list-changed-units.py <comparison-key>`,
```

with:

```markdown
    and printed pages (from `<reviewDir>/pdfs/<pdfName>`), its strand count,
    and the summary line of
    `python3 <skill-dir>/scripts/list-changed-units.py <comparison>`,
```

Replacement 8, inside step 13 (lines 151-152). Replace:

```markdown
    regeneration moved a section that an existing thread cites, list those
    threads. Then end the response with a table naming the walkthrough and its
```

with:

```markdown
    regeneration moved a section that an existing explainer thread cites,
    list those threads by thread ID. Then end the response with a table naming
    the walkthrough and its
```

Replacement 9, step 13's table row (line 158). Replace:

```markdown
    | <the document's H1 title> | `.difit/<stem>-walkthrough.md` | `.difit/pdfs/<stem>-walkthrough.pdf` |
```

with:

```markdown
    | <the document's H1 title> | `<absolute reviewDir>/walkthrough.md` | `<absolute reviewDir>/pdfs/<pdfName>` |
```

Replacement 10, the first dispatch bullet (line 191). Replace:

```markdown
- the absolute path of `-walkthrough.md`,
```

with:

```markdown
- the absolute path of `<reviewDir>/walkthrough.md`,
```

Then confirm:

```bash
grep -n -i -E 'difit|/diff-review|Initial|PR review|transcript|-guide\.|-walkthrough\.md|<stem>|comparison-key|explanations' agent-skills/public-skills/skills/review-prep/modes/walkthrough.md; echo "grep done"
```

Expected: nothing before `grep done`.

- [ ] **Step 5: Write `contracts/artifacts.md`**

Create `agent-skills/public-skills/skills/review-prep/contracts/artifacts.md`:

````markdown
# The review directory and its artifacts

Every file this skill writes lives in one review directory, outside the
repository, that the review store helper resolves from the repository, the
current branch, and the comparison. This file says how to resolve it, what
each comparison diffs, which files live there, and how each one is written.

Contents:

- [Resolving the review](#resolving-the-review)
- [Comparison semantics](#comparison-semantics)
- [Artifact table](#artifact-table)
- [Writing files](#writing-files)
- [Agent identity](#agent-identity)
- [Thread anchors](#thread-anchors)
- [When a step fails](#when-a-step-fails)

## Resolving the review

1. Take the optional comparison argument: `.`, `working`, `staged`, or a base
   ref. A first argument of `walkthrough`, `guide`, `summary`, or `cleanup`
   names the mode, and the comparison, if any, follows it.
2. Run the helper once:

   ```bash
   python3 <skill-dir>/scripts/review_store.py [--repo <path>] [--comparison <c>] resolve-dir
   ```

   With no comparison, the helper uses the first of `develop`,
   `origin/develop`, `main`, and `origin/main` that exists, and otherwise the
   literal `main`.
3. Use the returned `comparison` explicitly in every later helper call, script
   call, and Git command in the run, and the returned `reviewDir` and
   `pdfName` as the only artifact locations. Never build a review path by
   hand.

Run every command from the repository root, or pass the same `--repo <path>`
to every helper and script call. The directory has this shape, with
`$XDG_STATE_HOME` defaulting to `~/.local/state` when it is unset or not
absolute:

```text
$XDG_STATE_HOME/ava-review/<repo-key>/<branch-key>/<scope-key>/
```

## Comparison semantics

| Comparison | Diff |
| --- | --- |
| `.` | `git diff HEAD` plus untracked files |
| `working` | `git diff` plus untracked files |
| `staged` | `git diff --staged` |
| `<base-ref>` | `git diff <base-ref>...HEAD` |

## Artifact table

| File | Writer | Contract |
| --- | --- | --- |
| `guide.json` | `scripts/save-artifact.py` | [The structured guide](guide.md#the-structured-guide) |
| `guide.md` | `scripts/save-artifact.py`, rendered from `guide.json` by `scripts/render-guide.py` | Never written directly. [The rendered guide](guide.md#the-rendered-guide) |
| `summary.md` | `scripts/save-artifact.py` | One to three lines, each starting with `- `, and nothing else. Each bullet is one high-level sentence, with no file inventories or test steps. |
| `test-plan.md` | `scripts/save-artifact.py` | A numbered list of concrete manual steps with exact paths, clicks, and commands. Commands go in fenced blocks, and literals to copy go in isolated blocks. At least one line starts with a number, a period, and a space. |
| `walkthrough.md` | `scripts/save-artifact.py`, then edited in place by the walkthrough's review passes | [The walkthrough contract](../walkthrough/structure.md). The first non-blank line starts with `# `. |
| `walkthrough-assets/` | The capture tool, into the directory `scripts/save-artifact.py --assets-dir` prints | Linked relatively from `walkthrough.md` as `walkthrough-assets/<name>.png` |
| `pdfs/<pdfName>` | `scripts/render-pdf.py` | `markdown-to-pdf --compact` output, replaced atomically |
| `threads.json` | The helper (`threads create`) | This skill writes `explainer` threads only, per [Explainer threads](explainers.md#explainer-threads) |
| `viewed.json` | The helper (`viewed set`, `viewed refresh`) | [Viewed state](guide.md#viewed-state) |

## Writing files

- Write `guide.json`, `summary.md`, `test-plan.md`, and `walkthrough.md`
  only through `scripts/save-artifact.py`. It resolves the review directory
  itself, creates missing directories with mode `0700`, and writes each file
  atomically with mode `0600`:

  ```bash
  python3 <skill-dir>/scripts/save-artifact.py --comparison <comparison> <artifact> <source-path>
  ```

  Pass `-` as `<source-path>` to read the content from stdin. Keep any
  scratch source file outside the repository.
- Never write `guide.md` directly. `save-artifact.py` refuses it and renders
  it from `guide.json` every time `guide.json` is saved.
- Write threads and viewed state only through the helper's `threads` and
  `viewed` commands. Never edit `threads.json` or `viewed.json` by hand, and
  never delete a lock file.
- Never read or write a dot-prefixed directory under the XDG state root:
  those belong to review viewers.

## Agent identity

- Every message this skill writes uses `authorRole: "agent"` and an `author`
  set to the running agent's own lowercase product name (`claude`, `codex`,
  `gemini`, `cursor`, and so on), or `agent` when the agent cannot tell.
- Never write a message with `authorRole: "human"`, and never edit or delete
  an existing message or thread. The helper offers no edit or delete
  operation.
- Never supply a thread `id` or a `messageId`: the helper generates both.

## Thread anchors

- **`line` and `range`:** anchor on lines that are part of the diff, so every
  viewer can show the thread.
  - `side: "RIGHT"` for added or modified lines, and `side: "LEFT"` only for a
    removed line.
  - `snapshot` holds the exact anchored source lines on that side.
  - `commit` is the full `git rev-parse HEAD` object ID for a base-ref
    comparison, and `null` for `.`, `working`, and `staged`, whose line
    numbers come from the working tree or the index rather than a commit.
- **`file`:** for a concern about a whole file.
- **`diff`:** for a concern about the change as a whole that has no line.

## When a step fails

| Condition | Behavior |
| --- | --- |
| The helper exits 1 (validation, lock timeout, corrupt or newer file) | Stop the step, relay the helper's stderr verbatim, and write nothing further. A lock timeout names the holder PID from the lock file. Never delete a lock file by hand. |
| A file with `version` greater than 1 | Stop and tell the user to reinstall this skill with `npx skills add` to get a newer helper. |
| `guide check-coverage` fails inside `save-artifact.py` | Nothing is written. Fix the guide from the `missing` and `extra` lists and save again. |
| `markdown-to-pdf` is missing | Walkthrough work stops before drafting, with the install remediation. |
| `review-summary.py` finds no `guide.json` | Exit 3. Summary mode offers Prepare. |
````

- [ ] **Step 6: Write `contracts/guide.md`**

Create `agent-skills/public-skills/skills/review-prep/contracts/guide.md`:

````markdown
# Diff guide and viewed state

The guide is a complete, stable partition of the current diff into review
groups. `guide.json` is the only guide file anyone writes, and `guide.md` is
rendered from it. Viewed state lives in `viewed.json`; viewed and remaining
counts are computed from it on demand, never stored in the guide.

Contents:

- [Grouping the diff](#grouping-the-diff)
- [The structured guide](#the-structured-guide)
- [The rendered guide](#the-rendered-guide)
- [Viewed state](#viewed-state)
- [Regenerating the guide](#regenerating-the-guide)
- [Summary and test plan](#summary-and-test-plan)

## Grouping the diff

Every file in the diff appears exactly once in `guide.json`. Group files by
one cohesive concern, and order groups so earlier groups give context for
later ones. Prefer small groups when a natural seam exists, but do not split a
cohesive change merely to reduce its file count.

A group's `n` is its stable identity for the life of the review. Preserve
every existing group's number, and give a genuinely new group the next unused
number. The array order is the review order, which may differ from `n`.

Put generated and non-reviewable files, such as lockfiles, generated types,
and compiled catalogs, in one final group with `kind: "generated"` and the
name `Generated: review not required`. Write no explainer threads for them.

## The structured guide

```json
{
  "version": 1,
  "comparison": "develop",
  "generatedAt": "2026-12-06T12:00:00Z",
  "groups": [
    {
      "n": 1,
      "kind": "bug",
      "ticket": "PP-39",
      "name": "mixed-media child ordering",
      "orient": "One-line orientation for the reviewer.",
      "files": [{ "path": "src/a.ts", "tag": "assigns sibling order at save" }]
    },
    {
      "n": 2,
      "kind": "generated",
      "ticket": null,
      "name": "Generated: review not required",
      "orient": "",
      "files": [{ "path": "pnpm-lock.yaml", "tag": "lockfile" }]
    }
  ]
}
```

- `comparison` equals the resolved comparison; `save-artifact.py` refuses any
  other value.
- `generatedAt` is stamped by `save-artifact.py`, which replaces whatever the
  source holds.
- `kind` is a short label such as `feature`, `bug`, `refactor`, or
  `generated`. `ticket` is a tracker reference or `null`. `orient` is one line,
  or empty.
- Each `path` is an exact repository-relative path, and each `tag` states the
  file's role in at most six words.
- The paths partition the diff exactly. `save-artifact.py` runs the helper's
  `guide check-coverage` on a staged copy and refuses a guide that misses a
  diff file or names one outside the diff, printing the `missing` and `extra`
  lists.

## The rendered guide

`save-artifact.py` writes `guide.md` every time it writes `guide.json`, by
rendering it with `scripts/render-guide.py` and the branch name that
`resolve-dir` returned:

```markdown
# Diff guide: <branch> vs <comparison>

_<file-count> files · <group-count> groups · generated <generatedAt>_

## Group <n>. <name>

_<kind>_ · <ticket>

<orient>

| File | Note |
| --- | --- |
| `<path>` | <tag> |
```

The ` · <ticket>` part is omitted when `ticket` is null, and the orient
paragraph when `orient` is empty. Pipes in table cells are escaped as `\|`.
`guide.md` carries no thread counts or status columns: viewers compute those
live, and any copy would go stale the moment a reviewer or another tool writes
threads or viewed state.

## Viewed state

`viewed.json` holds an entry for each file someone has marked, in one of three
states:

| State | Meaning |
| --- | --- |
| `VIEWED` | Viewed, with the file's content hash at that moment |
| `UNVIEWED` | Explicitly not viewed |
| `DISMISSED` | Viewed earlier, and the file has changed since |

Write it only through the helper:

```bash
python3 <skill-dir>/scripts/review_store.py --comparison <comparison> viewed set <path> VIEWED
python3 <skill-dir>/scripts/review_store.py --comparison <comparison> viewed set <path> UNVIEWED
python3 <skill-dir>/scripts/review_store.py --comparison <comparison> viewed refresh
```

`viewed refresh` moves every `VIEWED` file whose content changed to
`DISMISSED`. A file with no entry is not viewed.

- When the guide is first written for a comparison, so no `guide.json`
  existed before, mark every file in the generated group `VIEWED`, skipping
  any file that already has an entry, so generated files never inflate the
  remaining count.
- Reviewable files are the files outside the generated group. Answer "what is
  viewed?" and "what remains?" from `viewed.json` and the guide at the moment
  someone asks, never from a stored count.

## Regenerating the guide

Guide mode, and Prepare when the diff changed, regenerate the guide the same
way:

1. Re-derive the complete file roster from the diff.
2. Reuse existing groups and their numbers, and append only genuinely new
   groups with the next unused number. Drop a group only when none of its
   files remain in the diff.
3. Save `guide.json` through `save-artifact.py`, which re-renders `guide.md`
   and refuses a guide that does not partition the diff.
4. Run `viewed refresh`, so files changed since they were viewed show as
   `DISMISSED`.

## Summary and test plan

Write `summary.md` and `test-plan.md` for a new review. Rewrite either one
only when the regenerated guide shows its content is stale.

The summary is one to three lines, each a `- ` bullet holding one high-level
sentence about the diff. No file inventories and no test steps.

The test plan is a numbered list of concrete manual steps. Include exact
paths, clicks, and commands. Put commands in fenced code blocks, and literal
text the user must copy in blockquotes or another isolated markdown block.
````

- [ ] **Step 7: Write `contracts/explainers.md`**

Create `agent-skills/public-skills/skills/review-prep/contracts/explainers.md`:

````markdown
# Explainer threads

**Explainer threads cover the code; the walkthrough covers the design.** The
walkthrough explains a change's architecture, its UI and data design, and its
algorithms, and deliberately does not go unit by unit. Explaining each unit is
the explainer threads' job, so every core unit of the diff gets one. This
skill writes them as the author explaining their own diff: never as a
reviewer leaving findings, and never as an engineer answering a comment.

Contents:

- [Coverage](#coverage)
- [Thread shape](#thread-shape)
- [What a thread says](#what-a-thread-says)
- [Non-negotiables](#non-negotiables)
- [Citing the walkthrough](#citing-the-walkthrough)
- [Rounds](#rounds)

## Coverage

1. List the units:

   ```bash
   python3 <skill-dir>/scripts/list-changed-units.py <comparison>
   ```

   A unit is one top-level declaration in one file, with the comment above
   it.
2. Sort each into core or exempt:
   - **Core:** it carries architecture, data flow, a data model or a stored
     shape, UI behavior, a business rule or invariant, or an algorithm, and a
     reader seeing it cold would need something its name, signature, and body
     do not make evident on one read: why it exists, what it guarantees, or
     how it fits.
   - **Exempt:** formatting, a rename with no change in behavior, and a
     declaration whose name and signature say all a reader needs, such as a
     type that restates its fields or aliases another type, a constant whose
     name and value say what it is for, or a small helper. So is everything
     the script leaves out: tests, generated files, and lockfiles. No thread
     is owed on a test, though one may explain a test whose purpose its test
     names do not state. A move with no change gets one thread at its
     destination saying where it came from.
3. Write one thread per core unit, anchored on its declaration line when that
   line is part of the diff, and otherwise on the unit's first changed line,
   since viewers show threads only on lines in the diff. When one explanation
   serves several units that sit next to each other in one file, write one
   `range` thread from the first unit's declaration line to the last one's,
   so it shows beside the code it explains. Units far apart get a thread
   each.
4. Run the lister again with the threads file:

   ```bash
   python3 <skill-dir>/scripts/list-changed-units.py <comparison> --threads <reviewDir>/threads.json
   ```

   It lists the units that no explainer thread's `line` or `range` anchor
   overlaps. Confirm that each unit it still lists is exempt; a core unit
   there is a thread still owed.

Never comment outside the requested diff scope.

## Thread shape

Create the threads in one batch with the helper, from a JSON array in a
scratch file outside the repository:

```bash
python3 <skill-dir>/scripts/review_store.py --comparison <comparison> threads create --input <scratch-file>
```

```json
[
  {
    "anchor": {
      "kind": "line",
      "file": "src/lib/columns.ts",
      "side": "RIGHT",
      "start": 42,
      "end": 42,
      "commit": "194f6de1e0a2b3c4d5e6f7a8b9c0d1e2f3a4b5c6",
      "snapshot": "export function keepColumnId(prior: Column, next: Column) {"
    },
    "category": "explainer",
    "author": "claude",
    "authorRole": "agent",
    "body": "Keeps the earlier column ID only for an unchanged expression, so a chart setting survives a rename on the Query tab."
  }
]
```

Each item carries `category: "explainer"` and no `severity`, an anchor per
[Thread anchors](artifacts.md#thread-anchors), the agent's own `author` and
`authorRole: "agent"` per [Agent identity](artifacts.md#agent-identity), and
the `body`. Never supply `id` or `messageId`.

## What a thread says

A thread states the context the diff does not: why the unit exists, what it
guarantees or assumes, how data moves through it, which domain rule applies,
or why a fallback or integration works that way. Lead with what the unit does
or guarantees. An explainer is the author speaking about their own code, so it
never asks the reviewer a question: when a reason is not recoverable from the
code, leave it out rather than guess. Never narrate the attached lines.

A thread runs as long as a reader new to this code needs to understand the
unit, and no longer. Usually that is two to four sentences. An invariant or an
algorithm may need a worked example, and gets one. An essay never helps: cut
any sentence whose absence would leave the reader concluding the same thing,
per the deletion test in
[How much to explain](../walkthrough/writing.md#how-much-to-explain). Every
thread follows [the prose rules](prose.md): leave out every tell in
[Factual prose](prose.md#factual-prose), and ground each term the reader would
not know. A term the walkthrough's glossary defines may be used without
redefining it, because the reviewer has the walkthrough beside the diff; do
not repeat the same gloss thread after thread.

## Non-negotiables

1. **No em dashes.** Use a comma, a colon, or parentheses, and do not use the
   en dash as a substitute.
2. **Proper casing.** Capitalize the first word of every sentence, and keep
   identifiers, file names, and product names exactly as the code spells
   them.
3. **Identifiers in backticks.** Wrap every identifier, path, and value in
   backticks.
4. **No labels or headers.** No severity labels, no headers, and no emoji
   taxonomy.
5. **No restated code.** Never restate code that is already visible in the
   diff.
6. **One concern per thread.** Anchor it to the lines it is about.

## Citing the walkthrough

**Explainers point into the walkthrough; the walkthrough never points back.**
When a walkthrough section already explains the context of a unit, the thread
cites that section by number and heading instead of repeating it, and adds
only what is specific to the attached lines:

```markdown
Keeps the earlier column ID only for an unchanged expression. Why, with a
worked example: §6.2, "When a user edits and re-runs a query, each result
column keeps its earlier column ID only when the app can prove it is the same
column".
```

Cite a section when it holds what a thread cannot: a worked example, a figure,
or a decision's reasoning. When stating the fact takes fewer words than citing
the section, state it. Most units are not in the walkthrough, by design, and
their threads stand alone; a citation to a section that does not explain the
unit is noise. A heading with no number of its own, such as a pipeline step,
takes its section's number (`§6, "Step 3. _getPriorMatch"`), and a heading
longer than about ten words may be cited by its number and opening words.

When writing a thread shows a walkthrough claim to be wrong or imprecise, and
this run wrote the walkthrough, correct the walkthrough, run
`python3 <skill-dir>/scripts/mark-glossary-terms.py <reviewDir>/walkthrough.md`
and `python3 <skill-dir>/scripts/render-pdf.py --comparison <comparison>`
again, and cite the corrected section. When the walkthrough predates this run,
describe the code as it is, leave the walkthrough alone, and name the
discrepancy in the chat report with an explicit walkthrough request as the way
to regenerate it.

## Rounds

A later Prepare run only appends threads for core units that are still
uncovered. It never replaces, edits, or deletes an earlier thread, and never
replies to one.
````

- [ ] **Step 8: Write `contracts/reporting.md`**

Create `agent-skills/public-skills/skills/review-prep/contracts/reporting.md`:

````markdown
# Reporting

What each mode sends in chat. Every report is raw markdown of at most 30
lines, follows [the prose rules](prose.md), and never pastes JSON, the guide,
or a file table.

## Navigation summary

Prepare ends with the navigation summary, and Summary mode prints only it:

```bash
python3 <skill-dir>/scripts/review-summary.py --comparison <comparison>
```

Send its output as it is, without a fence. Its shape:

```text
┌─ REVIEW · <branch> vs <comparison> ─────────────────────┐
│  <t> threads (<o> open, <a> awaiting agent) · <f> files │
│  <v>/<r> reviewable files viewed                        │
└─────────────────────────────────────────────────────────┘

**GROUP 1: <name>**  *(<orient>)*
  ├─ `<path>`  [<n> threads] · <tag> ✅
  └─ `<path>`  [<n> threads] · <tag> ⚠️

**GENERATED:** <k> files, review not required

→ Review files: <reviewDir>
```

- "Awaiting agent" counts open threads whose last message is human.
- A file's thread count covers threads anchored to it by `line`, `range`, or
  `file`.
- `✅` marks a file viewed with matching content, `⚠️` a file changed since it
  was viewed, and an unviewed file has no mark.
- When the per-file roster would pass 30 lines, the script prints one line per
  group instead: file count, thread count, and viewed count.
- Exit code 3 means no `guide.json` exists for the comparison.

## Prepare report

Send the navigation summary. Then add one line for each of these that
applies:

- the guide was regenerated because the diff changed, so the walkthrough may
  be stale, and an explicit walkthrough request regenerates it;
- open threads are awaiting a response to human comments, which is a separate
  step for whoever responds;
- an explainer thread found a discrepancy in a walkthrough this run did not
  write.

When this run wrote the walkthrough, follow the summary with the walkthrough
report from step 13 of [Walkthrough](../modes/walkthrough.md).

## Guide report

One or two lines: viewed files out of reviewable files, fully viewed groups,
and files changed since they were viewed (`DISMISSED`). Do not paste the guide.

## Cleanup report

Name the `repoBucket` and every removed directory, or say that nothing was
stale.
````

- [ ] **Step 9: Write `modes/prepare.md`**

Create `agent-skills/public-skills/skills/review-prep/modes/prepare.md`:

````markdown
# Prepare

The default mode: prepare the diff for its reviewer, as the diff's author. The
guide goes up first, because a reviewer reads it first. Explainer threads come
after the walkthrough, because they cite its sections.

1. **Resolve the review** per
   [Resolving the review](../contracts/artifacts.md#resolving-the-review).
   Then read whatever already exists in `reviewDir`: `guide.json`, the threads
   (`python3 <skill-dir>/scripts/review_store.py --comparison <comparison> threads list`),
   `summary.md`, `test-plan.md`, and `walkthrough.md`.
2. **Decide what is stale.**
   - The guide is current when `guide.json` exists and
     `python3 <skill-dir>/scripts/review_store.py --comparison <comparison> guide check-coverage <reviewDir>/guide.json`
     passes. A current guide skips step 4, and step 5 then writes only files
     that are absent.
   - Units are uncovered when
     `python3 <skill-dir>/scripts/list-changed-units.py <comparison> --threads <reviewDir>/threads.json`
     lists any core unit, per
     [Coverage](../contracts/explainers.md#coverage).
   - When the guide is current, `walkthrough.md` exists, and no core unit is
     uncovered, the review is current. Rewrite nothing: if
     `<reviewDir>/pdfs/<pdfName>` is missing, render it with
     `python3 <skill-dir>/scripts/render-pdf.py --comparison <comparison>`,
     then send the navigation summary and stop.
3. **Inspect the diff** for the comparison, per
   [Comparison semantics](../contracts/artifacts.md#comparison-semantics).
4. **Write the guide** per
   [Grouping the diff](../contracts/guide.md#grouping-the-diff), saving it
   through `save-artifact.py`, which also writes `guide.md`:

   ```bash
   python3 <skill-dir>/scripts/save-artifact.py --comparison <comparison> guide.json <scratch-file>
   ```

   - Reuse existing groups and their numbers, and append genuinely new groups
     with the next unused number.
   - When no `guide.json` existed before this step, mark every file in the
     generated group `VIEWED` with
     `python3 <skill-dir>/scripts/review_store.py --comparison <comparison> viewed set <path> VIEWED`,
     skipping any file that already has a `viewed.json` entry.
5. **Write the summary and test plan** through `save-artifact.py` when they
   are absent, per
   [Summary and test plan](../contracts/guide.md#summary-and-test-plan). When
   they exist, rewrite either one only when the regenerated guide shows its
   content is stale.
6. **Write the walkthrough when missing.** When `walkthrough.md` does not
   exist, confirm `command -v markdown-to-pdf` succeeds, then run steps 2 to
   12 of [Walkthrough](walkthrough.md), which end by rendering the PDF. When
   it exists, leave it untouched, per
   [When a walkthrough is written](../SKILL.md#when-a-walkthrough-is-written),
   and render `<reviewDir>/pdfs/<pdfName>` only if the PDF is missing. When
   step 4 regenerated the guide because the diff changed, say in one line of
   the report that the walkthrough may be stale and that an explicit
   walkthrough request regenerates it.
7. **Write explainer threads** per
   [Explainer threads](../contracts/explainers.md#explainer-threads),
   appending threads only for core units that are still uncovered.
8. **Report** per [Prepare report](../contracts/reporting.md#prepare-report).

Prepare never edits source files, commits, pushes, or answers human comments.
When the summary shows threads awaiting an agent response, the report says so
in one line, as a separate step for whoever responds.
````

- [ ] **Step 10: Write `modes/guide.md`, `modes/summary.md`, and `modes/cleanup.md`**

Create `agent-skills/public-skills/skills/review-prep/modes/guide.md`:

````markdown
# Guide

Mark or unmark files viewed, regenerate the guide, or report viewed state.
Guide mode never edits source files, commits, writes threads, or touches the
walkthrough.

1. **Resolve the review** per
   [Resolving the review](../contracts/artifacts.md#resolving-the-review).
   When `guide.json` is absent, run [Prepare](prepare.md) steps 3 to 5, and
   skip the walkthrough and explainer threads.
2. **Apply the request** through the helper, per
   [Viewed state](../contracts/guide.md#viewed-state):
   - mark a file viewed:
     `python3 <skill-dir>/scripts/review_store.py --comparison <comparison> viewed set <path> VIEWED`;
   - mark a group viewed: the same command for each file in the group;
   - unmark a file: the same command with `UNVIEWED`.
3. Run `python3 <skill-dir>/scripts/review_store.py --comparison <comparison> viewed refresh`.
4. When `guide check-coverage <reviewDir>/guide.json` fails, regenerate the
   guide per
   [Regenerating the guide](../contracts/guide.md#regenerating-the-guide),
   preserving group numbers.
5. Rewrite `summary.md` or `test-plan.md` only when stale. Never touch the
   walkthrough.
6. **Report** per [Guide report](../contracts/reporting.md#guide-report).
````

Create `agent-skills/public-skills/skills/review-prep/modes/summary.md`:

````markdown
# Summary

Summary mode is explicit-only and read-only.

1. Resolve the review per
   [Resolving the review](../contracts/artifacts.md#resolving-the-review).
2. Run
   `python3 <skill-dir>/scripts/review-summary.py --comparison <comparison>`
   and output only its block, per
   [Navigation summary](../contracts/reporting.md#navigation-summary).
3. Exit code 3 means no review is prepared for the comparison: report that in
   one line and offer Prepare.

Summary mode writes nothing: no artifacts, no `viewed.json`, no threads, and
no source files.
````

Create `agent-skills/public-skills/skills/review-prep/modes/cleanup.md`:

````markdown
# Cleanup

Prune the review directories left by deleted branches in the current
repository's bucket.

1. Run a dry run and read `stale`:

   ```bash
   python3 <skill-dir>/scripts/review_store.py cleanup
   ```

2. When the request was explicit, run
   `python3 <skill-dir>/scripts/review_store.py cleanup --apply` in the same
   turn: the explicit request is the authorization. Add `--include-detached`
   only when the request asks for detached-`HEAD` directories.
3. **Report** per [Cleanup report](../contracts/reporting.md#cleanup-report).

Cleanup acts only inside the current repository's bucket, through the helper,
which always skips dot-prefixed viewer-private directories. A stale branch
directory is never renamed to the current branch: the helper keys each
directory by a hash of its branch name and has no rename.
````

- [ ] **Step 11: Write the full `SKILL.md`**

Replace the whole of `agent-skills/public-skills/skills/review-prep/SKILL.md` with:

````markdown
---
name: review-prep
description: Use when preparing a branch or working-tree diff for code review, including writing the diff guide, summary, manual test plan, explainer threads, or an as-built walkthrough with a compact PDF, managing the guide and viewed files, reprinting the review summary, or pruning review state left by deleted branches. Writes only tool-agnostic review files under the XDG state directory.
---

# Review Prep

Prepare a diff for review as its author. This skill writes the review files a
reviewer reads before and beside the code: the diff guide, a summary, a manual
test plan, an as-built walkthrough with its PDF, and one explainer thread per
core unit. Every file lives in the review directory that
`scripts/review_store.py` resolves under the XDG state directory, never in the
repository.

This skill never edits source files, commits, pushes, merges, answers or
resolves human comments, or writes `finding` threads.

## Prerequisites

Resolve paths such as `scripts/...` relative to this skill's directory,
written below as `<skill-dir>`.

| Need | Required | Check |
| --- | --- | --- |
| Every mode | `python3` 3.10 or later, and `git` | `python3 --version` and `git --version` |
| Walkthrough mode, and Prepare when the walkthrough or its PDF is missing | `markdown-to-pdf` on `PATH` | `command -v markdown-to-pdf` |
| Walkthrough captures | Browser automation, optional | None |

When a required tool is missing, stop before writing anything and give the
exact remediation: install Python 3.10 or later, or install `markdown-to-pdf`
and confirm `command -v markdown-to-pdf` succeeds. POSIX only (macOS and
Linux).

## Select a mode

| Request or state | Mode |
| --- | --- |
| Explicit cleanup request | Cleanup |
| Explicit summary reprint | Summary |
| Explicit walkthrough request, including `walkthrough` as the first argument | Walkthrough |
| Mark or unmark files or groups viewed, regenerate the guide, or report viewed state | Guide |
| Anything else | Prepare |

The optional comparison argument is `.`, `working`, `staged`, or a base ref. A
first argument of `walkthrough`, `guide`, `summary`, or `cleanup` names the
mode, and the comparison, if any, follows it: `walkthrough` uses the default
comparison, and `walkthrough main` compares against `main`.

## Read the files for the mode

Once the mode is selected, read every file in its row, in full, before acting.
A file points to another's rules rather than repeating them, so a skipped file
is a skipped rule. A link to a file outside the row, such as a review pass's
file, names a rule another phase applies: follow it when a step tells you to
read that file, not before.

| Mode | Read |
| --- | --- |
| Prepare | [`modes/prepare.md`](modes/prepare.md), [`contracts/artifacts.md`](contracts/artifacts.md), [`contracts/guide.md`](contracts/guide.md), [`contracts/explainers.md`](contracts/explainers.md), [`contracts/reporting.md`](contracts/reporting.md), [`contracts/prose.md`](contracts/prose.md), and [`modes/walkthrough.md`](modes/walkthrough.md) when no walkthrough exists |
| Walkthrough | [`modes/walkthrough.md`](modes/walkthrough.md), which names the `walkthrough/` files each step reads, [`contracts/artifacts.md`](contracts/artifacts.md), and [`contracts/reporting.md`](contracts/reporting.md) |
| Guide | [`modes/guide.md`](modes/guide.md), [`contracts/artifacts.md`](contracts/artifacts.md), [`contracts/guide.md`](contracts/guide.md), [`contracts/reporting.md`](contracts/reporting.md) |
| Summary | [`modes/summary.md`](modes/summary.md), [`contracts/artifacts.md`](contracts/artifacts.md), [`contracts/reporting.md`](contracts/reporting.md) |
| Cleanup | [`modes/cleanup.md`](modes/cleanup.md), [`contracts/reporting.md`](contracts/reporting.md) |

```text
SKILL.md        mode selection, prerequisites, when a walkthrough is written
modes/          one procedure per mode
contracts/      the review directory and its files, the guide and viewed
                state, explainer threads, chat reports, and the prose rules
                every artifact follows
walkthrough/    the walkthrough's contract, one file per part, and one file
                per review pass for the subagent that runs it
references/     a worked pipeline explanation and worked screenshot examples
scripts/        the review store helper, the artifact writer, the guide
                renderer, the summary printer, the PDF renderer, the
                changed-unit lister, the blast radius counter, and the
                glossary marker, each with its tests in scripts/tests/
```

## When a walkthrough is written

A walkthrough is written by default, once, and changed only on request:

- **No walkthrough yet:** Prepare writes one, after the guide, summary, and
  test plan, by running steps 2 to 12 of
  [Walkthrough](modes/walkthrough.md). Guide, Summary, and Cleanup never
  write one.
- **A walkthrough exists:** only Walkthrough mode changes it, and Walkthrough
  mode is selected only by an explicit request. No other mode regenerates or
  edits it, even after a code change has made it stale, because producing one
  costs more than every other artifact combined. When a code change makes it
  stale, say so in one line of the chat report, and name an explicit
  walkthrough request as the way to regenerate it.
````

- [ ] **Step 12: Run the review skills suite to verify everything passes**

Run: `bash agent-skills/tests/review-skills/run-tests.sh`

Expected: `✅ All review skills suites passed.` If the self-containment test reports a link or anchor, fix the named file and line (each heading the walkthrough files link to keeps its exact legacy text: "Writing for a reader new to this code", "Factual prose", "Review passes", "Applying the clarity pass", and "When a walkthrough is written"). If the coupling test reports a token, remove it from the named file.

- [ ] **Step 13: Confirm the verbatim carries and the untouched legacy skill**

Run:

```bash
SRC=agent-skills/public-skills/skills/diff-review
DEST=agent-skills/public-skills/skills/review-prep
for f in background-context code-and-citations glossary manual-testing pass-background pass-clarity purpose writing; do cmp "$SRC/walkthrough/$f.md" "$DEST/walkthrough/$f.md" || echo "DIFF $f"; done
cmp "$SRC/references/pipeline-explanation.md" "$DEST/references/pipeline-explanation.md" && \
cmp "$SRC/references/screenshot-examples.md" "$DEST/references/screenshot-examples.md" && \
for png in "$SRC"/references/screenshot-examples/*.png; do cmp "$png" "$DEST/references/screenshot-examples/$(basename "$png")"; done && \
git diff --stat 1fcb092d4c3a7a7357b5e6d9fe53d23001f0992d -- "$SRC" && echo "verbatim carries OK"
```

Expected: no `DIFF` lines, and `verbatim carries OK` with an empty `git diff --stat` before it.

- [ ] **Step 14: Commit**

```bash
git add agent-skills/public-skills/skills/review-prep
git commit -m "feat(review-prep): add the review-prep modes, contracts, and walkthrough guide" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 15: `get-pr-info.py` for review-critique

help-me-pick: implement L2 (hours=0.5 cause=known material=familiar stakes=published verified=yes)

**Files:**
- Create: `agent-skills/public-skills/skills/review-critique/scripts/tests/__init__.py` (empty)
- Create: `agent-skills/public-skills/skills/review-critique/scripts/tests/test_get_pr_info.py`
- Create: `agent-skills/public-skills/skills/review-critique/scripts/get-pr-info.py` (copied from legacy, mode `100755`; the REST `User-Agent` is the only change)

- [ ] **Step 1: Write the failing tests**

Create the empty `agent-skills/public-skills/skills/review-critique/scripts/tests/__init__.py`, then `agent-skills/public-skills/skills/review-critique/scripts/tests/test_get_pr_info.py`:

```python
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
        self.assertEqual(run.call_args.args[0], ["gh", "pr", "view", "7", "--json", get_pr_info.GH_FIELDS])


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
        with mock.patch.object(get_pr_info.urllib.request, "urlopen", return_value=FakeResponse(REST_PAYLOAD)):
            self.assertEqual(get_pr_info.via_api("7", "origin"), {**NORMALIZED, "source": "api"})

    def test_every_request_is_a_bodyless_get_with_the_skill_user_agent(self) -> None:
        with mock.patch.object(get_pr_info.urllib.request, "urlopen", return_value=FakeResponse(REST_PAYLOAD)) as urlopen:
            get_pr_info.via_api("7", "origin")
        for call in urlopen.call_args_list:
            request = call.args[0]
            self.assertEqual(request.get_method(), "GET")
            self.assertIsNone(request.data)
            self.assertEqual(request.get_header("User-agent"), "review-critique-skill")
            self.assertTrue(request.full_url.endswith("/repos/acme/app/pulls/7"))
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
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `cd agent-skills/public-skills/skills/review-critique/scripts && PYTHONDONTWRITEBYTECODE=1 python3 -m unittest discover -s tests -t . -v; cd -`

Expected: FAIL (error) with `FileNotFoundError` for `get-pr-info.py`.

- [ ] **Step 3: Copy the script and confirm only the User-Agent test fails**

Run:

```bash
cp -p agent-skills/public-skills/skills/diff-review/scripts/get-pr-info.py agent-skills/public-skills/skills/review-critique/scripts/get-pr-info.py && \
(cd agent-skills/public-skills/skills/review-critique/scripts && PYTHONDONTWRITEBYTECODE=1 python3 -m unittest discover -s tests -t .)
```

Expected: exactly one FAIL, `test_every_request_is_a_bodyless_get_with_the_skill_user_agent`, with `'diff-review-skill' != 'review-critique-skill'`.

- [ ] **Step 4: Change the User-Agent**

In `agent-skills/public-skills/skills/review-critique/scripts/get-pr-info.py`, replace:

```python
    req.add_header("User-Agent", "diff-review-skill")
```

with:

```python
    req.add_header("User-Agent", "review-critique-skill")
```

Then confirm it is the only difference:

```bash
diff agent-skills/public-skills/skills/diff-review/scripts/get-pr-info.py agent-skills/public-skills/skills/review-critique/scripts/get-pr-info.py
```

Expected: one changed line, `diff-review-skill` to `review-critique-skill`.

- [ ] **Step 5: Run the tests to verify they pass**

Run: `bash agent-skills/tests/review-skills/run-tests.sh`

Expected: `✅ All review skills suites passed.`, with review-critique's script suite now running.

- [ ] **Step 6: Commit**

```bash
git add agent-skills/public-skills/skills/review-critique/scripts/get-pr-info.py agent-skills/public-skills/skills/review-critique/scripts/tests
git commit -m "feat(review-critique): read pull request metadata with get-pr-info.py" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 16: review-critique instructions: SKILL.md, findings contract, and reviewer voice

help-me-pick: implement L2 (hours=1 cause=known material=familiar stakes=published verified=yes)

**Files:**
- Modify: `agent-skills/public-skills/skills/review-critique/SKILL.md` (full body)
- Create: `agent-skills/public-skills/skills/review-critique/contracts/findings.md`
- Create: `agent-skills/public-skills/skills/review-critique/references/review-comment-style.md` (copied from legacy, then adapted)

The self-containment test is the failing test: once `SKILL.md` links the new files, it fails until they exist.

- [ ] **Step 1: Write the full `SKILL.md`**

Replace the whole of `agent-skills/public-skills/skills/review-critique/SKILL.md` with:

````markdown
---
name: review-critique
description: Use when asked to critique a pull request or a local diff as the reviewer, reading the change against the project's own rules and recording each finding, with a severity, as a local review thread. Never edits the code and never posts to the forge.
---

# Review Critique

Critique a pull request or a local diff as its reviewer. Each finding becomes a
local `finding` thread, with a severity, in the review directory that
`scripts/review_store.py` resolves under the XDG state directory, and the
critique ends with a short chat report. It writes nothing else: no guide,
summary, test plan, or walkthrough.

This skill never edits, commits, pushes, or merges the reviewed code. It never
writes `explainer` threads, guide files, or walkthroughs. It never posts to the
forge: no pull request comments, reviews, or reactions, and no API write of any
kind.

## Prerequisites

Resolve paths such as `scripts/...` relative to this skill's directory,
written below as `<skill-dir>`.

| Need | Required | Optional |
| --- | --- | --- |
| Every critique | `python3` 3.10 or later, and `git` | None |
| A pull request target | `git` access to `origin` | `gh`. Without it, `scripts/get-pr-info.py` falls back to the GitHub REST API, and a private repository then needs `GITHUB_TOKEN` or `GH_TOKEN`. |

When a required tool is missing, stop before writing anything and give the
exact remediation. POSIX only (macOS and Linux).

Before writing any finding, read [Finding threads](contracts/findings.md),
[the prose rules](contracts/prose.md), and
[the reviewer voice](references/review-comment-style.md) in full.

## Targets

| Request | Target | Comparison |
| --- | --- | --- |
| A pull request number or URL | The pull request head in a review worktree | `origin/<baseRefName>` |
| A local diff, with or without a comparison argument | The current worktree | The argument, or the helper's default |

The comparison argument is `.`, `working`, `staged`, or a base ref:

| Comparison | Diff |
| --- | --- |
| `.` | `git diff HEAD` plus untracked files |
| `working` | `git diff` plus untracked files |
| `staged` | `git diff --staged` |
| `<base-ref>` | `git diff <base-ref>...HEAD` |

## Workflow

1. **Pull request target only:**
   1. Read the title, body, `baseRefName`, and `headRefName` before fetching
      code:

      ```bash
      python3 <skill-dir>/scripts/get-pr-info.py <number>
      ```

   2. Run `git fetch origin pull/<number>/head`. Follow the user's documented
      worktree convention when one exists.
   3. Otherwise, when the branch `review/pr-<number>` does not exist, run
      `git worktree add <parent-of-repo-root>/<repo-dir-name>-review-pr-<number> -b review/pr-<number> FETCH_HEAD`.
      When it exists with a clean worktree, fast-forward it with
      `git -C <worktree> merge --ff-only FETCH_HEAD`. When it exists and
      cannot fast-forward, or its worktree is dirty, stop and report the
      branch and worktree state. Never reset or force-move a branch.
   4. Run `git fetch origin <baseRefName>`. The comparison is
      `origin/<baseRefName>`, and every helper call passes `--repo <worktree>`.
   5. Leave the worktree and branch in place after the review, and report
      their path and name. Deleting the branch later lets its review directory
      be pruned as stale.
2. **Resolve the review** once:

   ```bash
   python3 <skill-dir>/scripts/review_store.py [--repo <path>] [--comparison <c>] resolve-dir
   ```

   With no comparison, the helper uses the first of `develop`,
   `origin/develop`, `main`, and `origin/main` that exists, else `main`. Use
   the returned `comparison` and `reviewDir` in every later call, and never
   build a review path by hand.
3. **Load the review rules:** the target repository's project instructions,
   contributing guidance, lint configuration, and any code-review skills that
   apply. This skill defines the workflow, not the project's rules. Also read
   [the reviewer voice](references/review-comment-style.md), and the personal
   override at
   `${XDG_CONFIG_HOME:-$HOME/.config}/ava-review/review-comment-style.md` when
   it exists. When `XDG_CONFIG_HOME` is set but not absolute, use
   `$HOME/.config`. The override wins on any conflict.
4. **Read the full diff** for the comparison, and the code it calls into.
   Check correctness, edge cases, architecture, data modeling, documented
   conventions, and useful nits.
5. **Dedupe** against existing findings, per
   [Dedupe](contracts/findings.md#dedupe).
6. **Create** the remaining findings in one batch, per
   [Finding threads](contracts/findings.md):

   ```bash
   python3 <skill-dir>/scripts/review_store.py --comparison <comparison> threads create --input <scratch-file>
   ```

7. **Report** per [Critique report](contracts/findings.md#critique-report).

## When a step fails

| Condition | Behavior |
| --- | --- |
| The helper exits 1 (validation, lock timeout, corrupt or newer file) | Stop, relay the helper's stderr verbatim, and write nothing further. Never delete a lock file by hand. |
| A file with `version` greater than 1 | Stop and tell the user to reinstall this skill with `npx skills add` to get a newer helper. |
| `gh` is missing for a pull request target | `scripts/get-pr-info.py` uses the REST fallback. A private repository without `GITHUB_TOKEN` or `GH_TOKEN` stops with the token remediation. |
| `review/pr-<number>` exists and cannot fast-forward | Stop and report the branch and worktree state. |
````

- [ ] **Step 2: Run the self-containment test to verify it fails**

Run: `PYTHONDONTWRITEBYTECODE=1 python3 -m unittest discover -s agent-skills/tests/review-skills -p 'test_skill_self_containment.py'`

Expected: FAIL with `contracts/findings.md: target does not exist` and `references/review-comment-style.md: target does not exist` for `review-critique/SKILL.md`.

- [ ] **Step 3: Write `contracts/findings.md`**

Create `agent-skills/public-skills/skills/review-critique/contracts/findings.md`:

````markdown
# Finding threads

Each finding is one local review thread with `category: "finding"`, a
severity, and a body in the reviewer voice, written so a person can paste it
into a forge review unchanged.

Contents:

- [Thread shape](#thread-shape)
- [Severity](#severity)
- [Thread anchors](#thread-anchors)
- [Body by kind](#body-by-kind)
- [Dedupe](#dedupe)
- [Critique report](#critique-report)

## Thread shape

Create findings with `threads create --input <scratch-file>`, from a JSON
array in a scratch file outside the repository. Each item has this shape:

```json
{
  "anchor": {
    "kind": "range",
    "file": "src/lib/parser.ts",
    "side": "RIGHT",
    "start": 42,
    "end": 48,
    "commit": "194f6de1e0a2b3c4d5e6f7a8b9c0d1e2f3a4b5c6",
    "snapshot": "export function parseRow(input: string) {\n  return input.trim();\n}"
  },
  "category": "finding",
  "severity": "high",
  "author": "claude",
  "authorRole": "agent",
  "body": "`parseRow` trusts the length prefix, so a crafted row allocates unbounded memory. Cap it at 64 KiB and reject longer rows with a parse error."
}
```

- `author` is the running agent's own lowercase product name (`claude`,
  `codex`, `gemini`, `cursor`, and so on), or `agent` when the agent cannot
  tell. `authorRole` is always `"agent"`.
- Never supply `id` or `messageId`: the helper generates both. Never write a
  message with `authorRole: "human"`, and never edit or delete an existing
  message or thread.
- One concern per thread.

## Severity

Every finding carries a non-null `severity` from this rubric:

| Severity | Use when |
| --- | --- |
| `critical` | Data loss or corruption, a security exposure, a crash or outage on a common path, or an irreversible migration error |
| `high` | Incorrect behavior that users or callers will hit under normal use, or a missing guard on a risky path |
| `medium` | A bug limited to an edge case, a missing test for risky logic, or an architecture or data-model concern with a concrete cost |
| `low` | A maintainability issue, an undocumented convention, or a minor performance cost |
| `nit` | A correction only: naming, a typo, or formatting the tooling misses |

Severity lives only in the `severity` field. The body never repeats it as a
label, which keeps the reviewer voice's "no severity labels" rule.

## Thread anchors

- **`line` and `range`:** anchor on lines that are part of the diff, so every
  viewer can show the thread.
  - `side: "RIGHT"` for added or modified lines, and `side: "LEFT"` only for a
    removed line.
  - `snapshot` holds the exact anchored source lines on that side.
  - `commit` is the full `git rev-parse HEAD` object ID for a base-ref
    comparison, and `null` for `.`, `working`, and `staged`.
- **`file`:** for a concern about a whole file.
- **`diff`:** for a concern about the change as a whole that has no line.

## Body by kind

Each body is paste-ready GitHub text in
[the reviewer voice](../references/review-comment-style.md), and follows
[the prose rules](prose.md):

- a nit states the correction only;
- a documented rule violation states the fix and cites the rule;
- an undocumented convention is named without presenting it as a rule;
- a bug states the failure condition and a concrete fix;
- an architecture or data-model concern uses concise bullets.

Findings never cite a walkthrough, guide, or any other file in the review
directory, because they are written to be pasted where those files do not
exist.

## Dedupe

Before creating findings, list the existing ones:

```bash
python3 <skill-dir>/scripts/review_store.py --comparison <comparison> threads list --category finding
```

Drop any candidate that an existing finding thread, open or resolved, already
raises:

- the same file, with overlapping lines and the same problem; or
- a `diff` or `file` anchor with the same problem.

Never reopen, reply to, or edit an existing thread. Count the dropped
candidates for the report.

## Critique report

At most 30 lines of raw markdown, without a fence:

```text
Critique · <branch, or PR #<n>> vs <comparison>
<n> findings: <c> critical · <h> high · <m> medium · <l> low · <k> nit (<s> skipped as duplicates)
- `<path>:<line>` · <severity> · <one-line claim>
→ Review files: <reviewDir>
```

A pull request critique also names the review worktree path and branch. With
more than 20 findings, list the critical and high findings and summarize the
rest as counts.
````

- [ ] **Step 4: Copy and adapt the reviewer voice**

Run:

```bash
mkdir -p agent-skills/public-skills/skills/review-critique/references && \
cp agent-skills/public-skills/skills/diff-review/references/review-comment-style.md agent-skills/public-skills/skills/review-critique/references/review-comment-style.md
```

Make exactly these four edits in the copy; every other byte stays.

Edit 1 (lines 7-10), the link to the reply voice becomes plain text. Replace:

```markdown
This is not the file for replying to a review. When you are the engineer
answering a reviewer's comment, follow
[`reply-style.md`](reply-style.md) instead. The two voices are different: a
reviewer opens a topic, an engineer closes one.
```

with:

```markdown
This is not the file for replying to a review. When you are the engineer
answering a reviewer's comment, follow the engineer's reply voice instead.
The two voices are different: a reviewer opens a topic, an engineer closes
one.
```

Edit 2 (lines 12-15), remove the explainer paragraph. Delete these four lines and the blank line after them:

```markdown
Explainer threads on your own diff are not findings: they have no ask and no
verdict. Write them per
[Explainer threads](../contracts/transcript.md#explainer-threads), and of this
file apply only the [Non-negotiables](#non-negotiables).
```

Edit 3 (lines 17-18), the override moves to XDG config. Replace:

```markdown
A personal override may exist at `~/.diff-review/review-comment-style.md`.
When it does, read it and let it win on any conflict with this file.
```

with:

```markdown
A personal override may exist at
`${XDG_CONFIG_HOME:-$HOME/.config}/ava-review/review-comment-style.md`, using
`$HOME/.config` when `XDG_CONFIG_HOME` is set but not absolute. When it does,
read it and let it win on any conflict with this file.
```

Edit 4, non-negotiable 4 gains one sentence. Replace:

```markdown
4. **No severity labels, no headers, no emoji taxonomy.** No "🔴 Critical", no
   "Nit:" prefix as a template. If something is minor, say so in words: "Minor
   nit to remove a straggling console log".
```

with:

```markdown
4. **No severity labels, no headers, no emoji taxonomy.** No "🔴 Critical", no
   "Nit:" prefix as a template. If something is minor, say so in words: "Minor
   nit to remove a straggling console log". Severity belongs in the thread's
   `severity` field, never in the body.
```

Before Edit 4, confirm the legacy text of item 4 matches by running `grep -n -A2 '^4\. \*\*No severity labels' agent-skills/public-skills/skills/review-critique/references/review-comment-style.md`; if its line breaks differ, keep the legacy wording and line breaks and append only the new sentence at the end of the item.

- [ ] **Step 5: Run the review skills suite to verify it passes**

Run:

```bash
bash agent-skills/tests/review-skills/run-tests.sh && \
grep -n -i -E 'reply-style|transcript|diff-review|explainer' agent-skills/public-skills/skills/review-critique/references/review-comment-style.md; echo "grep done"
```

Expected: `✅ All review skills suites passed.`, then nothing before `grep done`.

- [ ] **Step 6: Commit**

```bash
git add agent-skills/public-skills/skills/review-critique
git commit -m "feat(review-critique): add the critique workflow, findings contract, and reviewer voice" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 17: review-respond instructions: SKILL.md, threads and Git policy contracts, and reply voice

help-me-pick: implement L2 (hours=1 cause=known material=familiar stakes=published verified=yes)

**Files:**
- Modify: `agent-skills/public-skills/skills/review-respond/SKILL.md` (full body)
- Create: `agent-skills/public-skills/skills/review-respond/contracts/threads.md`
- Create: `agent-skills/public-skills/skills/review-respond/contracts/git-policy.md`
- Create: `agent-skills/public-skills/skills/review-respond/references/reply-style.md` (copied from legacy, then adapted)

`review-respond` has no scripts of its own beyond the vendored helper: its behavior is procedure in markdown, and the helper's behavior is covered by the canonical suite and the drift test. The self-containment test is the failing test.

- [ ] **Step 1: Write the full `SKILL.md`**

Replace the whole of `agent-skills/public-skills/skills/review-respond/SKILL.md` with:

````markdown
---
name: review-respond
description: Use when answering open human comments on local review threads as the engineer, including answering questions, applying requested fixes under the comparison's commit policy, replying on each thread, updating thread state, and refreshing viewed files.
---

# Review Respond

Answer open human comments on local review threads as the engineer whose diff
is under review. Every thread lives in the review directory that
`scripts/review_store.py` resolves under the XDG state directory. This skill
answers questions, applies requested fixes under the comparison's commit
policy, replies on every thread it handles, and refreshes viewed files after a
code change.

This skill never creates threads of any category, and never writes guide
files, summaries, test plans, or walkthroughs. It never posts to the forge,
and it never acts on threads outside the open-human set.

## Prerequisites

Resolve paths such as `scripts/...` relative to this skill's directory,
written below as `<skill-dir>`. It needs `python3` 3.10 or later and `git`.
When either is missing, stop before writing anything and give the exact
remediation. POSIX only (macOS and Linux).

Before replying, read [Threads](contracts/threads.md),
[Git policy](contracts/git-policy.md), [the prose rules](contracts/prose.md),
and [the reply voice](references/reply-style.md) in full.

## Workflow

1. **Resolve the review** once:

   ```bash
   python3 <skill-dir>/scripts/review_store.py [--repo <path>] [--comparison <c>] resolve-dir
   ```

   The comparison is `.`, `working`, `staged`, or a base ref. With none, the
   helper uses the first of `develop`, `origin/develop`, `main`, and
   `origin/main` that exists, else `main`. Use the returned `comparison` and
   `reviewDir` in every later call, and never build a review path by hand.
2. **Discover** the threads to handle, per
   [Discovery](contracts/threads.md#discovery).
3. **Read each thread in full**, per
   [Reading a thread](contracts/threads.md#reading-a-thread).
4. **Classify** each thread, per
   [Classification](contracts/threads.md#classification). Never edit code for
   a question alone.
5. **Fix** the change requests under [Git policy](contracts/git-policy.md).
6. **Reply on every handled thread**, per
   [Replies](contracts/threads.md#replies).
7. **Set thread state**, per [Thread state](contracts/threads.md#thread-state).
8. **After any code change,** run
   `python3 <skill-dir>/scripts/review_store.py --comparison <comparison> viewed refresh`.
   When `<reviewDir>/guide.json` exists, also run
   `python3 <skill-dir>/scripts/review_store.py --comparison <comparison> guide check-coverage <reviewDir>/guide.json`.
   Report drift, but never write `guide.json`, `guide.md`, `summary.md`,
   `test-plan.md`, or the walkthrough.
9. **Report** per [Respond report](contracts/threads.md#respond-report).

## When a step fails

| Condition | Behavior |
| --- | --- |
| The helper exits 1 (validation, lock timeout, corrupt or newer file) | Stop, relay the helper's stderr verbatim, and write nothing further. Never delete a lock file by hand. |
| A file with `version` greater than 1 | Stop and tell the user to reinstall this skill with `npx skills add` to get a newer helper. |
| The project's checks fail on a base-ref comparison | Commit nothing. The edits stay unstaged, and the reply and the report state the failure. |
| A needed path already had uncommitted changes | Edit it, but never auto-commit or auto-stage it. The reply and the report say so. |
````

- [ ] **Step 2: Run the self-containment test to verify it fails**

Run: `PYTHONDONTWRITEBYTECODE=1 python3 -m unittest discover -s agent-skills/tests/review-skills -p 'test_skill_self_containment.py'`

Expected: FAIL with `target does not exist` for `contracts/threads.md`, `contracts/git-policy.md`, and `references/reply-style.md` in `review-respond/SKILL.md`.

- [ ] **Step 3: Write `contracts/threads.md`**

Create `agent-skills/public-skills/skills/review-respond/contracts/threads.md`:

````markdown
# Threads

How this skill finds, reads, classifies, answers, and settles open human
comments, and what it reports.

Contents:

- [Discovery](#discovery)
- [Reading a thread](#reading-a-thread)
- [Classification](#classification)
- [Replies](#replies)
- [Thread state](#thread-state)
- [Agent identity](#agent-identity)
- [Respond report](#respond-report)

## Discovery

```bash
python3 <skill-dir>/scripts/review_store.py --comparison <comparison> threads list --open-human
```

These threads are open and their last message is human, in any category, so
they include human replies on agent findings and explainers. When the prompt
names thread IDs, as a viewer may paste them, handle only those. A named ID
outside the open-human set is reported, not handled.

## Reading a thread

Read every message, the anchor, and the code at the anchor. A `line` or
`range` anchor names its file, side, and lines; a `file` anchor names a whole
file; a `diff` anchor names the change as a whole. For an `outdated` thread,
locate the code by its `snapshot`. When the code cannot be found, the reply
asks the human to re-anchor or clarify.

## Classification

Classify each thread as a question, a change request, both, or an instruction
about the thread itself, such as a request to resolve it or an
acknowledgement that needs no change. Never edit code for a question alone.

## Replies

Reply on every handled thread, from a body on stdin:

```bash
python3 <skill-dir>/scripts/review_store.py --comparison <comparison> threads reply <thread-id> --author <agent> --role agent --stdin
```

Write each reply in [the reply voice](../references/reply-style.md), and read
the personal override at
`${XDG_CONFIG_HOME:-$HOME/.config}/ava-review/reply-style.md` when it exists,
using `$HOME/.config` when `XDG_CONFIG_HOME` is set but not absolute. The
override wins on any conflict. Every reply follows
[the prose rules](prose.md).

- A question always gets an answer.
- A completed change request gets at least `Done.`, plus only what the
  reviewer cannot get from their own request and the diff: a decision their
  request left open, a deviation or refusal, a verification result, or a
  consequence they did not ask about.
- A declined request gets the reason.
- Never restate the reviewer's own ask, rationale already written into the
  code or a rule, where in the file the change landed, or code visible in the
  diff. Past one point, use bullets, one line each.

The reply is mandatory, even for a finished change: without an agent reply
the thread's last message stays human, and the thread stays in the
open-human queue forever. Inspect `git status` before writing replies, per
[Git policy](git-policy.md).

## Thread state

- Threads stay `open` after the agent's reply. With the reply as the last
  message, the thread leaves the agent's queue but stays visible for the
  human to verify and resolve.
- Run
  `python3 <skill-dir>/scripts/review_store.py --comparison <comparison> threads set-state <thread-id> resolved`
  only when the caller, or that thread's latest human message, explicitly
  asks for it to be resolved or closed.
- Never reopen a resolved thread, and never change `outdated`.

This default matters because the open-human list ignores resolved threads: if
the agent resolved threads itself, a human follow-up on an agent-resolved
thread would never reach the agent.

## Agent identity

- Every reply uses `--role agent` and an `--author` set to the running
  agent's own lowercase product name (`claude`, `codex`, `gemini`, `cursor`,
  and so on), or `agent` when the agent cannot tell.
- Never write a message with the `human` role, and never edit or delete an
  existing message or thread. Never supply a `--message-id`: the helper
  generates it.

## Respond report

- **One question, no code change:** when exactly one thread was handled and
  it was a question with no code change, the chat response is that reply's
  body and nothing else.
- **Otherwise,** at most 30 lines of raw markdown, without a fence:

```text
Respond · <branch> vs <comparison>
Addressed <n> · Still awaiting agent <m> · Resolved <k>
Commits: <short-sha> <subject>  |  none: edits left unstaged  |  staged, not committed
Viewed: <d> files moved to changed-since-viewed
Guide: matches the diff  |  out of date (<x> missing, <y> extra): regenerate it before the next review pass
→ Review files: <reviewDir>
```

Name any requested ID that was outside the open-human set, any path left
uncommitted because it already had changes, and any check that failed.
````

- [ ] **Step 4: Write `contracts/git-policy.md`**

Create `agent-skills/public-skills/skills/review-respond/contracts/git-policy.md`:

````markdown
# Git policy

How a round of fixes reaches Git, so the result stays visible to the
comparison under review. Apply the first rule that fits.

1. **Explicit instructions first.** An instruction from the user, or from the
   host's project or user instruction files, that sets or restricts commit
   behavior wins. A rule such as "never commit on `main`" counts as one.
2. **Otherwise, use the comparison's default:**

   | Comparison | Default |
   | --- | --- |
   | `<base-ref>` | Run the project's relevant checks, then create one focused local commit for the round, following the repository's commit message convention when it documents one |
   | `.` or `working` | Leave the edits unstaged, with new files untracked |
   | `staged` | `git add` every file the round modified or created. `git add -N` is not enough. Do not commit. |

3. **Touch only this round's files.** Record `git status --porcelain` before
   the first edit, and commit or stage only the paths this round changed. A
   path that already carried uncommitted changes before the round is edited
   but never auto-committed or auto-staged; the reply and the report say so.
4. **When checks fail** on a base-ref comparison and the agent cannot fix
   them, nothing is committed. The edits stay unstaged, and the reply and the
   report state the failure.
5. **Check before replying.** Inspect `git status` before writing replies.
6. **Hard boundaries.** Never push, merge, rebase onto a remote, or post or
   change anything on the forge.
````

- [ ] **Step 5: Copy and adapt the reply voice**

Run:

```bash
mkdir -p agent-skills/public-skills/skills/review-respond/references && \
cp agent-skills/public-skills/skills/diff-review/references/reply-style.md agent-skills/public-skills/skills/review-respond/references/reply-style.md
```

Make exactly these three edits in the copy; every other byte stays.

Edit 1 (lines 3-4). Replace:

```markdown
How to write a reply **as the engineer** answering a reviewer's comment on
your own diff. This is the Continue-mode voice.
```

with:

```markdown
How to write a reply **as the engineer** answering a reviewer's comment on
your own diff. This is this skill's reply voice.
```

Edit 2 (lines 6-9), the link to the reviewer voice becomes plain text. Replace:

```markdown
This is not the file for reviewing someone else's code. When you are the
reviewer leaving findings on a diff, follow
[`review-comment-style.md`](review-comment-style.md) instead. The two voices
are different: a reviewer opens a topic, an engineer closes one.
```

with:

```markdown
This is not the file for reviewing someone else's code. When you are the
reviewer leaving findings on a diff, follow the reviewer voice instead. The
two voices are different: a reviewer opens a topic, an engineer closes one.
```

Edit 3 (lines 11-12), the override moves to XDG config. Replace:

```markdown
A personal override may exist at `~/.diff-review/reply-style.md`. When it
does, read it and let it win on any conflict with this file.
```

with:

```markdown
A personal override may exist at
`${XDG_CONFIG_HOME:-$HOME/.config}/ava-review/reply-style.md`, using
`$HOME/.config` when `XDG_CONFIG_HOME` is set but not absolute. When it does,
read it and let it win on any conflict with this file.
```

- [ ] **Step 6: Run the review skills suite to verify it passes**

Run:

```bash
bash agent-skills/tests/review-skills/run-tests.sh && \
grep -n -i -E 'continue-mode|review-comment-style|diff-review' agent-skills/public-skills/skills/review-respond/references/reply-style.md; echo "grep done"
```

Expected: `✅ All review skills suites passed.`, then nothing before `grep done`.

- [ ] **Step 7: Commit**

```bash
git add agent-skills/public-skills/skills/review-respond
git commit -m "feat(review-respond): add the respond workflow, thread and Git policy contracts, and reply voice" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 18: Full verification, scripted end-to-end check, and acceptance checks

help-me-pick: implement L2 (hours=1.5 cause=known material=familiar stakes=none verified=yes)

**Files:**
- No planned source edits. A failure here goes back to the task that owns the file, through the same TDD and review loop, and every check below is re-run afterwards.
- Temporary (outside the repository, deleted at the end): the end-to-end script and its scratch repository, and a Python 3.10 virtual environment.

- [ ] **Step 1: Run every Python suite**

Run:

```bash
bash agent-skills/tests/review-skills/run-tests.sh && \
pnpm test:review-skills && \
PYTHONDONTWRITEBYTECODE=1 python3 -m unittest discover -s agent-skills/public-skills/skills/diff-review/scripts -p "test_*.py" && \
PYTHONDONTWRITEBYTECODE=1 python3 agent-skills/tests/review-skills/sync_review_skills.py --check
```

Expected: both runner invocations end with `✅ All review skills suites passed.` (the canonical suite reports `Ran 24 tests ... OK`); the legacy suite reports `Ran 49 tests ... OK`; the sync check prints `✅ Vendored helper and shared prose copies are in sync.`

- [ ] **Step 2: Run the suites on Python 3.10, the CI floor**

Run:

```bash
PY310_ENV="$(mktemp -d)/py310" && uv venv --quiet --python 3.10 "$PY310_ENV" && \
PATH="$PY310_ENV/bin:$PATH" python3 --version && \
PATH="$PY310_ENV/bin:$PATH" bash agent-skills/tests/review-skills/run-tests.sh; \
rm -rf "$(dirname "$PY310_ENV")"
```

Expected: `Python 3.10.x`, then `✅ All review skills suites passed.` If `uv` cannot provide Python 3.10 (for example, offline), record the 3.10 run as unverified locally; the `review-skills` CI job runs on 3.10.

- [ ] **Step 3: Run the scripted end-to-end check**

Write this script to a scratch file outside the repository, for example `"$(mktemp -d)/review-skills-e2e.sh"`, and run it with `bash <script> "$PWD/agent-skills/public-skills/skills"` from the repository root. It drives the deterministic parts of each skill's workflow through their scripts and the vendored helpers, in a scratch repository with a private `XDG_STATE_HOME`. It needs `markdown-to-pdf` on `PATH`.

```bash
#!/usr/bin/env bash
# Scripted end-to-end check of the three review skills in a scratch repository.
set -euo pipefail
SKILLS="$1"
E2E="$(mktemp -d)"
trap 'echo "E2E failed; scratch kept at $E2E" >&2' ERR
export XDG_STATE_HOME="$E2E/state" PYTHONDONTWRITEBYTECODE=1
while IFS= read -r name; do unset "$name"; done < <(env | sed -n 's/^\(GIT_[A-Z_]*\)=.*/\1/p')
GIT=(git -c user.name=E2E -c user.email=e2e@example.com)
PREP="$SKILLS/review-prep/scripts"
CRIT="$SKILLS/review-critique/scripts"
RESP="$SKILLS/review-respond/scripts"
count_threads() { python3 -c 'import json, sys; print(len(json.load(sys.stdin)["threads"]))'; }
snapshot() {
  python3 -c 'import hashlib, pathlib, sys; root = pathlib.Path(sys.argv[1]); print("\n".join(f"{p} {hashlib.sha256(p.read_bytes()).hexdigest()}" for p in sorted(root.rglob("*")) if p.is_file()))' "$XDG_STATE_HOME"
}

REPO="$E2E/repo"
mkdir "$REPO" && cd "$REPO"
"${GIT[@]}" init -q -b develop
printf 'def base():\n    return 1\n' > app.py
"${GIT[@]}" add . && "${GIT[@]}" commit -q -m base
"${GIT[@]}" checkout -q -b feat/e2e
printf 'def base():\n    return 1\n\n\ndef added(value):\n    return value * 2\n' > app.py
printf 'lockfileVersion: 9\n' > pnpm-lock.yaml
"${GIT[@]}" add . && "${GIT[@]}" commit -q -m change
HEAD_SHA="$(git rev-parse HEAD)"
REVIEW_DIR="$(python3 "$PREP/review_store.py" --comparison develop resolve-dir --raw)"

echo "1. Prepare writes the guide, summary, test plan, walkthrough, PDF, and explainer threads"
cat > "$E2E/guide.json" <<EOF
{"version": 1, "comparison": "develop", "generatedAt": "2000-01-01T00:00:00Z", "groups": [
 {"n": 1, "kind": "feature", "ticket": null, "name": "doubling helper", "orient": "Adds added().", "files": [{"path": "app.py", "tag": "adds the doubling helper"}]},
 {"n": 2, "kind": "generated", "ticket": null, "name": "Generated: review not required", "orient": "", "files": [{"path": "pnpm-lock.yaml", "tag": "lockfile"}]}]}
EOF
python3 "$PREP/save-artifact.py" --comparison develop guide.json "$E2E/guide.json" > /dev/null
python3 "$PREP/review_store.py" --comparison develop viewed set pnpm-lock.yaml VIEWED > /dev/null
printf -- '- Adds a doubling helper to app.py.\n' | python3 "$PREP/save-artifact.py" --comparison develop summary.md - > /dev/null
printf '1. Run `python3 -c "import app; print(app.added(2))"` and expect `4`.\n' | python3 "$PREP/save-artifact.py" --comparison develop test-plan.md - > /dev/null
printf '# Doubling helper walkthrough\n\nThe change adds `added`.\n' | python3 "$PREP/save-artifact.py" --comparison develop walkthrough.md - > /dev/null
python3 "$PREP/render-pdf.py" --comparison develop > /dev/null
cat > "$E2E/explainers.json" <<EOF
[{"anchor": {"kind": "line", "file": "app.py", "side": "RIGHT", "start": 5, "end": 5, "commit": "$HEAD_SHA", "snapshot": "def added(value):"},
  "category": "explainer", "author": "claude", "authorRole": "agent", "body": "Doubles its input for callers that scale counts."}]
EOF
python3 "$PREP/review_store.py" --comparison develop threads create --input "$E2E/explainers.json" > /dev/null
python3 "$PREP/list-changed-units.py" develop --threads "$REVIEW_DIR/threads.json" | head -n 1 | grep -q '^0 of 1 units'
for name in guide.json guide.md summary.md test-plan.md walkthrough.md threads.json viewed.json; do test -f "$REVIEW_DIR/$name"; done
test -s "$REVIEW_DIR/pdfs/$(python3 "$PREP/review_store.py" --comparison develop resolve-dir | python3 -c 'import json, sys; print(json.load(sys.stdin)["pdfName"])')"
python3 - "$XDG_STATE_HOME/ava-review" <<'PY'
import pathlib, stat, sys
root = pathlib.Path(sys.argv[1])
bad = [str(p) for p in [root, *root.rglob("*")] if (p.is_dir() and stat.S_IMODE(p.stat().st_mode) != 0o700) or (p.suffix == ".json" and stat.S_IMODE(p.stat().st_mode) != 0o600)]
assert not bad, bad
PY

echo "2. Critique adds a finding with a severity"
cat > "$E2E/findings.json" <<EOF
[{"anchor": {"kind": "line", "file": "app.py", "side": "RIGHT", "start": 6, "end": 6, "commit": "$HEAD_SHA", "snapshot": "    return value * 2"},
  "category": "finding", "severity": "low", "author": "claude", "authorRole": "agent", "body": "Name the factor so the doubling reads as intent."}]
EOF
python3 "$CRIT/review_store.py" --comparison develop threads create --input "$E2E/findings.json" > /dev/null
python3 "$CRIT/review_store.py" --comparison develop threads list --category finding | python3 -c 'import json, sys; t = json.load(sys.stdin)["threads"]; assert len(t) == 1 and t[0]["severity"] == "low"'

echo "3. Respond answers a human comment under the base-ref commit policy"
cat > "$E2E/human.json" <<EOF
[{"anchor": {"kind": "line", "file": "app.py", "side": "RIGHT", "start": 6, "end": 6, "commit": "$HEAD_SHA", "snapshot": "    return value * 2"},
  "category": "comment", "author": "reviewer", "authorRole": "human", "body": "Please name the factor."}]
EOF
THREAD_ID="$(python3 "$RESP/review_store.py" --comparison develop threads create --input "$E2E/human.json" | python3 -c 'import json, sys; print(json.load(sys.stdin)["threads"][0]["id"])')"
test "$(python3 "$RESP/review_store.py" --comparison develop threads list --open-human | count_threads)" = 1
python3 "$RESP/review_store.py" --comparison develop viewed set app.py VIEWED > /dev/null
test -z "$(git status --porcelain)"
printf 'FACTOR = 2\n\n\ndef base():\n    return 1\n\n\ndef added(value):\n    return value * FACTOR\n' > app.py
python3 -c 'import app; assert app.added(2) == 4'
"${GIT[@]}" add app.py && "${GIT[@]}" commit -q -m "refactor: name the doubling factor"
printf 'Done.\n' | python3 "$RESP/review_store.py" --comparison develop threads reply "$THREAD_ID" --author claude --role agent --stdin > /dev/null
test "$(python3 "$RESP/review_store.py" --comparison develop threads list --open-human | count_threads)" = 0
python3 "$RESP/review_store.py" --comparison develop threads list | python3 -c "import json, sys; t = [x for x in json.load(sys.stdin)['threads'] if x['id'] == '$THREAD_ID'][0]; assert t['state'] == 'open' and t['messages'][-1]['authorRole'] == 'agent'"
python3 "$RESP/review_store.py" --comparison develop viewed refresh | python3 -c 'import json, sys; assert json.load(sys.stdin)["dismissed"] == ["app.py"]'
python3 "$RESP/review_store.py" --comparison develop guide check-coverage "$REVIEW_DIR/guide.json" > /dev/null

echo "4. Summary reprints the block without changing any file"
BEFORE="$(snapshot)"
python3 "$PREP/review-summary.py" --comparison develop > "$E2E/summary.txt"
test "$BEFORE" = "$(snapshot)"
grep -q '3 threads (3 open, 0 awaiting agent)' "$E2E/summary.txt"
tail -n 1 "$E2E/summary.txt" | grep -qF -- "→ Review files: $REVIEW_DIR"

echo "5. Cleanup prunes the directory of a deleted branch"
"${GIT[@]}" checkout -q -b gone
printf -- '- Temporary branch.\n' | python3 "$PREP/save-artifact.py" --comparison develop summary.md - > /dev/null
GONE_BRANCH_DIR="$(dirname "$(python3 "$PREP/review_store.py" --comparison develop resolve-dir --raw)")"
"${GIT[@]}" checkout -q feat/e2e && "${GIT[@]}" branch -q -d gone
python3 "$PREP/review_store.py" cleanup 2> /dev/null | python3 -c "import json, sys; assert json.load(sys.stdin)['stale'] == ['$GONE_BRANCH_DIR']"
python3 "$PREP/review_store.py" cleanup --apply 2> /dev/null | python3 -c "import json, sys; assert json.load(sys.stdin)['removed'] == ['$GONE_BRANCH_DIR']"
test ! -e "$GONE_BRANCH_DIR" && test -d "$REVIEW_DIR"

cd / && rm -rf "$E2E"
echo "E2E OK"
```

Expected: the five numbered lines, then `E2E OK`. On failure the script prints where it kept its scratch directory; fix the owning task, then rerun.

- [ ] **Step 4: Run repository lint, the skip-CI rules, the changed-file formatter, and package verification when it applies**

Run:

```bash
pnpm lint && \
pnpm vitest run scripts/ci/should-skip-ci/__tests__/ShouldSkipCi.test.ts && \
node scripts/ci/should-skip-ci/ShouldSkipCiCli.ts --event-name pull_request --pr-base-sha 1fcb092d4c3a7a7357b5e6d9fe53d23001f0992d --pr-head-sha "$(git rev-parse HEAD)" && \
./scripts/format-changed-files/format-changed-files.sh; echo "format exit $?"; git status --short
```

Expected: `pnpm lint` exits 0; every `ShouldSkipCi` test PASSES; the CLI prints `[check-skip] should-skip=false (...)` because the branch adds `.py` and `.sh` files under `agent-skills/` (the dedicated `review-skills` job runs regardless); `format exit 0`; `git status --short` prints nothing. If the formatter exits 2, it rewrote files: review the diff, run its checks again, and commit the result with `chore(review-skills): apply formatter output`.

Then decide whether `pnpm verify:packages` applies:

```bash
git diff --name-only 1fcb092d4c3a7a7357b5e6d9fe53d23001f0992d...HEAD -- packages pnpm-lock.yaml pnpm-workspace.yaml
```

Expected: no output, so `pnpm verify:packages` does not apply (it validates the publishable `packages/**` libraries, and this branch changes none of them). Record that in the final report. If the command lists any path, run `pnpm verify:packages` and expect exit 0.

- [ ] **Step 5: Run the acceptance checks**

Run:

```bash
BASE=1fcb092d4c3a7a7357b5e6d9fe53d23001f0992d
git diff --stat "$BASE"...HEAD -- agent-skills/public-skills/skills/diff-review agent-skills/public-skills/review-protocol apps/difit-wrapper AGENTS.md CLAUDE.md skills-lock.json scripts/ci/should-skip-ci .agents/skills/diff-review .claude/skills/diff-review .cursor/skills/diff-review .opencode/skills/diff-review
echo "--- untouched paths above (expect nothing)"
git ls-files -s .agents/skills .claude/skills .cursor/skills .opencode/skills | grep -E 'review-(prep|critique|respond)$'
echo "--- 12 symlinks above (expect mode 120000)"
git diff --name-only "$BASE"...HEAD | grep -v -E '^(agent-skills/public-skills/skills/review-(prep|critique|respond)/|agent-skills/tests/review-skills/|\.(agents|claude|cursor|opencode)/skills/review-(prep|critique|respond)$|agent-skills/public-skills/README\.md$|agent-skills/README\.md$|package\.json$|\.github/workflows/pr-develop\.yaml$|docs/superpowers/specs/2026-12-06-review-skills-m3-design\.md$|docs/superpowers/plans/2026-12-06-review-skills-m3\.md$|docs/code-walkthroughs/2026-12-06_m3-review-skills\.md$)'
echo "--- out-of-scope paths above (expect nothing)"
git diff --name-only "$BASE"...HEAD | grep -E '(\.pdf$|__pycache__|\.pyc$|^\.difit/|^\.temp/)'
echo "--- generated artifacts above (expect nothing)"
git ls-files agent-skills/tests/review-skills | grep -c 'SKILL.md'
echo "--- SKILL.md count in tests above (expect 0)"
```

Expected: each `---` marker line is preceded only by the expected output: nothing, then the 12 `120000` symlink entries, nothing, nothing, and `0`.

- [ ] **Step 6: Try the real install (manual acceptance)**

Run, from the repository root:

```bash
INSTALL_ROOT="$(mktemp -d)" && git -C "$INSTALL_ROOT" init -q && \
(cd "$INSTALL_ROOT" && npx --yes skills add --help)
```

If the help shows a non-interactive way to install a local folder, install each skill folder from `$PWD/agent-skills/public-skills/skills/<name>` into `$INSTALL_ROOT`, then in each installed copy run `python3 <installed>/scripts/review_store.py --repo "$INSTALL_ROOT" resolve-dir` (needs one commit in `$INSTALL_ROOT`) and `python3 -m unittest discover -s tests -t .` inside its `scripts/` (review-prep and review-critique). If the command needs an interactive prompt or the network is unavailable, do not force it: record the real install as a manual check for Pablo in the final report. The standalone-install test already proves the same property in CI. Remove `$INSTALL_ROOT` afterwards.

- [ ] **Step 7: Commit only if Step 4's formatter changed files**

No commit is expected here. If an earlier step's fix produced commits, they were made in their owning tasks.

---

### Task 19: Branch-wide `/avandar-code-review`

help-me-pick: bug-hunting-and-code-review L2 (hours=1.5 cause=known material=familiar stakes=published verified=yes)

**Files:**
- Whatever the review fixes, inside the branch's own scope (see [File structure](#file-structure)). Never touch the legacy skill, the canonical helper, or `apps/difit-wrapper`; a vendored helper copy is never edited by hand (fix the canonical helper in a separate change and resync instead).

- [ ] **Step 1: Run the full review across the branch**

Invoke the `avandar-code-review` skill as a full review (no focus pack tokens), with the base branch stated explicitly so it reviews the whole branch:

```text
/avandar-code-review base 1fcb092d4c3a7a7357b5e6d9fe53d23001f0992d, reviewing git diff 1fcb092d4c3a7a7357b5e6d9fe53d23001f0992d...HEAD
```

The skill reviews and fixes every violation itself, including repo-local rules from `docs/code-reviews/extra-checklist.md` and `docs/rules/`. Its rules take precedence over other skills while it is active. Its fixes must still respect this plan's [Global constraints](#global-constraints): no em dashes, no forbidden tokens in the skill folders, no change to verbatim carries (`blast-radius.py`, `mark-glossary-terms.py`, their tests, the eight verbatim walkthrough files, the two references, and the PNGs). A finding against a verbatim file is recorded as a verified exception, not fixed.

- [ ] **Step 2: Run the checks the review requires**

Run:

```bash
pnpm lint && pnpm type-check && bash agent-skills/tests/review-skills/run-tests.sh && \
PYTHONDONTWRITEBYTECODE=1 python3 -m unittest discover -s agent-skills/public-skills/skills/diff-review/scripts -p "test_*.py"
```

Expected: every command exits 0. `pnpm type-check` needs Deno (`command -v deno`); if it fails on code this branch did not touch, the skill still requires fixing it, so report it and stop rather than editing unrelated code outside this plan's scope.

- [ ] **Step 3: Commit the fixes**

If the review changed files:

```bash
git add -A agent-skills/public-skills/skills/review-prep agent-skills/public-skills/skills/review-critique agent-skills/public-skills/skills/review-respond agent-skills/tests/review-skills
git status --short
git commit -m "refactor(review-skills): address avandar-code-review findings" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

Expected before the commit: `git status --short` lists only staged paths inside the branch's scope. If the review changed nothing, skip the commit and record "no violations found" for the final report.

---

### Final review

help-me-pick: bug-hunting-and-code-review L2 (use=published cause=known material=familiar stakes=published verified=yes)

After Task 19, the original controlling chat runs the Superpowers final branch review from the base commit `1fcb092d4c3a7a7357b5e6d9fe53d23001f0992d`, on the fixed final-review route for its frontend (for Claude Code, Claude Opus 5.5 at xhigh effort). Give the reviewer the spec, this plan, and `git diff 1fcb092d4c3a7a7357b5e6d9fe53d23001f0992d...HEAD`, and point it at [Review focus](#review-focus). Every finding goes back through implementation and both unit reviews; after any fix, rerun Task 18 Steps 1 to 5 before Task 20.

---

### Task 20: Legacy diff-review walkthrough, artifact exclusions, and a clean finish

help-me-pick: implement L2 (hours=1.5 cause=known material=familiar stakes=none verified=yes)

**Files:**
- Create: `docs/code-walkthroughs/2026-12-06_m3-review-skills.md` (a copy of the walkthrough the legacy skill writes)

The walkthrough comes from the legacy `diff-review` skill, not from the new `review-prep`, so the code under review does not produce its own walkthrough. Run it in a fresh agent session or subagent that has not seen the implementation context, so the walkthrough is an independent read of the branch. The legacy skill defines its own subagent roles and routing.

- [ ] **Step 1: Pick the comparison**

Run: `git rev-parse develop`

Expected: `1fcb092d4c3a7a7357b5e6d9fe53d23001f0992d`. When it matches, the comparison is `develop`. When `develop` has moved, the comparison is the base SHA itself, so the walkthrough covers exactly this branch.

- [ ] **Step 2: Run the legacy skill in Initial mode**

In the fresh session, from this worktree, invoke the legacy skill for the chosen comparison, for example:

```text
/diff-review develop
```

It writes the guide, transcript, explainer threads, and `.difit/<stem>-walkthrough.md` with its PDF under `.difit/pdfs/`, all gitignored, and runs its four walkthrough review passes. It never launches the viewer. The root `package.json` already has the `diff-review` script, so its launcher check changes no tracked file. Let it finish its full Initial round, including the step 13 walkthrough report.

Then run: `git status --short`

Expected: nothing. If a tracked file changed, revert that change (it is outside this plan's scope) and report it.

- [ ] **Step 3: Copy the walkthrough Markdown into the repository**

Run:

```bash
ls .difit/*-walkthrough.md && \
mkdir -p docs/code-walkthroughs && \
cp "$(ls -t .difit/*-walkthrough.md | head -n 1)" docs/code-walkthroughs/2026-12-06_m3-review-skills.md && \
python3 -c "import sys; text = open('docs/code-walkthroughs/2026-12-06_m3-review-skills.md', encoding='utf-8').read(); bad = [m for m in ('\u2014', '.difit/') if m in text]; print('clean' if not bad else bad)"
```

Expected: one walkthrough file listed (for `develop`, `.difit/feat-review-skills-m3-difit-at-develop-walkthrough.md`), then `clean`. If the walkthrough links screenshots under `.difit/<stem>-walkthrough-assets/`, report it: this branch has no UI, so none are expected, and only the Markdown is committed. Never commit the PDF or anything under `.difit/`.

- [ ] **Step 4: Commit the walkthrough**

```bash
git add docs/code-walkthroughs/2026-12-06_m3-review-skills.md
git commit -m "docs(review-skills): add the review skills split code walkthrough" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

- [ ] **Step 5: Confirm artifact exclusions and a clean tree**

Run:

```bash
git diff --name-only 1fcb092d4c3a7a7357b5e6d9fe53d23001f0992d...HEAD | grep -E '(\.pdf$|__pycache__|\.pyc$|^\.difit/|^\.temp/)'; echo "artifact check done"
git status --short
git log --oneline 1fcb092d4c3a7a7357b5e6d9fe53d23001f0992d..HEAD
git branch --show-current
```

Expected: nothing before `artifact check done`; `git status --short` prints nothing; the log lists only this plan's Conventional Commits (no session or Slack links in any message); the branch is `feat/review-skills-m3`. Delete any temporary files this run created outside the repository. Leave `.difit/` in place: it is gitignored local review state.

- [ ] **Step 6: Report**

Report to the coordinator: the commit list, the verification table from Task 18 (including whether the Python 3.10 run and the real `npx skills add` install ran or were left as manual checks), the code review outcome, the final review outcome, and the walkthrough path. Do not push, merge, or open a pull request. End with the status checklist:

```markdown
- ✅ Spec written
- ✅ Plan written
- ✅ Implementation complete
- ✅ Resolved loose ends
- ✅ Finished avandar code review
- ✅ Produced code walkthrough
- 👍 Ready for full-branch review, awaiting approval
```

Mark any item that did not finish as `[ ]`, and keep the last item at `❌` until every other item is `✅` and the walkthrough Markdown is committed.

---

## Spec coverage

| Spec section or requirement | Task |
| --- | --- |
| Approach and D3: three self-contained folders; internal cross-folder tests and sync tool | 2, 3, 4, 5, 7 |
| Package layout | 2, 4, 8 to 17 |
| Vendored protocol helper: file set, subprocess-only access, sync tool, drift test naming the sync command | 2 (all scripts in 9 to 11 call it as a subprocess) |
| Resolving the review, comparison semantics, agent identity, thread anchors | 14 (`contracts/artifacts.md`), 16, 17 |
| D4 and Shared prose rules copy: byte-identical, link-free, three listed edits | 5 |
| D11 Personal style overrides, XDG config, non-absolute fallback | 16, 17 |
| Prerequisites and stop-with-remediation | 14, 16, 17 (SKILL.md), 11 (converter check) |
| review-prep trigger description and mode selection | 4 (frontmatter, pinned by test), 14 |
| Prepare steps 1 to 8, including generated files marked VIEWED on first guide | 14 (`modes/prepare.md`, `contracts/guide.md`) |
| Walkthrough mode: standalone, optional inputs, M3 locations, report table, section numbers, review passes | 14 (`modes/walkthrough.md`) |
| The 13 walkthrough files and their substitutions | 14 Step 3, verified in Step 13 |
| Guide management (D5, D9 counterpart), Summary reprint, Cleanup (D14) | 14 (`modes/guide.md`, `modes/summary.md`, `modes/cleanup.md`) |
| Artifact contracts and the derived `guide.md` format | 8, 9, 14 (`contracts/artifacts.md`, `contracts/guide.md`) |
| Explainer threads (D2): coverage, shape, voice, non-negotiables, citations, rounds | 12, 14 (`contracts/explainers.md`) |
| Scripts: help on stdout with exit 0, exit codes, stdlib only | 8 to 12, 15 (I1 and I2 settle the verbatim and legacy exit codes) |
| `save-artifact.py` behavior and required cases | 9 |
| `render-guide.py` behavior and required cases | 8 |
| `review-summary.py` behavior and required cases | 10 |
| `render-pdf.py` behavior and required cases | 11 |
| `list-changed-units.py` adaptation and required cases | 12 |
| `blast-radius.py` and `mark-glossary-terms.py` verbatim with copied tests | 13 |
| review-prep boundaries | 14 (SKILL.md and modes) |
| review-critique trigger, targets, PR worktree flow (D7), dedupe, finding threads, severity rubric, report (D6) | 16 |
| `get-pr-info.py` User-Agent change and required cases | 15 |
| review-critique boundaries | 16 |
| review-respond trigger, workflow, mandatory replies, Git policy, thread state (D8), drift report (D9), report | 17 |
| review-respond boundaries | 17 |
| Zero-coupling contract: forbidden tokens, network rule, negative self-tests | 3 |
| Structural rules: link closure, anchors, script paths, no escape, standalone install | 4 |
| Legacy treatment: legacy skill, symlinks, and root `diff-review` script untouched; D13 | Global constraints; checked in 14 Step 13 and 18 Step 5 |
| Wiring: 12 symlinks, README sections and install URLs, `agent-skills/README.md` bullet | 7 |
| Test runner, `test:review-skills`, kept out of the workspace runner | 6 |
| CI job on Python 3.10, independent of `check-skip` (D12); `ShouldSkipCi` unchanged | 6, verified in 18 |
| Tests never depend on global Git identity | 4 (standalone run uses an empty HOME), 8 to 13 |
| Error handling table | 14, 16, 17 (each skill's failure table), 9 to 11 |
| Acceptance criteria, including the untouched-paths diff and the symlink listing | 18 |
| Manual install check | 18 Step 6 |
| End-to-end check (prepare, critique, respond, summary, cleanup) | 18 Step 3 |

## Review focus

Unit and final reviewers should check these first:

- **No silent writes outside the review directory.** `save-artifact.py` resolves `reviewDir` itself, validates before creating any directory, writes only through `atomic_write`, and leaves no `.tmp` file on any failure path. `render-pdf.py` never accepts a caller path.
- **`review-summary.py` is read-only.** It never runs `viewed refresh`, never writes `viewed.json`, and hashes files in memory exactly as the helper does (missing file is `deleted`, a symlink hashes its link text).
- **Coverage semantics in `list-changed-units.py`.** Only `explainer` threads with `line` or `range` anchors cover a unit; `RIGHT` compares new lines and `LEFT` old lines; a missing threads file is no threads; the default base follows the four-step order.
- **The coupling scanner cannot pass by matching nothing.** Every forbidden substring, pattern, sibling name, em dash, and network call shape has a planted negative self-test, and binary and cache files are skipped deliberately rather than by accident.
- **Link closure is real.** Anchors use GitHub slugs with duplicate suffixes, fenced code and inline code are ignored for links but not for script paths, and every link from the 13 walkthrough files resolves after the substitutions.
- **Voice separation.** review-prep never writes findings or answers comments, review-critique never writes explainers or any guide file and never posts to the forge, and review-respond never creates threads and always replies.
- **Legacy and canonical bytes.** The legacy skill, its symlinks, the canonical helper, and `apps/difit-wrapper` are byte-identical to the base commit; the eight verbatim walkthrough files, two references, eight PNGs, and two verbatim scripts match legacy byte for byte.
- **Python 3.10 compatibility** of every new script and test, since CI runs the suite on 3.10.

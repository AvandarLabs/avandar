"""Deterministic XDG state addressing, slugging, hashing, and Git inspection."""

from __future__ import annotations

import os
import re
import subprocess
from collections.abc import Mapping
from dataclasses import dataclass
from pathlib import Path

APP_NAMESPACE = "ava-review"
FNV1A_OFFSET_BASIS = 0x811C9DC5
FNV1A_PRIME = 0x01000193
WORKTREE_SCOPES = frozenset({".", "working", "staged"})

_URL_REMOTE_RE = re.compile(
    r"^(?:ssh|https|http|git)://(?:[^/@\s]+@)?[^/:\s]+(?::\d+)?/(.+)$"
)
_SCP_REMOTE_RE = re.compile(r"^(?:[^/@:\s]+@)?[^/:\s]+:([^/\s].*)$")


@dataclass(frozen=True)
class ReviewPaths:
    """Resolved deterministic directory and metadata for one review scope."""

    xdg_state_root: Path
    repo_key: str
    branch_key: str
    scope_key: str
    branch: str
    comparison: str
    scope_slug: str
    pdf_name: str
    review_dir: Path

    def to_dict(self) -> dict[str, str]:
        """Serialize resolved paths to the JSON contract for resolve-dir."""
        return {
            "reviewDir": str(self.review_dir),
            "repoKey": self.repo_key,
            "branchKey": self.branch_key,
            "scopeKey": self.scope_key,
            "branch": self.branch,
            "comparison": self.comparison,
            "scopeSlug": self.scope_slug,
            "pdfName": self.pdf_name,
        }


def fnv1a_32_hex(payload: bytes) -> str:
    """Compute 32-bit FNV-1a digest formatted as 8 lowercase hex characters."""
    digest = FNV1A_OFFSET_BASIS
    for byte_value in payload:
        digest ^= byte_value
        digest = (digest * FNV1A_PRIME) & 0xFFFFFFFF
    return f"{digest:08x}"


def slugify(value: str, max_len: int, fallback: str) -> str:
    """Fold to lowercase ASCII alphanumerics separated by single dashes."""
    chars: list[str] = []
    previous_was_dash = False
    for character in value:
        code = ord(character)
        if 65 <= code <= 90:
            character = chr(code + 32)
            code += 32
        if (97 <= code <= 122) or (48 <= code <= 57):
            chars.append(character)
            previous_was_dash = False
        elif not previous_was_dash and chars:
            chars.append("-")
            previous_was_dash = True
    slug = "".join(chars).rstrip("-")
    if len(slug) > max_len:
        slug = slug[:max_len].rstrip("-")
    return slug or fallback


def is_safe_repo_path(path_text: str) -> bool:
    """Return True iff path_text is a safe POSIX repo-relative file path."""
    if not isinstance(path_text, str) or not path_text:
        return False
    if path_text.startswith("/") or path_text.endswith("/"):
        return False
    if any(bad in path_text for bad in ("\\", "\x00", "\r", "\n")):
        return False
    for segment in path_text.split("/"):
        if segment in ("", ".", "..") or segment.lower() == ".git":
            return False
    return True


def _is_valid_remote_segment(segment: str) -> bool:
    if segment in ("", ".", "..") or "/" in segment or "\\" in segment:
        return False
    return all(33 <= ord(character) <= 126 for character in segment)


def parse_origin_owner_repo(origin_url: str) -> tuple[str, str] | None:
    """Parse a two-segment lowercased (owner, repo) pair from a Git remote URL."""
    trimmed = origin_url.strip()
    if not trimmed:
        return None
    match = _URL_REMOTE_RE.match(trimmed) or _SCP_REMOTE_RE.match(trimmed)
    if not match:
        return None
    raw_path = match.group(1)
    if raw_path.endswith("/"):
        raw_path = raw_path[:-1]
    if raw_path.lower().endswith(".git"):
        raw_path = raw_path[:-4]
    parts = raw_path.split("/")
    if len(parts) != 2:
        return None
    owner, repo = parts[0], parts[1]
    if not _is_valid_remote_segment(owner) or not _is_valid_remote_segment(repo):
        return None
    return owner.lower(), repo.lower()


def resolve_xdg_state_root(xdg_state_home: str | None, home_dir: Path) -> Path:
    """Resolve <XDG_STATE_HOME>/ava-review when absolute, else ~/.local/state/ava-review."""
    if xdg_state_home and Path(xdg_state_home).is_absolute():
        return Path(xdg_state_home) / APP_NAMESPACE
    return home_dir / ".local" / "state" / APP_NAMESPACE


def build_repo_key(origin_url: str | None, common_git_dir: Path) -> str:
    """Build <owner>/<repo> from origin URL or _local/<slug>-<hash8> fallback."""
    if origin_url:
        parsed = parse_origin_owner_repo(origin_url)
        if parsed is not None:
            return f"{parsed[0]}/{parsed[1]}"
    dir_name = (
        common_git_dir.parent.name
        if common_git_dir.name == ".git" and common_git_dir.parent.name
        else common_git_dir.name
    )
    dir_slug = slugify(dir_name, 32, "repo")
    root_hash = fnv1a_32_hex(str(common_git_dir).encode("utf-8"))
    return f"_local/{dir_slug}-{root_hash}"


def build_branch_key(branch: str) -> tuple[str, str]:
    """Return (branch_slug, branch_key) for branch."""
    branch_slug = slugify(branch, 40, "branch")
    branch_hash = fnv1a_32_hex(branch.encode("utf-8"))
    return branch_slug, f"{branch_slug}-{branch_hash}"


def build_scope_parts(comparison: str) -> tuple[str, str, str]:
    """Return (canonical_comparison, scope_slug, scope_key) for comparison."""
    canonical = comparison.strip()
    if not canonical:
        raise ValueError("Comparison scope must not be empty.")
    if canonical == ".":
        return ".", "dot", "dot"
    if canonical in ("working", "staged"):
        return canonical, canonical, canonical
    scope_slug = f"at-{slugify(canonical, 37, 'diff')}"
    scope_hash = fnv1a_32_hex(canonical.encode("utf-8"))
    return canonical, scope_slug, f"{scope_slug}-{scope_hash}"


def create_review_paths_from_inputs(
    *,
    xdg_state_home: str | None,
    home_dir: Path,
    origin_url: str | None,
    common_git_dir: Path,
    branch: str,
    comparison: str,
) -> ReviewPaths:
    """Pure constructor computing all review path components from resolved inputs."""
    state_root = resolve_xdg_state_root(xdg_state_home, home_dir)
    repo_key = build_repo_key(origin_url, common_git_dir)
    branch_slug, branch_key = build_branch_key(branch)
    canonical_comparison, scope_slug, scope_key = build_scope_parts(comparison)
    pdf_name = f"{branch_slug}--{scope_slug}-walkthrough.pdf"
    review_dir = state_root / repo_key / branch_key / scope_key
    return ReviewPaths(
        xdg_state_root=state_root,
        repo_key=repo_key,
        branch_key=branch_key,
        scope_key=scope_key,
        branch=branch,
        comparison=canonical_comparison,
        scope_slug=scope_slug,
        pdf_name=pdf_name,
        review_dir=review_dir,
    )


def run_git(repo_dir: Path, args: list[str], *, check: bool = True) -> subprocess.CompletedProcess[str]:
    """Run git in repo_dir with repository override env vars cleared."""
    clean_env = {
        key: value
        for key, value in os.environ.items()
        if key
        not in {
            "GIT_DIR",
            "GIT_WORK_TREE",
            "GIT_INDEX_FILE",
            "GIT_OBJECT_DIRECTORY",
            "GIT_ALTERNATE_OBJECT_DIRECTORIES",
            "GIT_COMMON_DIR",
            "GIT_SHALLOW_FILE",
            "GIT_PREFIX",
        }
    }
    return subprocess.run(
        ["git", *args],
        cwd=repo_dir,
        env=clean_env,
        capture_output=True,
        text=True,
        check=check,
    )


def resolve_default_comparison(repo_root: Path) -> str:
    """Resolve default base branch: develop, origin/develop, main, origin/main, else main."""
    candidates = (
        ("refs/heads/develop", "develop"),
        ("refs/remotes/origin/develop", "origin/develop"),
        ("refs/heads/main", "main"),
        ("refs/remotes/origin/main", "origin/main"),
    )
    for ref_path, label in candidates:
        result = run_git(repo_root, ["rev-parse", "--verify", "--quiet", ref_path], check=False)
        if result.returncode == 0:
            return label
    return "main"


def resolve_current_branch(repo_root: Path) -> str:
    """Return active branch name or detached-<short-12-sha> when HEAD is detached."""
    symbolic = run_git(repo_root, ["symbolic-ref", "--quiet", "--short", "HEAD"], check=False)
    if symbolic.returncode == 0 and symbolic.stdout.strip():
        return symbolic.stdout.strip()
    head_sha = run_git(repo_root, ["rev-parse", "--short=12", "HEAD"], check=False)
    if head_sha.returncode == 0 and head_sha.stdout.strip():
        return f"detached-{head_sha.stdout.strip()}"
    return "detached-unborn"


def resolve_repo_root(start_dir: Path) -> Path:
    """Resolve the repository worktree root for start_dir."""
    completed = run_git(start_dir, ["rev-parse", "--show-toplevel"])
    return Path(completed.stdout.strip()).resolve()


def resolve_common_git_dir(repo_root: Path) -> Path:
    """Resolve the canonicalized absolute common .git directory for repo_root."""
    completed = run_git(repo_root, ["rev-parse", "--path-format=absolute", "--git-common-dir"])
    return Path(completed.stdout.strip()).resolve()


def read_origin_url(repo_root: Path) -> str | None:
    """Return git remote origin URL when configured, else None."""
    completed = run_git(repo_root, ["remote", "get-url", "origin"], check=False)
    if completed.returncode != 0:
        return None
    return completed.stdout.strip() or None


def list_local_branch_keys(repo_root: Path) -> set[str]:
    """Return exact <branch-key> strings for every local branch under refs/heads."""
    completed = run_git(
        repo_root, ["for-each-ref", "--format=%(refname:short)", "refs/heads"]
    )
    return {
        build_branch_key(branch.strip())[1]
        for branch in completed.stdout.splitlines()
        if branch.strip()
    }


def resolve_review_paths_from_git(
    start_dir: Path,
    comparison: str | None,
    env: Mapping[str, str] | None = None,
) -> ReviewPaths:
    """Inspect Git state at start_dir and compute canonical ReviewPaths."""
    active_env = os.environ if env is None else env
    repo_root = resolve_repo_root(start_dir)
    common_git_dir = resolve_common_git_dir(repo_root)
    origin_url = read_origin_url(repo_root)
    branch = resolve_current_branch(repo_root)
    selected_comparison = (
        comparison.strip()
        if comparison and comparison.strip()
        else resolve_default_comparison(repo_root)
    )
    home_dir = Path(active_env.get("HOME", str(Path.home())))
    return create_review_paths_from_inputs(
        xdg_state_home=active_env.get("XDG_STATE_HOME"),
        home_dir=home_dir,
        origin_url=origin_url,
        common_git_dir=common_git_dir,
        branch=branch,
        comparison=selected_comparison,
    )

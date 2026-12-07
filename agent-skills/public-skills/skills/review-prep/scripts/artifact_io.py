"""Filesystem operations for the review artifact writers."""

from __future__ import annotations

import os
from collections.abc import Mapping
from pathlib import Path, PurePosixPath


def state_root_for(paths: Mapping[str, str]) -> Path:
    """Return the state root above the repository, branch, and scope directories."""
    repository_depth = len(PurePosixPath(paths["repoKey"]).parts)
    return Path(paths["reviewDir"]).parents[repository_depth + 1]


def check_artifact_path(target: Path, state_root: Path) -> None:
    """Reject an artifact path that would follow a symbolic link in the state tree."""
    for candidate in (target, *target.parents):
        if candidate.is_symlink():
            raise OSError(f"Review path must not be a symbolic link: {candidate}")
        if candidate == state_root:
            return
    raise OSError(f"Review path is outside the state root: {target}")


def fsync_directory(directory: Path) -> None:
    """Flush a directory entry when supported by the filesystem."""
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

"""Run markdown-to-pdf into a staging file and atomically replace the target PDF.

The converter writes into a temporary directory inside pdfs/. The finished file
replaces the target only after the converter succeeds, so a failed render leaves
any existing PDF untouched.
"""

from __future__ import annotations

import os
import subprocess
import tempfile
from collections.abc import Mapping, Sequence
from pathlib import Path


def cleanup_empty_created_dir(directory: Path, was_existing: bool) -> None:
    """Remove `directory` if this invocation created it and left it empty."""
    if was_existing or not directory.is_dir():
        return
    try:
        directory.rmdir()
    except OSError:
        pass


def run_converter(
    converter_bin: str,
    markdown_path: Path,
    target_pdf: Path,
    env: Mapping[str, str],
    extra_args: Sequence[str] = (),
) -> tuple[bool, str]:
    """Stage `markdown-to-pdf --compact` in `pdfs/` and atomically replace `target_pdf`."""
    pdfs_dir = target_pdf.parent
    was_existing = pdfs_dir.exists()
    pdfs_dir.mkdir(parents=True, exist_ok=True)
    try:
        with tempfile.TemporaryDirectory(dir=pdfs_dir, prefix=".tmp-pdf-") as staging_dir:
            staged_pdf = Path(staging_dir) / target_pdf.name
            completed = subprocess.run(
                [converter_bin, str(markdown_path), "--out", str(staged_pdf), "--compact", *extra_args],
                stdin=subprocess.DEVNULL,
                capture_output=True,
                text=True,
                env=dict(env),
                check=False,
            )
            if completed.returncode != 0:
                details = (completed.stderr or completed.stdout).strip()
                return False, details or f"markdown-to-pdf exited with status {completed.returncode}"
            if not staged_pdf.is_file() or staged_pdf.stat().st_size == 0:
                return False, f"markdown-to-pdf exited 0 without producing '{staged_pdf.name}'"
            os.replace(staged_pdf, target_pdf)
            return True, ""
    finally:
        if not target_pdf.exists():
            cleanup_empty_created_dir(pdfs_dir, was_existing)

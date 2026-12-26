#!/usr/bin/env python3
"""Executable CLI entry point for Ava Review Protocol artifact operations."""

from __future__ import annotations

import sys

from review_store_lib.cli_dispatch import run_cli

if __name__ == "__main__":
    raise SystemExit(run_cli(sys.argv))

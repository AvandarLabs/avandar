#!/bin/sh
# run.sh - build (if needed) and exec the `dif` review TUI binary.
#
# Entry point invoked by the root `pnpm diff-review` script and the optional
# `dif` zsh wrapper in this directory. Rebuilds target/release/dif via Cargo
# whenever Cargo.toml, Cargo.lock, or any file under src/ is newer than the
# binary, then forwards all arguments to `dif`.
set -eu

SCRIPT_DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
BUILT="$SCRIPT_DIR/target/release/dif"
MANIFEST="$SCRIPT_DIR/Cargo.toml"
LOCKFILE="$SCRIPT_DIR/Cargo.lock"
SRC_DIR="$SCRIPT_DIR/src"

need_build=0
if [ ! -x "$BUILT" ]; then
  need_build=1
elif [ "$MANIFEST" -nt "$BUILT" ]; then
  need_build=1
elif [ -f "$LOCKFILE" ] && [ "$LOCKFILE" -nt "$BUILT" ]; then
  need_build=1
elif [ -n "$(find "$SRC_DIR" -type f -newer "$BUILT" -print 2>/dev/null | head -n 1)" ]; then
  # Any file under src/ - not just *.rs. The web-shell frontend
  # (src/web/frontend/*.js|css|html) is `include_str!`'d into the binary, so a
  # frontend-only edit must rebuild too; a *.rs-only check silently ships a
  # stale UI.
  need_build=1
fi

if [ "$need_build" -eq 1 ]; then
  if ! command -v cargo >/dev/null 2>&1; then
    echo "dif: cargo is required to build apps/difit-wrapper from source." >&2
    echo "Install Rust (https://rustup.rs) and re-run." >&2
    exit 1
  fi
  echo "Building dif..." >&2
  ( cd "$SCRIPT_DIR" && cargo build --release ) || exit 1
  touch "$BUILT" 2>/dev/null || true
fi

if [ ! -x "$BUILT" ]; then
  echo "dif: expected runnable binary at $BUILT after cargo build --release" >&2
  exit 1
fi

# Attribute the reviewer's own difit comments to their real handle (gh/git) so
# they read as e.g. "jpsyx" rather than difit's generic default. Respect an
# already-set value so callers can override.
resolve_reviewer_name() {
  if command -v gh >/dev/null 2>&1; then
    login=$(gh api user --jq .login 2>/dev/null || true)
    if [ -n "${login:-}" ] && [ "$login" != "null" ]; then
      printf '%s\n' "$login"
      return 0
    fi
  fi

  name=$(git config user.name 2>/dev/null || true)
  if [ -n "${name:-}" ]; then
    printf '%s\n' "$name"
    return 0
  fi

  printf 'reviewer\n'
}

if [ -z "${DIFF_REVIEW_REVIEWER:-}" ]; then
  DIFF_REVIEW_REVIEWER=$(resolve_reviewer_name 2>/dev/null || echo reviewer)
  export DIFF_REVIEW_REVIEWER
fi

exec "$BUILT" "$@"

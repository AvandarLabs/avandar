#!/usr/bin/env bash

# Usage: require-local-supabase.sh [--mutating] [project-root]
# test:db only needs the hosted-project check. Commands that change the local
# stack also need proof of a branch switch before any side effects.
set -euo pipefail

# Git hooks can export another checkout's branch and top-level directory.
unset GIT_DIR GIT_WORK_TREE GIT_COMMON_DIR
script_dir="$(cd "$(dirname "$0")" && pwd)"
repo_root="$script_dir/../../.."
exec "$repo_root/node_modules/.bin/tsx" --tsconfig "$repo_root/tsconfig.base.json" \
  "$script_dir/require-local-supabase.ts" "$@"

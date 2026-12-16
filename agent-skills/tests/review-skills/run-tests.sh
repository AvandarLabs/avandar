#!/usr/bin/env bash
#
# run-tests.sh
#
# Runs every check for the public review skills, in order:
#   1. the canonical review store helper suite;
#   2. each review skill's own script tests, skipping a skill without
#      scripts/tests;
#   3. the cross-folder drift, coupling, self-containment, and wiring tests;
#   4. the review PDF profile fan-out suite.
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
echo "⏳ Review PDF profile fan-out suite" >&2
(cd "$REPO_ROOT/agent-skills/review-pdf-profile" && python3 -m unittest discover -s tests -t .)
echo "✅ All review skills suites passed." >&2

#!/usr/bin/env bash

# Summary: Runs all non-frontend, non-database workspace test suites.
#
# Shared by `run-all-tests.sh` locally and the `test-workspace-suites` CI job
# so the suite list cannot drift between local runs and GitHub Actions.

set -euo pipefail

SCRIPT_DIR="$(dirname "$(realpath "$0")")"
PROJECT_ROOT="$SCRIPT_DIR/../.."
cd "$PROJECT_ROOT"

pnpm test:executed
pnpm test:utils
pnpm test:ava-cli
pnpm test:etl
pnpm test:dev-fanout-server
pnpm test:pipeline-server
pnpm test:job-server
pnpm test:logger
pnpm test:clients
pnpm test:models
pnpm test:hooks
pnpm test:ui
pnpm test:browser-utils

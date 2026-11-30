#!/usr/bin/env bash
# ------------------------------------------------------------------------------
# Creates `.env.development` for the CI database tests (`pnpm db:reset` and
# `pnpm test:db`). Starts from the unit-test stubs, then points the Supabase
# values at the running local stack, which is all the reset, seed, pgTAP,
# privilege reconciliation, and migration replay steps read. No third-party
# secrets are needed because no edge functions are served.
# Requires a running local Supabase stack.
# ------------------------------------------------------------------------------
set -euo pipefail

bash scripts/ci/prepare-envs/prepare-env-unit-tests.sh

source scripts/ci/common.sh

ENV_FILE_NAME=".env.development"

# Each entry maps an env file key to its `supabase status -o env` name.
_SUPABASE_ENV_MAPPINGS=(
  "VITE_SUPABASE_API_URL:API_URL"
  "VITE_SUPABASE_ANON_KEY:PUBLISHABLE_KEY"
  "SUPABASE_URL:API_URL"
  "SUPABASE_SERVICE_ROLE_KEY:SECRET_KEY"
  "SUPABASE_POSTGRES_URL:DB_URL"
)

for _mapping in "${_SUPABASE_ENV_MAPPINGS[@]}"; do
  _env_key="${_mapping%%:*}"
  _value="$(get_supabase_env_var "${_mapping#*:}")"
  if [[ -z "$_value" ]]; then
    echo "❌ ${_env_key} is empty. Is the local Supabase stack running?" >&2
    exit 1
  fi
  replace_env_var "$_env_key" "$_value" "$ENV_FILE_NAME"
done

echo "Prepared .env.development for database tests."

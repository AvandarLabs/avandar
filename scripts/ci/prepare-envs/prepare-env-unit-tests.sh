#!/usr/bin/env bash
# ------------------------------------------------------------------------------
# Creates a minimal `.env.development` for unit and integration tests that do
# not talk to a live Supabase stack. Intentionally does not source
# `scripts/ci/common.sh` because `scripts/utils/common.sh` invokes
# `supabase status`, which is unavailable on unit-test CI runners.
# ------------------------------------------------------------------------------
set -euo pipefail

PROJECT_ROOT="$(git rev-parse --show-toplevel)"
ENV_FILE="$PROJECT_ROOT/.env.development"

_replace_env_var() {
  local key="$1"
  local value="$2"
  local tmp_file
  tmp_file="$(mktemp)"
  grep -v "^${key}=" "$ENV_FILE" > "$tmp_file" || true
  mv "$tmp_file" "$ENV_FILE"
  echo "${key}=${value}" >> "$ENV_FILE"
}

cp "$PROJECT_ROOT/.env.example" "$ENV_FILE"

_replace_env_var "VITE_APP_URL" "http://localhost:5173/"
_replace_env_var "VITE_SUPABASE_API_URL" "http://127.0.0.1:54321"
_replace_env_var "VITE_SUPABASE_ANON_KEY" "test-anon-key"
_replace_env_var "VITE_HIDE_DEV_TOOLS" "true"
_replace_env_var "VITE_FEATURE_FLAGS" ""
_replace_env_var "VITE_GOOGLE_PICKER_API_KEY" "${VITE_GOOGLE_PICKER_API_KEY:-test-google-picker-api-key}"
_replace_env_var "VITE_GOOGLE_PICKER_APP_ID" "${VITE_GOOGLE_PICKER_APP_ID:-323714789211}"
_replace_env_var "SUPABASE_URL" "http://127.0.0.1:54321"
_replace_env_var "SUPABASE_SERVICE_ROLE_KEY" "test-service-role-key"
_replace_env_var "SUPABASE_POSTGRES_URL" "postgresql://postgres:postgres@127.0.0.1:54322/postgres"
_replace_env_var "REVERSE_PROXY_URL" "__ignored__"
_replace_env_var "AVA_DEV_FANOUT_SERVER_URL" "__ignored__"
_replace_env_var "AVA_DEV_FANOUT_ADMIN_SERVER_SECRET" "__ignored__"
_replace_env_var "AVA_PIPELINE_SERVER_URL" "http://127.0.0.1:4611"
_replace_env_var "AVA_PIPELINE_SERVER_SECRET" "test-pipeline-secret"

echo "Prepared stub .env.development for unit tests."

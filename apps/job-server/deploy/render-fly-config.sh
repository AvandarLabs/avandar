#!/bin/bash
#-------------------------------------------------------------------------------
# Prints the job server's Fly config, filling `fly.toml.template` from the
# environment. Used by `deploy-job-server.sh`.
#-------------------------------------------------------------------------------
set -euo pipefail

DEPLOY_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
TEMPLATE="${DEPLOY_DIR}/fly.toml.template"
COMMAND="render-fly-config.sh"
# shellcheck source=apps/job-server/deploy/output.sh
source "${DEPLOY_DIR}/output.sh"

print_usage() {
  theme_heading "render-fly-config.sh - print the job server's Fly config"
  cat <<USAGE

Fills each \${NAME} in apps/job-server/deploy/fly.toml.template from the
environment and prints the result to stdout. Fails, naming every missing or
malformed variable, when validation fails. Takes no arguments.

$(theme_heading "Usage:")
  render-fly-config.sh
  render-fly-config.sh -h | --help

$(theme_heading "Environment:")
  FLY_APP_NAME, FLY_PRIMARY_REGION, FLY_VM_SIZE, FLY_VM_MEMORY,
  JOB_SERVER_IDLE_EXIT_MS
  See .env.job-server.deploy.example for what each one means.

$(theme_heading "Examples:")
  set -a; . ./.env.job-server.staging; set +a
  apps/job-server/deploy/render-fly-config.sh > /tmp/fly.toml
USAGE
}

if (( $# == 1 )) && [[ "$1" == "-h" || "$1" == "--help" ]]; then
  print_usage
  exit 0
fi

if (( $# > 0 )); then
  print_usage >&2
  theme_error "$COMMAND" "Unexpected argument: $1" \
    "Run it with no arguments, or with --help."
  exit 2
fi

missing_names=()
while read -r name; do
  val="${!name:-}"
  trimmed="${val//[[:space:]]/}"
  if [[ -z "$trimmed" ]]; then
    missing_names+=("$name")
  fi
done < <(grep -o '\${[A-Z_][A-Z0-9_]*}' "$TEMPLATE" | tr -d '${}' | sort -u)

if (( ${#missing_names[@]} > 0 )); then
  theme_error "$COMMAND" "Missing ${missing_names[*]}." \
    "Set them in .env.job-server.<environment> (see .env.job-server.deploy.example), then retry."
  exit 1
fi

is_valid_value() {
  local name="$1"
  local val="$2"
  if [[ "$val" == *$'\n'* || "$val" == *$'\r'* ]]; then
    return 1
  fi
  case "$name" in
    FLY_APP_NAME)
      (( ${#val} >= 1 && ${#val} <= 63 )) && [[ "$val" =~ ^[a-z0-9]([a-z0-9-]*[a-z0-9])?$ ]]
      ;;
    FLY_PRIMARY_REGION)
      [[ "$val" =~ ^[a-z]{3}$ ]]
      ;;
    FLY_VM_SIZE)
      [[ "$val" =~ ^(shared-cpu|performance)-[1-9][0-9]*x$ ]]
      ;;
    FLY_VM_MEMORY)
      [[ "$val" =~ ^[1-9][0-9]*(mb|gb)$ ]]
      ;;
    JOB_SERVER_IDLE_EXIT_MS)
      [[ "$val" =~ ^[1-9][0-9]*$ ]] && (( ${#val} <= 10 )) && (( 10#$val <= 2147483647 ))
      ;;
    *)
      return 0
      ;;
  esac
}

invalid_names=()
for name in FLY_APP_NAME FLY_PRIMARY_REGION FLY_VM_SIZE FLY_VM_MEMORY JOB_SERVER_IDLE_EXIT_MS; do
  if ! is_valid_value "$name" "${!name}"; then
    invalid_names+=("$name")
  fi
done

if (( ${#invalid_names[@]} > 0 )); then
  theme_error "$COMMAND" "Invalid ${invalid_names[*]}." \
    "Fix the format in .env.job-server.<environment> (see .env.job-server.deploy.example), then retry."
  exit 1
fi

perl -pe 's/\$\{([A-Z_][A-Z0-9_]*)\}/$ENV{$1}/g' "$TEMPLATE"

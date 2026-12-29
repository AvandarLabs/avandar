#!/bin/bash
#-------------------------------------------------------------------------------
# Deploys the job server to the Fly app named in
# `.env.job-server.<environment>`. Run it as
# `pnpm deploy:job-server <staging|production>`.
#-------------------------------------------------------------------------------
set -euo pipefail

DEPLOY_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "${DEPLOY_DIR}/../../.." && pwd)"
COMMAND="deploy:job-server"
# shellcheck source=apps/job-server/deploy/output.sh
source "${DEPLOY_DIR}/output.sh"

print_usage() {
  theme_heading "deploy:job-server - deploy the job server to Fly"
  cat <<USAGE

Reads the Fly app, region, machine size, memory, and idle exit timeout from
.env.job-server.<environment> at the repository root, renders
apps/job-server/deploy/fly.toml.template with them, and runs \`fly deploy\`
from the repository root.

Deploying needs Fly credentials with access to that app: \`fly auth login\`,
or FLY_API_TOKEN set in the env file. Without them nothing is deployed.

$(theme_heading "Usage:")
  pnpm deploy:job-server staging
  pnpm deploy:job-server production
  pnpm deploy:job-server -h | --help

$(theme_heading "Environment:")
  AVA_JOB_SERVER_DEPLOY_ENV_FILE  Reads this env file instead. Must be named
                                  .env.job-server.<environment>.
                                  Default: <repo>/.env.job-server.<environment>

$(theme_heading "Examples:")
  cp .env.job-server.deploy.example .env.job-server.staging
  pnpm deploy:job-server staging
  pnpm deploy:job-server production
USAGE
}

if (( $# == 0 )); then
  print_usage >&2
  theme_error "$COMMAND" "No environment given." \
    "Pass staging or production, or run with --help."
  exit 2
fi

if (( $# > 1 )); then
  print_usage >&2
  theme_error "$COMMAND" "Unexpected argument: $2" \
    "Pass only staging or production, or run with --help."
  exit 2
fi

case "$1" in
  -h | --help)
    print_usage
    exit 0
    ;;
  staging | production)
    ENVIRONMENT="$1"
    ;;
  *)
    print_usage >&2
    theme_error "$COMMAND" "Unknown environment: $1" \
      "Pass staging or production, or run with --help."
    exit 2
    ;;
esac

ENV_FILE="${AVA_JOB_SERVER_DEPLOY_ENV_FILE:-${PROJECT_ROOT}/.env.job-server.${ENVIRONMENT}}"
expected_basename=".env.job-server.${ENVIRONMENT}"
if [[ "$(basename -- "$ENV_FILE")" != "$expected_basename" ]]; then
  theme_error "$COMMAND" "${ENV_FILE} must be named ${expected_basename}." \
    "Point AVA_JOB_SERVER_DEPLOY_ENV_FILE at a ${expected_basename} file for ${ENVIRONMENT}, then retry."
  exit 1
fi
if [[ "$ENV_FILE" != */* ]]; then
  ENV_FILE="./${ENV_FILE}"
fi

theme_info "Reading the Fly target from ${ENV_FILE}"
if [[ ! -f "$ENV_FILE" ]]; then
  theme_error "$COMMAND" "${ENV_FILE} does not exist." \
    "Copy .env.job-server.deploy.example to .env.job-server.${ENVIRONMENT} and fill it in, then retry."
  exit 1
fi

validate_env_file() {
  local env_file="$1"
  if ! bash -n "$env_file" > /dev/null 2>&1; then
    return 1
  fi
  perl -we '
    use strict;
    open(my $fh, "<", $ARGV[0]) or exit 1;
    my $ok = 1;
    while (my $line = <$fh>) {
      $line =~ s/\r?\n\z//;
      next if $line =~ /^\s*(?:#.*)?\z/;
      if ($line !~ /^\s*(?:export\s+)?[A-Z_][A-Z0-9_]*=(?:(?:"(?:\\.|[^"\\\x24\x60])*")|(?:\x27[^\x27]*\x27)|(?:(?:\\.|[^\s"\x27#\x24\x60();|&<>])*))(?:\s*(?:#.*)?)?\z/) {
        $ok = 0;
        last;
      }
    }
    close($fh);
    exit($ok ? 0 : 1);
  ' -- "$env_file" > /dev/null 2>&1
}

if ! validate_env_file "$ENV_FILE"; then
  theme_error "$COMMAND" "${ENV_FILE} has an invalid or unquoted assignment." \
    "Quote values that contain spaces (for example, FLY_API_TOKEN=\"<deploy token>\"), then retry."
  exit 1
fi

# Clear inherited Fly target and auth override vars so settings come from ENV_FILE.
unset FLY_APP_NAME FLY_PRIMARY_REGION FLY_VM_SIZE FLY_VM_MEMORY \
  JOB_SERVER_IDLE_EXIT_MS FLY_API_TOKEN FLY_ACCESS_TOKEN \
  FLYCTL_INTERNAL_ACCESS_TOKEN_FILE

xtrace_was_on=0
if [[ "$-" == *x* ]]; then
  xtrace_was_on=1
  set +x
fi
set -a
# shellcheck source=/dev/null
if ! source "$ENV_FILE" > /dev/null 2>&1; then
  set +a
  if (( xtrace_was_on == 1 )); then
    set -x
  fi
  theme_error "$COMMAND" "${ENV_FILE} could not be loaded." \
    "Quote values that contain spaces (for example, FLY_API_TOKEN=\"<deploy token>\"), then retry."
  exit 1
fi
set +a
if (( xtrace_was_on == 1 )); then
  set -x
fi

rendered_dir="$(mktemp -d)"
trap 'rm -rf "$rendered_dir"' EXIT
theme_info "Rendering the Fly config for ${FLY_APP_NAME:-<unset app>}"
"${DEPLOY_DIR}/render-fly-config.sh" > "${rendered_dir}/fly.toml"

if ! command -v fly > /dev/null 2>&1; then
  theme_error "$COMMAND" "flyctl is not installed." \
    "Install it (brew install flyctl, or see fly.io/docs/flyctl/install), then retry."
  exit 1
fi

theme_info "Checking your Fly credentials"
if ! fly auth whoami > /dev/null 2>&1; then
  theme_error "$COMMAND" "Fly does not recognize any credentials." \
    "Run fly auth login, or set FLY_API_TOKEN in ${ENV_FILE}, then retry."
  exit 1
fi

code_version="$(git -C "$PROJECT_ROOT" rev-parse HEAD 2> /dev/null || printf 'unknown')"
if [[ "$code_version" != "unknown" ]] && [[ -n "$(git -C "$PROJECT_ROOT" status --porcelain 2> /dev/null || true)" ]]; then
  code_version="${code_version}-dirty"
  theme_warning "Working tree has uncommitted changes; tagging image revision as ${code_version}."
fi
theme_info "Deploying ${FLY_APP_NAME} with fly deploy (this builds an image and can take several minutes)"
cd "$PROJECT_ROOT"
# --ha=false: deploy a single scale-to-zero machine for the job server.
if ! fly deploy . \
  --config "${rendered_dir}/fly.toml" \
  --dockerfile apps/job-server/Dockerfile \
  --app "$FLY_APP_NAME" \
  --ha=false \
  --build-arg "AVA_CODE_VERSION=${code_version}" \
  --label "org.opencontainers.image.revision=${code_version}" 1>&2; then
  theme_error "$COMMAND" "fly deploy failed." \
    "Read the fly output above. Check fly status --app ${FLY_APP_NAME}, then retry."
  exit 1
fi

theme_success "Deployed ${FLY_APP_NAME}. Check fly status --app ${FLY_APP_NAME} and verify /healthz (a previously stopped machine may stay stopped and skip deploy-time checks)."

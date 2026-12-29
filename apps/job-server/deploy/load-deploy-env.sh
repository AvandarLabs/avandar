#-------------------------------------------------------------------------------
# Sourced helper that clears inherited Fly target/auth overrides (and optional
# operator session state), validates `.env.job-server.<environment>`, and loads
# it into the caller's shell without leaking secret bytes to xtrace or stderr.
#
# Usage:
#   . apps/job-server/deploy/load-deploy-env.sh [--reset-operator-env] \
#     <staging|production> [env_file]
#-------------------------------------------------------------------------------

_ava_xtrace=0
case "$-" in
  *x*)
    _ava_xtrace=1
    set +x
    ;;
esac

_ava_allexport=0
case "$-" in
  *a*)
    _ava_allexport=1
    ;;
esac

_ava_validate_env_file() {
  if ! bash -n "$1" > /dev/null 2>&1; then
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
  ' -- "$1" > /dev/null 2>&1
}

if [ -n "${ZSH_VERSION:-}" ]; then
  eval '_ava_self="${(%):-%x}"'
elif [ -n "${BASH_SOURCE[0]:-}" ]; then
  _ava_self="${BASH_SOURCE[0]}"
else
  _ava_self="$0"
fi

_ava_rc=0
_ava_cmd="${COMMAND:-load-deploy-env}"
_ava_deploy_dir=""
_ava_project_root=""

if ! _ava_deploy_dir="$(CDPATH= cd -- "$(dirname -- "$_ava_self")" > /dev/null 2>&1 && pwd)" || [ -z "$_ava_deploy_dir" ]; then
  _ava_rc=1
elif ! _ava_project_root="$(CDPATH= cd -- "${_ava_deploy_dir}/../../.." > /dev/null 2>&1 && pwd)" || [ -z "$_ava_project_root" ]; then
  _ava_rc=1
fi

if [ "$_ava_rc" != "0" ]; then
  if command -v theme_error > /dev/null 2>&1; then
    theme_error "$_ava_cmd" "Could not determine the deploy script directory." \
      "Run from the repository checkout, then retry."
  else
    printf '%s: Could not determine the deploy script directory.\n' "$_ava_cmd" >&2
  fi
elif ! command -v theme_error > /dev/null 2>&1; then
  if [ ! -f "${_ava_deploy_dir}/output.sh" ]; then
    printf '%s: Missing deploy helper output.sh.\n' "$_ava_cmd" >&2
    _ava_rc=1
  else
    # shellcheck source=apps/job-server/deploy/output.sh
    if ! . "${_ava_deploy_dir}/output.sh"; then
      printf '%s: Could not load deploy helper output.sh.\n' "$_ava_cmd" >&2
      _ava_rc=1
    fi
  fi
fi

_ava_reset_operator=0
_ava_env=""
_ava_env_file=""
_ava_extra=""
if [ "${1:-}" = "--reset-operator-env" ]; then
  _ava_reset_operator=1
  _ava_env="${2:-}"
  _ava_env_file="${3:-}"
  _ava_extra="${4:-}"
else
  _ava_env="${1:-}"
  _ava_env_file="${2:-}"
  _ava_extra="${3:-}"
fi

# Always clear inherited Fly target and auth override vars before validation.
unset FLY_APP_NAME FLY_PRIMARY_REGION FLY_VM_SIZE FLY_VM_MEMORY \
  JOB_SERVER_IDLE_EXIT_MS FLY_API_TOKEN FLY_ACCESS_TOKEN \
  FLYCTL_INTERNAL_ACCESS_TOKEN_FILE

if [ "$_ava_reset_operator" = "1" ]; then
  unset FLY_ORG SUPABASE_PROJECT_REF SUPABASE_URL \
    SUPABASE_PUBLISHABLE_KEY MACHINE_ID EXPECTED_COMMIT \
    VERIFIED_SHA VERIFIED_IMAGE_REF IMAGE_REF TARGET_COMMIT \
    CYCLE_START_UTC
fi

_ava_expected_base=""

if [ "$_ava_rc" = "0" ] && [ -n "$_ava_extra" ]; then
  theme_error "$_ava_cmd" "Unexpected argument: ${_ava_extra}." \
    "Use [--reset-operator-env] <staging|production> [env_file], then retry."
  _ava_rc=1
fi

if [ "$_ava_rc" = "0" ]; then
  case "$_ava_env" in
    staging | production) ;;
    *)
      theme_error "$_ava_cmd" "Unknown environment: ${_ava_env:-<unset>}." \
        "Pass staging or production, then retry."
      _ava_rc=1
      ;;
  esac
fi

if [ "$_ava_rc" = "0" ]; then
  if [ -z "$_ava_env_file" ]; then
    _ava_env_file="${AVA_JOB_SERVER_DEPLOY_ENV_FILE:-${_ava_project_root}/.env.job-server.${_ava_env}}"
  fi
  _ava_expected_base=".env.job-server.${_ava_env}"
  if [ "$(basename -- "$_ava_env_file")" != "$_ava_expected_base" ]; then
    theme_error "$_ava_cmd" "${_ava_env_file} must be named ${_ava_expected_base}." \
      "Point AVA_JOB_SERVER_DEPLOY_ENV_FILE at a ${_ava_expected_base} file for ${_ava_env}, then retry."
    _ava_rc=1
  fi
fi

if [ "$_ava_rc" = "0" ]; then
  case "$_ava_env_file" in
    */*) ;;
    *) _ava_env_file="./${_ava_env_file}" ;;
  esac
  if [ ! -f "$_ava_env_file" ]; then
    theme_error "$_ava_cmd" "${_ava_env_file} does not exist." \
      "Copy .env.job-server.deploy.example to .env.job-server.${_ava_env} and fill it in, then retry."
    _ava_rc=1
  fi
fi

if [ "$_ava_rc" = "0" ]; then
  if ! _ava_validate_env_file "$_ava_env_file"; then
    theme_error "$_ava_cmd" "${_ava_env_file} has an invalid or unquoted assignment." \
      "Quote values that contain spaces (for example, FLY_API_TOKEN=\"<deploy token>\"), then retry."
    _ava_rc=1
  fi
fi

if [ "$_ava_rc" = "0" ]; then
  if ! (
    set -eu
    set -a
    # shellcheck source=/dev/null
    . "$_ava_env_file" > /dev/null 2>&1
  ); then
    theme_error "$_ava_cmd" "${_ava_env_file} could not be loaded." \
      "Quote values that contain spaces (for example, FLY_API_TOKEN=\"<deploy token>\"), then retry."
    _ava_rc=1
  fi
fi

if [ "$_ava_rc" = "0" ]; then
  set -a
  # shellcheck source=/dev/null
  if ! . "$_ava_env_file" > /dev/null 2>&1; then
    unset FLY_APP_NAME FLY_PRIMARY_REGION FLY_VM_SIZE FLY_VM_MEMORY \
      JOB_SERVER_IDLE_EXIT_MS FLY_API_TOKEN FLY_ACCESS_TOKEN \
      FLYCTL_INTERNAL_ACCESS_TOKEN_FILE
    theme_error "$_ava_cmd" "${_ava_env_file} could not be loaded." \
      "Quote values that contain spaces (for example, FLY_API_TOKEN=\"<deploy token>\"), then retry."
    _ava_rc=1
  fi
fi

if [ "$_ava_allexport" = "1" ]; then
  set -a
else
  set +a
fi

if [ "$_ava_xtrace" = "1" ]; then
  if [ "$_ava_rc" = "0" ]; then
    unset _ava_xtrace _ava_allexport _ava_rc _ava_self _ava_deploy_dir \
      _ava_project_root _ava_reset_operator _ava_env _ava_env_file \
      _ava_expected_base _ava_extra _ava_cmd
    unset -f _ava_validate_env_file 2> /dev/null || true
    set -x
    return 0
  fi
  unset _ava_xtrace _ava_allexport _ava_rc _ava_self _ava_deploy_dir \
    _ava_project_root _ava_reset_operator _ava_env _ava_env_file \
    _ava_expected_base _ava_extra _ava_cmd
  unset -f _ava_validate_env_file 2> /dev/null || true
  set -x
  return 1
fi

if [ "$_ava_rc" = "0" ]; then
  unset _ava_xtrace _ava_allexport _ava_rc _ava_self _ava_deploy_dir \
    _ava_project_root _ava_reset_operator _ava_env _ava_env_file \
    _ava_expected_base _ava_extra _ava_cmd
  unset -f _ava_validate_env_file 2> /dev/null || true
  return 0
fi

unset _ava_xtrace _ava_allexport _ava_rc _ava_self _ava_deploy_dir \
  _ava_project_root _ava_reset_operator _ava_env _ava_env_file \
  _ava_expected_base _ava_extra _ava_cmd
unset -f _ava_validate_env_file 2> /dev/null || true
return 1

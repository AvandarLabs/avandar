#!/bin/sh
set -eu

skill_dir=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
repo_root=$(git -C "$skill_dir" rev-parse --show-toplevel)
skill_file="$skill_dir/SKILL.md"
checklist_file="$skill_dir/docs/code-reviews/rust-checklist.md"
scenario_file="$skill_dir/tests/rust-phase-scenarios.md"
oracle_file="$skill_dir/tests/rust-phase-oracle.md"
rust_rules_file="$repo_root/docs/rules/rust.md"
plan_file="$repo_root/docs/superpowers/plans/2026-08-11-rust-rules-review-phase.md"

required_starting_unsafe_pattern='\bunsafe\b|extern\s+"[A-Za-z]+"|unsafe_code\s*=\s*"(allow|warn)"'
cargo_unsafe_policy_pattern='unsafe_code\s*=\s*"(allow|warn|deny)"|unsafe_code\s*=\s*\{[^}]*level\s*=\s*"(allow|warn|deny)"[^}]*\}'
attribute_unsafe_policy_pattern='#!?\[(allow|warn|deny)\s*\([^]]*\bunsafe_code\b[^]]*\)\]'
cfg_attribute_unsafe_policy_pattern='#!?\[cfg_attr\s*\([^]]*,\s*(allow|warn|deny)\s*\([^]]*\bunsafe_code\b[^]]*\)\s*\)\]'
quoted_abi_pattern='extern\s+"[^"]+"'
implicit_abi_pattern='extern\s*\{'

require_text() {
  file_path=$1
  expected_text=$2

  if ! rg -Fq -- "$expected_text" "$file_path"; then
    echo "missing required text in $file_path: $expected_text" >&2
    exit 1
  fi
}

require_match() {
  file_path=$1
  expected_pattern=$2

  if ! rg -q -- "$expected_pattern" "$file_path"; then
    echo "missing required pattern in $file_path: $expected_pattern" >&2
    exit 1
  fi
}

require_pattern_match() {
  label=$1
  expected_pattern=$2
  fixture=$3

  if ! printf '%s\n' "$fixture" | rg -q -- "$expected_pattern"; then
    echo "pattern did not recognize $label: $expected_pattern" >&2
    exit 1
  fi
}

require_scenario_trigger() {
  finding_identifier=$1
  triggering_construct=$2

  require_match "$checklist_file" "^- \\*\\*$finding_identifier:\\*\\*"
  require_text "$oracle_file" "$finding_identifier"
  reject_text "$scenario_file" "$finding_identifier"
  require_text "$scenario_file" "$triggering_construct"
}

reject_text() {
  file_path=$1
  rejected_text=$2

  if rg -Fq -- "$rejected_text" "$file_path"; then
    echo "unexpected text in $file_path: $rejected_text" >&2
    exit 1
  fi
}

test -f "$checklist_file" || {
  echo "missing Rust checklist: $checklist_file" >&2
  exit 1
}

test -f "$scenario_file" || {
  echo "missing Rust scenario: $scenario_file" >&2
  exit 1
}

test -f "$oracle_file" || {
  echo "missing Rust test oracle: $oracle_file" >&2
  exit 1
}

require_text "$skill_file" "### Phase: Rust"
require_text "$skill_file" "rust-checklist.md"
require_match "$skill_file" '^\| `rust`[[:space:]]+\| rust-checklist[[:space:]]+\| diff has `\.rs`, `Cargo\.toml`, or `build\.rs`[[:space:]]+\|$'
require_text "$skill_file" '**Gate:** the diff adds or modifies at least one `.rs`, `Cargo.toml`, or'
require_text "$skill_file" '`build.rs` file. Do not fire for `Cargo.lock` alone.'
require_match "$skill_file" '^\| `comments`[[:space:]]+\| comments-checklist[[:space:]]+\|'
require_match "$skill_file" '^\| `module`[[:space:]]+\| module-checklist[[:space:]]+\|'
reject_text "$skill_file" '`comments-and-module`'
require_text "$checklist_file" "# Rust Checklist"

require_scenario_trigger "RUST-UNSAFE" 'unsafe { *pointer }'
require_scenario_trigger "RUST-SLICE" 'values: &Vec<String>,'
require_scenario_trigger "RUST-LOCK-AWAIT" \
  'writer.write(state_guard.token()).await.unwrap();'
require_scenario_trigger "RUST-UNWRAP" 'state.lock().unwrap();'
require_scenario_trigger "RUST-NARROWING-CAST" 'values.len() as u16'

require_text "$oracle_file" 'A `Cargo.lock`-only diff does not activate Rust review.'
require_text "$oracle_file" 'A SQL-only diff does not activate Rust review.'

require_text "$checklist_file" "$required_starting_unsafe_pattern"
require_text "$checklist_file" "$cargo_unsafe_policy_pattern"
require_text "$checklist_file" "$attribute_unsafe_policy_pattern"
require_text "$checklist_file" "$cfg_attribute_unsafe_policy_pattern"
require_text "$checklist_file" "$quoted_abi_pattern"
require_text "$checklist_file" "$implicit_abi_pattern"

require_pattern_match "Cargo string-form allow" \
  "$cargo_unsafe_policy_pattern" \
  'unsafe_code = "allow"'
require_pattern_match "Cargo string-form warn" \
  "$cargo_unsafe_policy_pattern" \
  'unsafe_code = "warn"'
require_pattern_match "Cargo string-form deny" \
  "$cargo_unsafe_policy_pattern" \
  'unsafe_code = "deny"'
require_pattern_match "Cargo table-form allow" \
  "$cargo_unsafe_policy_pattern" \
  'unsafe_code = { level = "allow", priority = -1 }'
require_pattern_match "Cargo table-form warn" \
  "$cargo_unsafe_policy_pattern" \
  'unsafe_code = { level = "warn", priority = -1 }'
require_pattern_match "Cargo table-form deny" \
  "$cargo_unsafe_policy_pattern" \
  'unsafe_code = { level = "deny", priority = -1 }'
require_pattern_match "crate unsafe lint attribute with reason" \
  "$attribute_unsafe_policy_pattern" \
  '#![allow(unsafe_code, reason = "generated bindings")]'
require_pattern_match "item unsafe lint attribute with reason" \
  "$attribute_unsafe_policy_pattern" \
  '#[warn(unsafe_code, reason = "temporary audit")]'
require_pattern_match "conditional unsafe lint attribute" \
  "$cfg_attribute_unsafe_policy_pattern" \
  '#![cfg_attr(feature = "ffi", allow(unsafe_code, reason = "generated bindings"))]'
require_pattern_match "quoted C-unwind ABI" \
  "$quoted_abi_pattern" \
  'extern "C-unwind" {'
require_pattern_match "implicit ABI extern block" \
  "$implicit_abi_pattern" \
  'extern {'

require_match "$checklist_file" '^- \*\*RUST-BORROW:\*\*'
require_match "$checklist_file" '^- \*\*RUST-SLICE:\*\*'
require_match "$checklist_file" '^- \*\*RUST-DOCS:\*\*'
require_match "$checklist_file" '^- \*\*RUST-SECRETS:\*\*'
reject_text "$checklist_file" '**RUST-BORROW** and **RUST-SLICE:**'
reject_text "$checklist_file" '**RUST-DOCS** and **RUST-SECRETS:**'

require_text "$rust_rules_file" \
  'Use `pub use` when the original path was externally public.'
require_text "$rust_rules_file" \
  'Use `pub(crate) use` only when the original path was already crate-visible.'
require_text "$checklist_file" \
  'Use `pub use` when the original path was externally public.'
require_text "$checklist_file" \
  'Use `pub(crate) use` only when the original path was already crate-visible.'

require_text "$plan_file" "$cargo_unsafe_policy_pattern"
require_text "$plan_file" "$attribute_unsafe_policy_pattern"
require_text "$plan_file" "$cfg_attribute_unsafe_policy_pattern"
require_text "$plan_file" "$quoted_abi_pattern"
require_text "$plan_file" "$implicit_abi_pattern"
require_text "$plan_file" \
  'Use `pub use` when the original path was externally public.'
require_text "$plan_file" \
  'Use `pub(crate) use` only when the original path was already crate-visible.'
reject_text "$plan_file" '`RUST-BORROW` and `RUST-SLICE`'
reject_text "$plan_file" '`RUST-DOCS` and `RUST-SECRETS`'
reject_text "$plan_file" \
  'Preserve existing public paths with `pub use` or `pub(crate) use`.'

echo "Rust review phase wiring is valid"

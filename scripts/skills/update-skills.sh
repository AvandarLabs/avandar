#!/usr/bin/env bash
#
# update-skills.sh
#
# Refreshes every agent skill and agent config for the supported frontends
# listed in scripts/agent-frontends/agent-frontends.json: third-party skills
# from skills-lock.json, the impeccable skill, the agent-skills/ symlinks, the
# per-frontend rule links next to each AGENTS.md, and the per-frontend hook
# configs.

set -euo pipefail

usage() {
  cat <<'EOF'
update-skills.sh: Refresh agent skills, rule links, and hook configs for every supported frontend.

Usage:
  ./scripts/skills/update-skills.sh [-h | --help]

Options:
  -h, --help  Show this help on stdout and exit 0.

Examples:
  pnpm skills:update
  ./scripts/skills/update-skills.sh
EOF
}

case "${1:-}" in
  -h | --help)
    usage
    exit 0
    ;;
  "") ;;
  *)
    echo "❌ update-skills.sh: Unexpected argument '$1'." >&2
    echo "  ⚠️ Run it with no arguments, or pass --help for usage." >&2
    usage >&2
    exit 2
    ;;
esac

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/../.." && pwd)"

cd "$ROOT_DIR"

# Prints one frontend list field from the shared frontend config, skipping
# frontends that have no value for it. Pass `skillsCliAgent` or
# `impeccableProvider`.
list_frontend_skill_field() {
  node --input-type=module - "$1" <<'NODE'
import { readFileSync } from "node:fs";

const field = process.argv[2];
const config = JSON.parse(
  readFileSync("scripts/agent-frontends/agent-frontends.json", "utf8"),
);
const values = config.frontends
  .map((frontend) => frontend.skills[field])
  .filter((value) => value !== null);
process.stdout.write([...new Set(values)].join(" "));
NODE
}

read -r -a SKILLS_CLI_AGENTS <<<"$(list_frontend_skill_field skillsCliAgent)"
IMPECCABLE_PROVIDERS="$(list_frontend_skill_field impeccableProvider | tr ' ' ',')"

echo "⏳ Updating third-party skills for: ${SKILLS_CLI_AGENTS[*]}" >&2
npx --yes skills update --project --yes

while IFS=$'\t' read -r skill_name skill_source; do
  npx --yes skills add "$skill_source" \
    --skill "$skill_name" \
    --agent "${SKILLS_CLI_AGENTS[@]}" \
    --yes </dev/null
done < <(
  node --input-type=module <<'NODE'
import { readFileSync } from "node:fs";

const lock = JSON.parse(readFileSync("skills-lock.json", "utf8"));

for (const [skillName, entry] of Object.entries(lock.skills)) {
  const source = entry.sourceUrl ?? entry.source;
  const skillDirectory = entry.skillPath?.replace(/\/?SKILL\.md$/, "");
  const sourceWithSkill = skillDirectory ? `${source}/${skillDirectory}` : source;
  const sourceWithRef = entry.ref ? `${sourceWithSkill}#${entry.ref}` : sourceWithSkill;

  process.stdout.write(`${skillName}\t${sourceWithRef}\n`);
}
NODE
)

echo "⏳ Installing impeccable for: $IMPECCABLE_PROVIDERS" >&2
npx --yes impeccable install \
  --yes \
  --scope=project \
  --providers="$IMPECCABLE_PROVIDERS"

echo "⏳ Linking agent-skills/ into each frontend's skills directory" >&2
./agent-skills/symlink-skills-dirs.sh

echo "⏳ Syncing rule links and hook configs" >&2
node scripts/agent-frontends/syncAgentRules.ts --check=false
node scripts/agent-frontends/syncAgentHooks.ts --check=false
echo "✅ Agent skills, rule links, and hook configs are up to date." >&2

# Font System M2: Docs Match the Shipped Text Fit Model Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task, with `super-wrapper` choosing the execution mode. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the five producer docs an agent reads first describe the paint-measured text fit model that shipped, delete the font implementation plan, and archive the font spec as a historical record.

**Architecture:** Documentation only. Each doc edit is a short Python script that replaces exact anchored text and refuses to write when an anchor does not match once, so the edit cannot drift onto the wrong lines. Bash check scripts under the ignored `.temp/feat-fs-m2-docs/` resolve every backticked token on an added line against the code at a given revision with `git grep`, re-check the behaviour claims, and run the spec's verification table in one pass.

**Tech Stack:** Markdown, Git, Python 3 (standard library only), Bash, ripgrep.

**Spec:** [`docs/superpowers/specs/2026-12-08-font-system-m2-docs-design.md`](../specs/2026-12-08-font-system-m2-docs-design.md) (commit `db3987a68`, signed off).

---

## Ground rules

- **Paths and working directory.** Paths are relative to `apps/ava-video-producer` unless they start with `docs/superpowers` or say "(repository root)". Run each command from `apps/ava-video-producer` unless the step says "from the repository root".
- **Start revision.** `BASE` is `1284906ff` (`1284906ff291cd07028afcd7a5d1ad5bc7058ef7`), the revision the branch was cut from. Every identifier and fact check runs at `1284906ff` first, as the coordinator required, then at `HEAD` and at the merge target `feat/video-producer-font-system`.
- **Never let difftastic answer a check.** The global Git config sets `diff.external difft`. A plain `git diff -U0 ... | grep` then reads difftastic's side-by-side output, finds no `+` lines and passes silently. Every patch-producing `git diff` in this plan passes `--no-ext-diff`. `--stat`, `--shortstat`, `--name-only`, `--name-status` and `--check` do not use the external driver.
- **Multi-stage pipelines live in Bash scripts.** The agent shell is zsh, which does not word-split an unquoted `$VAR` holding several paths, so a pipeline copied with a path variable also passes silently. Task 1 writes the scripts into `.temp/feat-fs-m2-docs/` at the repository root. `.temp/` is ignored (`.gitignore` line 94). Never stage or commit those files.
- **No Markdown formatter.** Never run Prettier, `oxfmt` or `pnpm format` on these files. `*.md` is excluded from both on purpose, and a run would rewrite unrelated tables. No commit hook formats Markdown (`.githooks/pre-commit` only guards `supabase/config.toml`).
- **Out of scope.** Do not edit the `fonts.ts` row of `docs/shared-scene-library.md` (line 171, M3 edits it), the export acknowledgement at `docs/video-theme.md:98` (M3), `docs/scene-api.md:313-318`, `docs/font-system/font-assets.md`, the `README.md` licence section or `docs/theme-coverage/README.md`. Do not edit anything under `docs/roadmaps`, `docs/superpowers/specs`, `docs/superpowers/plans` or `docs/code-walkthroughs`.
- **Use the scripts verbatim.** Each edit script prints one confirmation line. If it exits with `expected 1 match` or `expected 1 line`, the file no longer matches `1284906ff`: stop and escalate to the controller. Do not hand-edit around it.
- **Commits.** Conventional Commit subjects with the `ava-video-producer` scope. Each commit ends with a `Co-Authored-By` trailer naming the model that wrote the commit. The commands below show `Claude Sonnet 5.5`; replace the model name when another model commits. No session or Slack links. Never push.
- **No em dashes** in docs or commit messages.

## Files

| File | Change | Task |
| --- | --- | --- |
| `.temp/feat-fs-m2-docs/*` (repository root, ignored) | Check scripts and the identifier manifest. Never committed | 1 |
| `docs/shared-scene-library.md` | Rows 203 and 207 reworded, row 206 deleted, lines 249-453 replaced by "Stock text fit" | 2 |
| `docs/stock-motion-library.md` | Lines 514-577 replaced by "Text fit in the coordinate and map presets" | 3 |
| `docs/video-theme.md` | Line 92 deleted, lines 102-106 replaced | 4 |
| `docs/scene-api.md` | Lines 52-56 replaced | 5 |
| `docs/video-pipeline.md` | Line 22 `validate` row reworded, one validation check added | 5 |
| `docs/font-system/implementation-plan.md` | Deleted | 6 |
| `docs/font-system/spec.md` | Moved to `docs/superpowers/archive/2026-11-22-video-producer-font-system-design.md` with a historical header | 6 |

## Notes for the reviewer

- **Red and green for docs.** There is no code, so each task's red step is a search that finds the stale statement and its green step is the same search finding nothing, plus a search that finds the new text. The expected output below came from a full dry run of every task, with these exact scripts, in a scratch clone at `db3987a68`. Line numbers are those of that run.
- **Deviation 1: `--no-ext-diff`.** The spec's verification commands use `git diff -U0`. Here they use `git diff --no-ext-diff -U0`, for the reason in Ground rules. Without it the identifier search reports zero tokens.
- **Deviation 2: link check pass condition.** The spec expects no output. At `1284906ff` three relative links on lines M2 does not touch are already broken: `docs/stock-motion-library.md -> ../src/stock/catalog.ts`, `docs/video-pipeline.md -> ../scripts/lib/media.ts` and `docs/video-pipeline.md -> ../src/storyboard/schema.ts`. The plan expects exactly those three before and after, and no new one. Fixing them is outside M2. They are listed under Follow-ups.
- **Deviation 3: archive header wording (needs controller signoff).** The spec's header says the font spec was "proposed and last revised on 2026-11-22" and that "several names below do not exist". Git shows the spec changed after 2026-11-22: one paragraph on 2026-12-04 (`67d12e0d2`) and one table row on 2026-12-07 (`45d53a79a`). Of its backticked names, only `renderTextFit` is absent from `src`, `scripts` and `tests` at `1284906ff` (the other miss, `document.fonts.check`, is a browser API). Task 6 therefore states both facts. The file name keeps `2026-11-22`, the date the design was recorded (`b46666f57`), as decision M2-4 chose. If the controller prefers the spec's header verbatim, replace the `HEADER` string in Task 6 Step 3 with the block in spec section 6. The insert is then one line shorter, so Task 6 Step 4 and Task 7 report 78 insertions instead of 79.
- **Mechanical identifier classification.** The spec asks the implementer to classify each backticked token by hand. Task 1 instead writes a manifest of the 69 tokens the replacement text adds, each with one or two probes (71 in all): a code identifier, a path, a preset id, a theme id, a reason code, a CLI flag, a video subcommand, or a literal in a named file. `m2-check-identifiers.sh` runs the probes at any revision with `git grep` and `git cat-file`, so the check at `1284906ff` does not depend on the working tree. `m2-verify.sh` fails when the edited docs carry a token the manifest lacks.
- **Behaviour claims beyond identifiers.** `m2-check-facts.sh` re-checks 22 claims the replacement text makes, including the eight preset facts the spec lists under section 2, at a given revision. The spec says the implementer drops a section 2 bullet that no longer holds at the merge head. Task 1 Step 5 applies that rule.
- **Line 98 moves.** Deleting line 92 moves the export acknowledgement from line 98 to line 97. Its text is unchanged, which Task 4 Step 3 and Task 7 check.
- **Extra boundary checks.** Task 7 also proves that no changed line touches the `fonts.ts` row or `tests/scenes.test.ts`.

### Task 1: Record the baseline and resolve every new identifier at the start revision

help-me-pick: implement L1 (hours=0.25 cause=known material=familiar stakes=none verified=yes)

High-risk: no

Spec "Live state at the start revision", spec "Risks" (a kept claim stops being true), coordinator condition on decision M2-1.

**Files:**
- Create: `.temp/feat-fs-m2-docs/m2-identifiers.txt`, `m2-check-identifiers.sh`, `m2-check-facts.sh`, `m2-tokens.sh`, `m2-check-links.sh`, `m2-verify.sh` (repository root, ignored)

- [ ] **Step 1: Confirm the start state**

From the repository root:

```sh
git rev-parse --short 1284906ff
git status --short
git diff --name-only 1284906ff HEAD
git config --get diff.external
```

Expected: `1284906ff`. An empty status. The name list holds only `docs/superpowers/plans/2026-12-08-font-system-m2-docs.md` and `docs/superpowers/specs/2026-12-08-font-system-m2-docs-design.md`. `difft`, which is why every patch command here uses `--no-ext-diff`. If the name list holds anything else, stop and escalate.

- [ ] **Step 2: Write the identifier manifest**

From the repository root. Each line is `token|kind|probe`. `m2-check-identifiers.sh` documents the kinds.

```sh
mkdir -p .temp/feat-fs-m2-docs
cat > .temp/feat-fs-m2-docs/m2-identifiers.txt <<'EOF'
--theme|flag|--theme
--theme <id>|flag|--theme
?theme=<id>|in:src/videoThemeEditor/ThemeDraftStorage/ThemeDraftStorage.ts|get("theme")
Caption|code|Caption
CircleNode|code|CircleNode
Eyebrow|code|Eyebrow
FitText|code|FitText
LabelSlots|code|LabelSlots
LiteralDataText|code|LiteralDataText
MeasuredSvgText|code|MeasuredSvgText
Pill|code|Pill
Text|code|Text
TextFitHint|code|TextFitHint
[1e-6, 1e21)|in:src/stock/presets/KernelDensitySpread/getKernelRadiusTextEnvelope/getKernelRadiusTextEnvelope.ts|range.minimum < 1e-6
[1e-6, 1e21)|in:src/stock/presets/KernelDensitySpread/getKernelRadiusTextEnvelope/getKernelRadiusTextEnvelope.ts|range.maximum >= 1e21
bounds|in:src/stock/textFit/textFit.types.ts|bounds?: StockTextRectangle
breakLongWords|code|breakLongWords
choropleth-class-breaks|preset|choropleth-class-breaks
classic|theme|classic
classicReference|code|classicReference
classicValidation|code|classicValidation
color|in:src/stock/primitives/LiteralDataText/LiteralDataText.tsx|{ value, x, y, color, slotContext }
container|in:src/stock/textFit/textFit.types.ts|container?: TextFitContainer
coordinate-frame-registration|preset|coordinate-frame-registration
coordinate-quality-triage|preset|coordinate-quality-triage
displayPolicy: "literal-data"|in:src/stock/primitives/LiteralDataText/getLiteralDataTextSlot.ts|displayPolicy: "literal-data"
envelopeTexts|code|envelopeTexts
fieldPath|code|fieldPath
fit|in:src/stock/graphics-common/Text.tsx|fit?: TextFitHint
frameCoverage|code|frameCoverage
getChartCounterRange|code|getChartCounterRange
getCircleNodeLabelPositions|code|getCircleNodeLabelPositions
getCounterEnvelopeTexts|code|getCounterEnvelopeTexts
getKernelRadiusTextEnvelope|code|getKernelRadiusTextEnvelope
getLiteralDataTextSlot|code|getLiteralDataTextSlot
getPillTextSlot|code|getPillTextSlot
getRadialNodes|code|getRadialNodes
getRenderedTextFitReport|code|getRenderedTextFitReport
getTextLayoutFromText|code|getTextLayoutFromText
kernel-density-spread|preset|kernel-density-spread
map-cluster-unfold|preset|map-cluster-unfold
measureSlotForPaint|code|measureSlotForPaint
normalizeWhitespace|code|normalizeWhitespace
plan|command|plan
preview|command|preview
proportional-symbol-area|preset|proportional-symbol-area
public/|path|public
render|command|render
rough-box|reason|rough-box
sketch.box|code|sketch.box
sketch.shape|code|sketch.shape
slotContext|code|slotContext
slotId|code|slotId
src/stock/textFit/textFit.types.ts|path|src/stock/textFit/textFit.types.ts
src/videoTheme/builtInVideoThemes/__tests__/studioFontAdmission.integration.test.ts|path|src/videoTheme/builtInVideoThemes/__tests__/studioFontAdmission.integration.test.ts
unsupported-geometry|reason|unsupported-geometry
unsupported-numeric-domain|reason|unsupported-numeric-domain
validate|command|validate
value|in:src/stock/primitives/LiteralDataText/LiteralDataText.tsx|{ value, x, y, color, slotContext }
video validate|path|scripts/video/validate.ts
video validate|command|validate
wrapTextToLines|code|wrapTextToLines
x|in:src/stock/primitives/LiteralDataText/LiteralDataText.tsx|{ value, x, y, color, slotContext }
y|in:src/stock/primitives/LiteralDataText/LiteralDataText.tsx|{ value, x, y, color, slotContext }
{policy: "target", text}|in:src/stock/contracts/stockTextLayout/stockTextLayout.types.ts|policy: "target"; text: string
{policy: "unbounded"}|in:src/stock/contracts/stockTextLayout/stockTextLayout.types.ts|policy: "unbounded"
·|in:src/stock/primitives/LiteralDataText|·
↵|in:src/stock/primitives/LiteralDataText|↵
⇥|in:src/stock/primitives/LiteralDataText|⇥
␍|in:src/stock/primitives/LiteralDataText|␍
␣|in:src/stock/primitives/LiteralDataText|␣
EOF
```

The rewritten rows 203 and 207 of `docs/shared-scene-library.md` are whole added lines, so their unchanged tokens (`breakLongWords`, `value`, the whitespace markers and so on) are probed too.

- [ ] **Step 3: Write the identifier checker**

From the repository root:

```sh
cat > .temp/feat-fs-m2-docs/m2-check-identifiers.sh <<'EOF'
#!/usr/bin/env bash
# Resolves backticked doc tokens against the code at one revision.
# Usage, from apps/ava-video-producer:
#   bash m2-check-identifiers.sh <rev> --all     probe every manifest row
#   <token list> | bash m2-check-identifiers.sh <rev>   probe the listed tokens
set -u
REV="$1"
MODE="${2:-stdin}"
MANIFEST="$(cd "$(dirname "$0")" && pwd)/m2-identifiers.txt"

probe() {
  local kind="$1" value="$2"
  case "$kind" in
    code) git grep -q -F -w -e "$value" "$REV" -- src scripts tests ;;
    path) git cat-file -e "$REV:./$value" 2>/dev/null ;;
    preset) git grep -q -F -e "\"$value\"" "$REV" -- src/stock ;;
    theme) git cat-file -e "$REV:./themes/$value.theme.json" 2>/dev/null ;;
    reason) git grep -q -F -e "\"$value\"" "$REV" -- \
      src/textMetrics/textMetrics.constants.ts \
      src/stock/contracts/stockTextLayout/stockTextLayout.types.ts ;;
    flag) git grep -q -F -e "$value" "$REV" -- scripts/video/parseArgs.ts ;;
    command) git grep -q -F -e "\"$value\"" "$REV" -- scripts/video/runVideoCommand.ts ;;
    in:*) git grep -q -F -e "$value" "$REV" -- "${kind#in:}" ;;
    *) return 2 ;;
  esac
}

if [ "$MODE" = "--all" ]; then
  TOKENS="$(cut -d'|' -f1 "$MANIFEST" | LC_ALL=C sort -u)"
else
  TOKENS="$(LC_ALL=C sort -u)"
fi

git rev-parse --verify -q "$REV^{commit}" >/dev/null || { echo "unknown revision $REV"; exit 2; }
tokens=0 probes=0 failures=0
while IFS= read -r token; do
  [ -n "$token" ] || continue
  tokens=$((tokens + 1))
  rows="$(awk -F'|' -v t="$token" '$1 == t' "$MANIFEST")"
  if [ -z "$rows" ]; then
    echo "UNCLASSIFIED  $token"
    failures=$((failures + 1))
    continue
  fi
  while IFS='|' read -r _ kind value; do
    probes=$((probes + 1))
    if probe "$kind" "$value"; then
      echo "PASS  $token  [$kind] $value"
    else
      echo "FAIL  $token  [$kind] $value"
      failures=$((failures + 1))
    fi
  done <<< "$rows"
done <<< "$TOKENS"
echo "identifiers at $(git rev-parse --short "$REV"): $tokens tokens, $probes probes, $failures failures"
[ "$failures" -eq 0 ]
EOF
```

- [ ] **Step 4: Write the fact checker**

From the repository root:

```sh
cat > .temp/feat-fs-m2-docs/m2-check-facts.sh <<'EOF'
#!/usr/bin/env bash
# Re-checks the behaviour claims behind the M2 replacement text at one revision.
# Usage, from apps/ava-video-producer: bash m2-check-facts.sh <rev>
set -u
REV="$1"
P=src/stock/presets
failures=0

check() {
  local label="$1" expect="$2" pattern="$3"
  shift 3
  local found=absent
  if git grep -q -F -e "$pattern" "$REV" -- "$@"; then found=present; fi
  if [ "$found" = "$expect" ]; then
    echo "PASS  $label"
  else
    echo "FAIL  $label: expected '$pattern' $expect in $*"
    failures=$((failures + 1))
  fi
}

git rev-parse --verify -q "$REV^{commit}" >/dev/null || { echo "unknown revision $REV"; exit 2; }

# docs/shared-scene-library.md, "Stock text fit"
check "envelopeTexts holds at most 64 strings" present "slot.envelopeTexts.length > 64" \
  src/stock/contracts/stockTextLayout/getSingleLineTextEnvelope.ts
check "frame coverage is sampled or all" present 'export type TextFitFrameCoverage = "sampled" | "all";' \
  src/stock/textFit/getRenderedTextFitReport/getRenderedTextFitReport.tsx
check "rough refusal returns before Classic" present "_getGenericPreflightIssues" \
  src/stock/contracts/stockTextLayout/getStockTextLayoutFromSlot.ts

# docs/stock-motion-library.md, "Text fit in the coordinate and map presets"
check "axis numbers carry no Classic reference" absent "classicReference" \
  $P/CoordinateFrameRegistration/RegistrationAxes.tsx
check "triage coordinates use LabelSlots" present "LabelSlots" \
  $P/CoordinateQualityTriage/CoordinateRowSource/CoordinateRowLabels.tsx
check "map member IDs build the literal slot" present "getLiteralDataTextSlot" \
  $P/MapClusterUnfold/PointId.tsx
check "map member IDs paint LiteralDataText" present "LiteralDataText" \
  $P/MapClusterUnfold/PointId.tsx
check "triage counts list their states" present "envelopeTexts" \
  $P/CoordinateQualityTriage/TriageOutcomeCount.tsx
check "map badges list their states" present "envelopeTexts" \
  $P/MapClusterUnfold/LocationCounts/LocationBadgeValue.tsx
check "kernel radius lists its states" present "envelopeTexts" \
  $P/KernelDensitySpread/getKernelRadiusTextEnvelope/getKernelRadiusTextEnvelope.ts
check "kernel radius reports its numeric domain" present '"unsupported-numeric-domain"' \
  $P/KernelDensitySpread/getKernelRadiusTextEnvelope/getKernelRadiusTextEnvelope.ts
check "choropleth refuses a rough box" present '"rough-box"' \
  $P/ChoroplethClassBreaks/MissingClassKey.tsx
check "map roster refuses a rough shape" present '"rough-shape"' \
  $P/MapClusterUnfold/PointRoster.tsx

# docs/video-theme.md, "Studio theme catalog coverage"
check "Atlas lists every catalog failure" present "View all errors" \
  src/gallery/MotionGallery/MotionCatalogErrors/CatalogErrorsToolbar.tsx
check "admission test fails when a known exception fits" present "remove from KNOWN_SVG_OVERLAP_PRESETS" \
  src/videoTheme/builtInVideoThemes/__tests__/studioFontAdmission.integration.test.ts

# docs/scene-api.md
check "Classic scene text refuses unfit copy" present "Text cannot fit legibly" \
  src/textMetrics/compatibility/ClassicTextMetrics/classicStageTextHelpers.ts
check "curated scene text refuses unfit copy" present "Text cannot fit legibly" \
  src/scenes/layout/fitGenericTextLines.ts
check "curated scene text is measured from committed metrics" present "getTextLayoutFromText" \
  src/scenes/layout/fitGenericTextLines.ts

# docs/video-pipeline.md
check "validate checks every frame" present 'frameCoverage: "all"' scripts/video/validate.ts
check "only validate, preview and render take --theme" present 'command === "validate" ||' \
  scripts/video/parseArgs.ts
check "failures name item, field, slot and token" present '${issue.item}: ${issue.field} (${issue.slotId}, ${issue.tokenPath})' \
  src/showcase/textFit/TextFitPreflightError.ts
check "the theme defaults to classic" present 'options.theme ?? "classic"' \
  scripts/video/runVideoCommand.ts

echo "facts at $(git rev-parse --short "$REV"): $failures failures"
[ "$failures" -eq 0 ]
EOF
```

- [ ] **Step 5: Write the token lister, link checker and verifier**

From the repository root:

```sh
cat > .temp/feat-fs-m2-docs/m2-tokens.sh <<'EOF'
#!/usr/bin/env bash
# Lists the backticked tokens on lines added to the five M2 docs since the
# start revision. Run from apps/ava-video-producer.
set -uo pipefail
git diff --no-ext-diff -U0 1284906ff -- \
  docs/shared-scene-library.md docs/stock-motion-library.md \
  docs/video-theme.md docs/scene-api.md docs/video-pipeline.md \
  | grep '^+[^+]' | grep -o '`[^`]*`' | tr -d '`' | LC_ALL=C sort -u
EOF
cat > .temp/feat-fs-m2-docs/m2-check-links.sh <<'EOF'
#!/usr/bin/env bash
# Prints each relative link target in the M2 docs that does not exist.
# Run from the repository root. Files that do not exist yet are skipped.
set -u
for f in \
  apps/ava-video-producer/docs/shared-scene-library.md \
  apps/ava-video-producer/docs/stock-motion-library.md \
  apps/ava-video-producer/docs/video-theme.md \
  apps/ava-video-producer/docs/scene-api.md \
  apps/ava-video-producer/docs/video-pipeline.md \
  apps/ava-video-producer/docs/font-system/spec.md \
  docs/superpowers/archive/2026-11-22-video-producer-font-system-design.md; do
  [ -f "$f" ] || continue
  grep -o '](\([^)]*\))' "$f" | sed -E 's/^\]\(//; s/\)$//; s/#.*//' \
    | grep -v -E '^(https?:|mailto:|$)' | sort -u | while read -r target; do
      [ -e "$(dirname "$f")/$target" ] || echo "BROKEN $f -> $target"
    done
done
echo "link check done"
EOF
cat > .temp/feat-fs-m2-docs/m2-verify.sh <<'EOF'
#!/usr/bin/env bash
# Runs the M2 verification table. Usage, from the repository root:
#   bash .temp/feat-fs-m2-docs/m2-verify.sh [merge-target-ref]
set -u
BASE=1284906ff
APP=apps/ava-video-producer
DIR="$(cd "$(dirname "$0")" && pwd)"
DOCS=(docs/shared-scene-library.md docs/stock-motion-library.md docs/video-theme.md
  docs/scene-api.md docs/video-pipeline.md)
ARCHIVE=docs/superpowers/archive/2026-11-22-video-producer-font-system-design.md
REVS=("$BASE" HEAD)
[ $# -gt 0 ] && REVS+=("$1")

added_lines() {
  (cd "$APP" && git diff --no-ext-diff -U0 "$BASE" -- "$@" | grep '^+[^+]')
}

echo "== 1. identifier search"
(cd "$APP" && bash "$DIR/m2-tokens.sh") > "$DIR/m2-tokens.out"
diff <(cut -d'|' -f1 "$DIR/m2-identifiers.txt" | LC_ALL=C sort -u) "$DIR/m2-tokens.out" \
  && echo "token set matches the manifest"
for rev in "${REVS[@]}"; do
  out="$DIR/m2-identifiers-$(git rev-parse --short "$rev").out"
  (cd "$APP" && bash "$DIR/m2-check-identifiers.sh" "$rev" < "$DIR/m2-tokens.out") > "$out"
  grep -v '^PASS' "$out"
done

echo "== 1b. behaviour facts"
for rev in "${REVS[@]}"; do
  (cd "$APP" && bash "$DIR/m2-check-facts.sh" "$rev") | grep -v '^PASS'
done

echo "== 2. stale phrases"
(cd "$APP" && rg -n -i "registered producer|slot producer|pure producer|legacy-neighbor|declared text slots|neighboring text ink|generic clearance|themed parser|text contracts|text inventor|144/170|143/170|758" "${DOCS[@]}") \
  || echo "no stale phrase"

echo "== 3. M3 boundary"
echo "added lines naming filmFontSignature: $(added_lines docs/video-theme.md | grep -c filmFontSignature)"
echo "video-theme.md lines naming filmFontSignature: $(grep -c filmFontSignature "$APP/docs/video-theme.md")"
echo "added lines restating M3 terms: $(added_lines "${DOCS[@]}" | grep -c -i -E "signature|fontDependencies|font closure|font-dependenc|font binding")"
echo "changed lines naming fonts.ts: $(cd "$APP" && git diff --no-ext-diff -U0 "$BASE" -- docs/shared-scene-library.md | grep '^[-+][^-+]' | grep -c 'fonts.ts')"
echo "changed lines naming tests/scenes.test.ts: $(cd "$APP" && git diff --no-ext-diff -U0 "$BASE" -- docs/scene-api.md | grep '^[-+][^-+]' | grep -c 'tests/scenes.test.ts')"

echo "== 4. plan deleted, spec archived"
test ! -e "$APP/docs/font-system/implementation-plan.md" && echo "plan deleted"
test ! -e "$APP/docs/font-system/spec.md" && echo "spec moved"
sed -n 3p "$ARCHIVE" | grep -q -F '> **Historical record, not current instructions.**' && echo "header present"
git diff --name-status -M "$BASE" -- "$APP/docs/font-system" docs/superpowers/archive

echo "== 5. no current reference to either file"
rg -n "font-system/(spec|implementation-plan)\.md" --hidden -g '!.git' -g '!node_modules' \
  -g '!docs/superpowers/**' -g '!docs/roadmaps/**' -g '!docs/code-walkthroughs/**' . \
  || echo "no reference"

echo "== 6. relative links"
bash "$DIR/m2-check-links.sh"

echo "== 7. Markdown format"
git diff --check "$BASE" && echo "no whitespace error"
echo "added lines with an em dash: $(git diff --no-ext-diff -M -U0 "$BASE" | grep '^+' | grep -c "$(printf '\342\200\224')")"
grep -n -F -e "| API  " -e "gives a run the slot and field a failure names" \
  -e 'builds its `displayPolicy' "$APP/docs/shared-scene-library.md" | awk -F'|' '{print "shared-scene-library.md:" $1 " pipes=" NF-1}'
grep -n -F -e "| Command | Behavior" -e '| `validate` |' "$APP/docs/video-pipeline.md" \
  | awk -F'|' '{print "video-pipeline.md:" $1 " pipes=" NF-1}'

echo "== 8. files changed since $BASE"
git diff --name-only -M "$BASE"

echo "== 9. size"
git diff --shortstat -M "$BASE" -- "$APP/docs" docs/superpowers/archive
git diff --shortstat -M "$BASE"
EOF
git status --short
git check-ignore -q .temp/feat-fs-m2-docs/m2-verify.sh && echo ignored
```

Expected: an empty status, then `ignored`.

- [ ] **Step 6: Resolve every new identifier at the start revision**

```sh
bash ../../.temp/feat-fs-m2-docs/m2-check-identifiers.sh 1284906ff --all > ../../.temp/feat-fs-m2-docs/m2-identifiers-baseline.out
tail -1 ../../.temp/feat-fs-m2-docs/m2-identifiers-baseline.out
grep -v '^PASS' ../../.temp/feat-fs-m2-docs/m2-identifiers-baseline.out
```

Expected: `identifiers at 1284906ff: 69 tokens, 71 probes, 0 failures`, printed by both commands, and nothing else. Keep `m2-identifiers-baseline.out`: its 71 `PASS` lines are the token table the spec asks the implementation report to record.

- [ ] **Step 7: Re-check the behaviour claims at the start revision**

```sh
bash ../../.temp/feat-fs-m2-docs/m2-check-facts.sh 1284906ff
```

Expected: 22 `PASS` lines, then `facts at 1284906ff: 0 failures`.

- [ ] **Step 8: Re-check at the merge target**

```sh
git rev-parse --short feat/video-producer-font-system
```

If it prints `1284906ff`, Steps 6 and 7 already cover the merge target. Otherwise run both again with `feat/video-producer-font-system` in place of `1284906ff`. Stop rule for any `FAIL` there:

- One of the eight checks under `# docs/stock-motion-library.md` in `m2-check-facts.sh`: drop the matching bullet from the Task 3 replacement (spec section 2 allows this), and record which and why in the report.
- Anything else: stop and escalate to the controller before editing any doc.

- [ ] **Step 9: Record the red state of the final checks**

```sh
rg -c -i "registered producer|slot producer|pure producer|legacy-neighbor|declared text slots|neighboring text ink|generic clearance|themed parser|text contracts|text inventor|144/170|143/170|758" docs/shared-scene-library.md docs/stock-motion-library.md docs/video-theme.md docs/scene-api.md docs/video-pipeline.md
```

Expected (order may vary): `docs/video-theme.md:5`, `docs/stock-motion-library.md:5`, `docs/shared-scene-library.md:6`.

From the repository root:

```sh
bash .temp/feat-fs-m2-docs/m2-check-links.sh
```

Expected, exactly:

```text
BROKEN apps/ava-video-producer/docs/stock-motion-library.md -> ../src/stock/catalog.ts
BROKEN apps/ava-video-producer/docs/video-pipeline.md -> ../scripts/lib/media.ts
BROKEN apps/ava-video-producer/docs/video-pipeline.md -> ../src/storyboard/schema.ts
link check done
```

These three are pre-existing (Notes, deviation 2). No commit in this task.

### Task 2: Replace the declared-slot prose in the shared scene library

help-me-pick: implement L1 (hours=0.25 cause=known material=familiar stakes=none verified=yes)

High-risk: no

Spec section 1, goals 1 and 2.

**Files:**
- Modify: `docs/shared-scene-library.md:203`, `:206` (deleted), `:207`, `:249-453`

- [ ] **Step 1: Red: find the stale statements**

```sh
rg -n -i -e 'registered producer|pure producer|producer identity|Producers supply|legacy-neighbor|declared text slots|declared slots|complete text inventory|neighboring text ink|unsupportedNeighbors|getEyebrowTextSlot|getCaptionTextSlot|theme admission' docs/shared-scene-library.md | cut -d: -f1 | tr '\n' ' '; echo
rg -c -F '### Stock text fit' docs/shared-scene-library.md
```

Expected: `203 206 207 256 257 276 287 302 322 333 407 439 446`, then nothing from the second command.

- [ ] **Step 2: Apply the replacement**

The new subsection is spec section 1's "Stock text fit" block, verbatim. The script also rewrites the two sentences in rows 203 and 207 and deletes row 206, as spec section 1 "Replacement" lists.

```sh
python3 - <<'PY'
from pathlib import Path

PATH = Path("docs/shared-scene-library.md")

STOCK_TEXT_FIT = r'''### Stock text fit

Stock presets check text where they paint it. [Stock text fit](font-system/paint-measured-conversion.md)
is the authoring guide. This section lists the shared pieces it relies on.

- **Text primitives.** `Text`, `FitText`, `Pill`, `Eyebrow`, `Caption`, `CircleNode`
  and `MeasuredSvgText` report the run they paint when preflight renders the graphic,
  and refuse the same run while drawing. `getRenderedTextFitReport` renders
  sampled frames while a film is edited and every frame when it is validated or exported
  (`frameCoverage`).
- **The `fit` hint.** `TextFitHint` (`src/stock/textFit/textFit.types.ts`) gives a run a
  `slotId` and `fieldPath`, so a failure names the input field. It can also state a
  `bounds` rectangle or a rounded `container` the run must stay inside, `envelopeTexts`
  for animated states, and the Classic admission rule (`classicReference`,
  `classicValidation`).
- **Measured runs for drawing.** `measureSlotForPaint` returns the measured run for a
  caret, an underline or a grid of cells. `MeasuredSvgText` paints through it.
- **Shared geometry.** Drawing and preflight read label positions from the same helpers,
  such as `getPillTextSlot`, `getCircleNodeLabelPositions` and `getRadialNodes`.
- **Animated text.** `envelopeTexts` lists at most 64 strings under one slot. Every string
  is checked and the current one is painted. `getChartCounterRange` bounds a chart
  counter's reveal and travel range, and `getCounterEnvelopeTexts` derives formatter
  witnesses for that range. `classicValidation` keeps Classic's rule:
  `{policy: "target", text}` measures one frozen string against `classicReference`, and
  `{policy: "unbounded"}` adds no Classic width check.
- **Kernel radius domain.** `getKernelRadiusTextEnvelope` covers finite positive radius
  ranges in `[1e-6, 1e21)`. A range outside it, including one that crosses zero, reports
  `unsupported-numeric-domain`.
- **Rough outlines.** Under a curated theme, text drawn inside a rough `sketch.box` or
  `sketch.shape` reports `unsupported-geometry` (for example `rough-box`), because a rough
  outline has no measured interior. Classic does not apply this check.
- **Not checked.** Neighbouring text and shapes. A label that fits its own box can still
  overlap another one, so read the drawing.'''


def replace_once(text, old, new):
    count = text.count(old)
    if count != 1:
        raise SystemExit(f"expected 1 match, found {count}: {old[:70]!r}")
    return text.replace(old, new)


def index_once(lines, wanted, starts_with=False):
    hits = [
        i
        for i, line in enumerate(lines)
        if (line.startswith(wanted) if starts_with else line == wanted)
    ]
    if len(hits) != 1:
        raise SystemExit(f"expected 1 line, found {len(hits)}: {wanted[:70]!r}")
    return hits[0]


text = PATH.read_text(encoding="utf-8")
text = replace_once(
    text,
    "Optional `slotContext` carries producer identity into diagnostics.",
    "A `fit` hint or `slotContext` gives a run the slot and field a failure names.",
)
text = replace_once(
    text,
    'Pure `getLiteralDataTextSlot({theme,...geometry})` declares `displayPolicy: "literal-data"` for stock preflight and optional drawing context. Producers supply actual width and local bounds; generic validates all paint.',
    '`getLiteralDataTextSlot` builds its `displayPolicy: "literal-data"` slot, which the primitive reports to preflight when it paints.',
)
lines = text.split("\n")
del lines[index_once(lines, "| Original interface slots |", starts_with=True)]
start = index_once(lines, "Shared header geometry is renderer-free in")
end = index_once(
    lines, "landmark numbers retain their historically unbounded classic admission."
)
if end - start != 204:
    raise SystemExit(f"expected a 205-line range, found {end - start + 1}")
lines[start : end + 1] = STOCK_TEXT_FIT.split("\n")
PATH.write_text("\n".join(lines), encoding="utf-8")
print(f"replaced lines {start + 2}-{end + 2} of the original file")
PY
```

Expected: `replaced lines 249-453 of the original file`.

- [ ] **Step 3: Green: the stale statements are gone and the new text is in place**

```sh
rg -n -i -e 'registered producer|pure producer|producer identity|Producers supply|legacy-neighbor|declared text slots|declared slots|complete text inventory|neighboring text ink|unsupportedNeighbors|getEyebrowTextSlot|getCaptionTextSlot|theme admission' docs/shared-scene-library.md
rg -n -F -e '### Stock text fit' -e 'gives a run the slot and field a failure names' -e 'builds its `displayPolicy' docs/shared-scene-library.md | cut -c1-30
wc -l < docs/shared-scene-library.md
git diff --no-ext-diff -U0 1284906ff -- docs/shared-scene-library.md | grep -c 'fonts.ts'
bash ../../.temp/feat-fs-m2-docs/m2-tokens.sh | bash ../../.temp/feat-fs-m2-docs/m2-check-identifiers.sh 1284906ff | tail -1
```

Expected:

- The first command prints nothing.
- The second prints lines `203:`, `206:` and `248:### Stock text fit`.
- `316`.
- `0`: the `fonts.ts` row at line 171 is untouched.
- `identifiers at 1284906ff: 50 tokens, 51 probes, 0 failures`.

Read lines 240-290 once: the contracts table ends, a blank line, the new subsection, a blank line, then "The [usage reference](stock-motion-library.md) documents transport", which stays.

- [ ] **Step 4: Commit**

```sh
git add docs/shared-scene-library.md
git commit -m "docs(ava-video-producer): describe stock text fit in the shared scene library" -m "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>"
```

### Task 3: Replace the coordinate and map preset text certificates

help-me-pick: implement L1 (hours=0.2 cause=known material=familiar stakes=none verified=yes)

High-risk: no

Spec section 2, goals 1 and 2.

**Files:**
- Modify: `docs/stock-motion-library.md:514-577` (the end of the file)

- [ ] **Step 1: Red: find the stale statements**

```sh
rg -n -i -e 'themed parser|themed parsing|text contracts|text inventor|generic clearance|Node-only|collision freedom|neighboring text|certificate' docs/stock-motion-library.md | cut -d: -f1 | tr '\n' ' '; echo
rg -c -F '### Text fit in the coordinate and map presets' docs/stock-motion-library.md
```

Expected: `516 517 529 530 537 543 550 571 576 577`, then nothing from the second command.

- [ ] **Step 2: Apply the replacement**

The new subsection is spec section 2's block, verbatim, minus any bullet Task 1 Step 8 dropped.

```sh
python3 - <<'PY'
from pathlib import Path

PATH = Path("docs/stock-motion-library.md")

PRESET_TEXT_FIT = r'''### Text fit in the coordinate and map presets

`coordinate-frame-registration`, `coordinate-quality-triage`, `map-cluster-unfold`,
`choropleth-class-breaks`, `kernel-density-spread` and `proportional-symbol-area` check
their text where they paint it, like every stock preset (see
[stock text fit](font-system/paint-measured-conversion.md)). Their schemas check structure
only. What is particular to them:

- Raw numbers that Classic never bounded, such as axis ends, keys and counts, stay
  unbounded under Classic.
- Triage coordinate strings keep `LabelSlots` normalization. Map member IDs keep the
  `LiteralDataText` marker and underline policy.
- Animated counts and the kernel radius list the states they can take in `envelopeTexts`.
  The kernel radius covers finite positive ranges in `[1e-6, 1e21)` and reports
  `unsupported-numeric-domain` outside them.
- Under a curated theme, text inside a rough box or shape reports `unsupported-geometry`.
- Neighbouring text and shapes are not checked.'''


def index_once(lines, wanted):
    hits = [i for i, line in enumerate(lines) if line == wanted]
    if len(hits) != 1:
        raise SystemExit(f"expected 1 line, found {len(hits)}: {wanted[:70]!r}")
    return hits[0]


lines = PATH.read_text(encoding="utf-8").split("\n")
start = index_once(lines, "### Coordinate registration text validation")
end = index_once(lines, "whole-scene intro travel or claim global collision freedom.")
if end - start != 63 or lines[end + 1 :] != [""]:
    raise SystemExit("expected lines 514-577 to end the file")
lines[start : end + 1] = PRESET_TEXT_FIT.split("\n")
PATH.write_text("\n".join(lines), encoding="utf-8")
print(f"replaced lines {start + 1}-{end + 1}")
PY
```

Expected: `replaced lines 514-577`.

- [ ] **Step 3: Green**

```sh
rg -n -i -e 'themed parser|themed parsing|text contracts|text inventor|generic clearance|Node-only|collision freedom|neighboring text|certificate' docs/stock-motion-library.md
rg -c -F '### Text fit in the coordinate and map presets' docs/stock-motion-library.md
rg -n -F 'Its generic profile measures visible markers' docs/stock-motion-library.md | cut -d: -f1
wc -l < docs/stock-motion-library.md
bash ../../.temp/feat-fs-m2-docs/m2-tokens.sh | bash ../../.temp/feat-fs-m2-docs/m2-check-identifiers.sh 1284906ff | tail -1
```

Expected: nothing, `1`, `319` (the kept `LiteralDataText` paragraph), `530`, then `identifiers at 1284906ff: 57 tokens, 58 probes, 0 failures`.

- [ ] **Step 4: Commit**

```sh
git add docs/stock-motion-library.md
git commit -m "docs(ava-video-producer): describe text fit in the coordinate and map presets" -m "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>"
```

### Task 4: Drop the legacy neighbour rule and the Studio coverage counts

help-me-pick: implement L1 (hours=0.2 cause=known material=familiar stakes=none verified=yes)

High-risk: no

Spec section 3, decisions M2-2 and M2-3, goals 2 and 3.

**Files:**
- Modify: `docs/video-theme.md:92` (deleted), `:102-106`. Line 98 is M3's and stays unchanged.

- [ ] **Step 1: Red**

```sh
rg -n -i -e 'legacy-neighbor|Mixed-profile neighbors|144/170|143/170|758|strict generic clearance|Reconciled against' docs/video-theme.md | cut -d: -f1 | tr '\n' ' '; echo
rg -n -F filmFontSignature docs/video-theme.md | cut -d: -f1
```

Expected: `92 102 104 105 106`, then `98`.

- [ ] **Step 2: Apply the replacement**

The new body is spec section 3's block, verbatim. The heading at line 100 stays.

```sh
python3 - <<'PY'
from pathlib import Path

PATH = Path("docs/video-theme.md")

COVERAGE = r'''The Studio themes are not advertised as fitting every preset and fixture. To see the
current outcome for a theme, open the Motion Atlas with `?theme=<id>`. Its background
catalog report checks every stock default and declared fixture under that theme, and
**View all errors** lists each failure.
`src/videoTheme/builtInVideoThemes/__tests__/studioFontAdmission.integration.test.ts`
fails when a stock default stops fitting either Studio theme, and when a preset it lists
as a known exception starts fitting. Further curated families are admitted one at a time after
asset, metric and oracle verification. Runtime uploads, arbitrary variable axes and
non-Latin shaping remain future work.'''


def index_once(lines, prefix):
    hits = [i for i, line in enumerate(lines) if line.startswith(prefix)]
    if len(hits) != 1:
        raise SystemExit(f"expected 1 line, found {len(hits)}: {prefix!r}")
    return hits[0]


lines = PATH.read_text(encoding="utf-8").split("\n")
start = index_once(lines, "Reconciled against the current Atlas (")
end = index_once(lines, "- Because `26` (`figtree-studio`) and `27` (`inter-studio`)")
if end - start != 4 or lines[start - 2] != "### Studio theme catalog coverage":
    raise SystemExit("expected lines 102-106 under the Studio coverage heading")
lines[start : end + 1] = COVERAGE.split("\n")
del lines[index_once(lines, "- **Mixed-profile neighbors:**")]
PATH.write_text("\n".join(lines), encoding="utf-8")
print(f"replaced lines {start + 1}-{end + 1}, deleted line 92")
PY
```

Expected: `replaced lines 102-106, deleted line 92`.

- [ ] **Step 3: Green, and the M3 line is untouched**

```sh
rg -n -i -e 'legacy-neighbor|Mixed-profile neighbors|144/170|143/170|758|strict generic clearance|Reconciled against' docs/video-theme.md
rg -n -F filmFontSignature docs/video-theme.md | cut -d: -f1
git diff --no-ext-diff -U0 1284906ff -- docs/video-theme.md | grep '^@@' | cut -c1-24
git diff --no-ext-diff -U0 1284906ff -- docs/video-theme.md | grep -c filmFontSignature
bash ../../.temp/feat-fs-m2-docs/m2-tokens.sh | bash ../../.temp/feat-fs-m2-docs/m2-check-identifiers.sh 1284906ff | tail -1
```

Expected:

- The first command prints nothing.
- `97`: the export acknowledgement moved up one line with the deleted bullet. Its text is unchanged.
- Exactly two hunks, `@@ -92 +91,0 @@` and `@@ -102,5 +101,9 @@`. Lines 93-101 of the old file, including line 98, are not in any hunk.
- `0`.
- `identifiers at 1284906ff: 59 tokens, 60 probes, 0 failures`.

- [ ] **Step 4: Commit**

```sh
git add docs/video-theme.md
git commit -m "docs(ava-video-producer): drop the legacy neighbour rule and Studio coverage counts" -m "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>"
```

### Task 5: Describe themed text fit for storyboard authors

help-me-pick: implement L1 (hours=0.2 cause=known material=familiar stakes=none verified=yes)

High-risk: no

Spec sections 4 and 5, goal 1.

**Files:**
- Modify: `docs/scene-api.md:52-56`
- Modify: `docs/video-pipeline.md:22`, `:39-41`

- [ ] **Step 1: Red**

```sh
rg -n -F 'not a browser font-measurement service' docs/scene-api.md | cut -d: -f1
rg -c -F -e '--theme' docs/video-pipeline.md
rg -n -F 'tests/scenes.test.ts' docs/scene-api.md | cut -d: -f1
```

Expected: `53`, nothing (the pipeline doc never mentions `--theme`), then `313`.

- [ ] **Step 2: Apply the replacements**

The scene API paragraph is spec section 4's block. The pipeline row and check are spec section 5's two bullets. All verbatim.

```sh
python3 - <<'PY'
from pathlib import Path

OLD_HEADING_NOTE = """Keep heading copy short. Font fitting is a conservative character-width estimate,
not a browser font-measurement service. Text that cannot fit at a readable size
throws with an instruction to shorten it or split it across scenes. Rendering
and contact-sheet inspection remain required, particularly for long labels,
non-Latin scripts, and dense graphs."""

NEW_HEADING_NOTE = """Keep heading copy short. Under Classic, font fitting is a conservative character-width
estimate. Under a curated theme, scene text is measured with the curated face's committed
font metrics (`getTextLayoutFromText`), not by a browser. Either way, text that cannot fit
at a readable size throws with an instruction to shorten it or split it across scenes,
and `video validate` reports it with the field it came from before anything renders.
Rendering and contact-sheet inspection remain required, particularly for long labels,
non-Latin scripts, and dense graphs."""

OLD_VALIDATE_ROW = "| `validate` | Parses the strict schema, resolves every asset under `public/`, probes visual/audio streams and checks media timing | Console validation summary |"

NEW_VALIDATE_ROW = "| `validate` | Checks that every shot's and caption's text fits on every frame under `--theme <id>` (default `classic`), parses the strict schema in that theme, resolves every asset under `public/`, probes visual/audio streams and checks media timing | Console validation summary |"

OLD_FIRST_CHECK = """Validation checks:

- Media shots have a visual stream."""

NEW_FIRST_CHECK = """Validation checks:

- Every shot's and caption's text fits under the chosen theme on every frame. A failure stops the command before any media is probed and lists the item, field, slot and theme token of each issue. `preview` and `render` run the same checks first and also take `--theme`. `plan` runs them under `classic`.
- Media shots have a visual stream."""


def replace_once(path, old, new):
    text = path.read_text(encoding="utf-8")
    count = text.count(old)
    if count != 1:
        raise SystemExit(f"{path}: expected 1 match, found {count}: {old[:60]!r}")
    path.write_text(text.replace(old, new), encoding="utf-8")


replace_once(Path("docs/scene-api.md"), OLD_HEADING_NOTE, NEW_HEADING_NOTE)
replace_once(Path("docs/video-pipeline.md"), OLD_VALIDATE_ROW, NEW_VALIDATE_ROW)
replace_once(Path("docs/video-pipeline.md"), OLD_FIRST_CHECK, NEW_FIRST_CHECK)
print("scene-api.md and video-pipeline.md updated")
PY
```

Expected: `scene-api.md and video-pipeline.md updated`.

- [ ] **Step 3: Green**

```sh
rg -n -F 'not a browser font-measurement service' docs/scene-api.md
rg -n -F 'getTextLayoutFromText' docs/scene-api.md | cut -d: -f1
rg -n -F -e '--theme' docs/video-pipeline.md | cut -d: -f1 | tr '\n' ' '; echo
rg -n -F 'tests/scenes.test.ts' docs/scene-api.md | cut -d: -f1
git diff --no-ext-diff -U0 1284906ff -- docs/scene-api.md | grep '^[-+][^-+]' | grep -c 'tests/scenes.test.ts'
bash ../../.temp/feat-fs-m2-docs/m2-tokens.sh | bash ../../.temp/feat-fs-m2-docs/m2-check-identifiers.sh 1284906ff | tail -1
```

Expected: nothing, `54`, `22 41`, `315` (moved down two lines by the longer paragraph, text unchanged), `0`, then `identifiers at 1284906ff: 69 tokens, 71 probes, 0 failures`.

- [ ] **Step 4: Commit**

```sh
git add docs/scene-api.md docs/video-pipeline.md
git commit -m "docs(ava-video-producer): describe themed text fit for storyboard authors" -m "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>"
```

### Task 6: Delete the font plan and archive the font spec

help-me-pick: implement L1 (hours=0.2 cause=known material=familiar stakes=none verified=yes)

High-risk: no

Spec section 6, decision M2-4, goal 4. Notes, deviation 3.

**Files:**
- Delete: `docs/font-system/implementation-plan.md`
- Move: `docs/font-system/spec.md` to `docs/superpowers/archive/2026-11-22-video-producer-font-system-design.md` (repository root), with a header

Every command in this task runs from the repository root.

- [ ] **Step 1: Red**

```sh
ls apps/ava-video-producer/docs/font-system/
test -e docs/superpowers/archive/2026-11-22-video-producer-font-system-design.md || echo "not archived yet"
```

Expected: `font-assets.md`, `implementation-plan.md`, `paint-measured-conversion.md`, `spec.md`, then `not archived yet`.

- [ ] **Step 2: Delete the plan and move the spec**

```sh
git rm -q apps/ava-video-producer/docs/font-system/implementation-plan.md
git mv apps/ava-video-producer/docs/font-system/spec.md docs/superpowers/archive/2026-11-22-video-producer-font-system-design.md
```

- [ ] **Step 3: Insert the historical header**

The header goes between the title and the existing `Status:` line. The body stays unchanged. Its wording corrects two facts in the spec's version (Notes, deviation 3).

```sh
python3 - <<'PY'
from pathlib import Path

PATH = Path("docs/superpowers/archive/2026-11-22-video-producer-font-system-design.md")
TITLE = "# Generic fonts and text metrics"

HEADER = r'''> **Historical record, not current instructions.** This is the video producer font system
> design as proposed on 2026-11-22. One paragraph and one table row were later updated
> for paint-measured text fit, on 2026-12-04 and 2026-12-07. It was moved here from
> `apps/ava-video-producer/docs/font-system/spec.md` on 2026-12-08. The shipped system
> differs: stock presets do not declare text slots, and some names below, such as
> `renderTextFit`, do not exist. For current behaviour read
> [stock text fit](../../../apps/ava-video-producer/docs/font-system/paint-measured-conversion.md),
> [font assets](../../../apps/ava-video-producer/docs/font-system/font-assets.md) and
> [video themes](../../../apps/ava-video-producer/docs/video-theme.md).'''

lines = PATH.read_text(encoding="utf-8").split("\n")
if lines[0] != TITLE or lines[1] != "" or not lines[2].startswith("Status: "):
    raise SystemExit("expected the title, a blank line, then the Status line")
lines[2:2] = HEADER.split("\n") + [""]
PATH.write_text("\n".join(lines), encoding="utf-8")
print("header inserted")
PY
```

Expected: `header inserted`.

- [ ] **Step 4: Green: stage, then confirm one rename and one deletion**

```sh
git add docs/superpowers/archive/2026-11-22-video-producer-font-system-design.md
git status --short
ls apps/ava-video-producer/docs/font-system/
sed -n 1,13p docs/superpowers/archive/2026-11-22-video-producer-font-system-design.md | cut -c1-60
git diff --cached --shortstat -M
bash .temp/feat-fs-m2-docs/m2-check-links.sh
```

Expected:

- Status: `D  apps/ava-video-producer/docs/font-system/implementation-plan.md` and `R  apps/ava-video-producer/docs/font-system/spec.md -> docs/superpowers/archive/2026-11-22-video-producer-font-system-design.md`, nothing else.
- `font-assets.md` and `paint-measured-conversion.md`.
- The title, a blank line, the nine `>` header lines, a blank line, then `Status: self-reviewed design proposal, revised 2026-11-22`.
- `2 files changed, 10 insertions(+), 175 deletions(-)`.
- The three pre-existing `BROKEN` lines from Task 1 Step 9 and `link check done`, and no line naming the archive.

- [ ] **Step 5: Commit**

The deletion, the move and the header land in one commit.

```sh
git commit -m "docs(ava-video-producer): archive the font system spec and delete its plan" -m "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>"
```

### Task 7: Run the verification table

help-me-pick: implement L1 (hours=0.25 cause=known material=familiar stakes=none verified=yes)

High-risk: no

Spec "Verification", every row.

**Files:**
- None changed, unless a check forces a fix (Step 4).

- [ ] **Step 1: Run every check**

From the repository root:

```sh
bash .temp/feat-fs-m2-docs/m2-verify.sh feat/video-producer-font-system
```

Expected, with `<head>` the short SHA of `HEAD`:

```text
== 1. identifier search
token set matches the manifest
identifiers at 1284906ff: 69 tokens, 71 probes, 0 failures
identifiers at <head>: 69 tokens, 71 probes, 0 failures
identifiers at 1284906ff: 69 tokens, 71 probes, 0 failures
== 1b. behaviour facts
facts at 1284906ff: 0 failures
facts at <head>: 0 failures
facts at 1284906ff: 0 failures
== 2. stale phrases
no stale phrase
== 3. M3 boundary
added lines naming filmFontSignature: 0
video-theme.md lines naming filmFontSignature: 1
added lines restating M3 terms: 0
changed lines naming fonts.ts: 0
changed lines naming tests/scenes.test.ts: 0
== 4. plan deleted, spec archived
plan deleted
spec moved
header present
D	apps/ava-video-producer/docs/font-system/implementation-plan.md
R098	apps/ava-video-producer/docs/font-system/spec.md	docs/superpowers/archive/2026-11-22-video-producer-font-system-design.md
== 5. no current reference to either file
no reference
== 6. relative links
BROKEN apps/ava-video-producer/docs/stock-motion-library.md -> ../src/stock/catalog.ts
BROKEN apps/ava-video-producer/docs/video-pipeline.md -> ../scripts/lib/media.ts
BROKEN apps/ava-video-producer/docs/video-pipeline.md -> ../src/storyboard/schema.ts
link check done
== 7. Markdown format
no whitespace error
added lines with an em dash: 0
shared-scene-library.md:201: pipes=3
shared-scene-library.md:203: pipes=3
shared-scene-library.md:206: pipes=3
video-pipeline.md:20: pipes=4
video-pipeline.md:22: pipes=4
== 8. files changed since 1284906ff
apps/ava-video-producer/docs/font-system/implementation-plan.md
apps/ava-video-producer/docs/scene-api.md
apps/ava-video-producer/docs/shared-scene-library.md
apps/ava-video-producer/docs/stock-motion-library.md
apps/ava-video-producer/docs/video-pipeline.md
apps/ava-video-producer/docs/video-theme.md
docs/superpowers/archive/2026-11-22-video-producer-font-system-design.md
docs/superpowers/plans/2026-12-08-font-system-m2-docs.md
docs/superpowers/specs/2026-12-08-font-system-m2-docs-design.md
== 9. size
 7 files changed, 79 insertions(+), 458 deletions(-)
 9 files changed, <N> insertions(+), 458 deletions(-)
```

The third `identifiers` and `facts` lines show the merge target's short SHA, which is `1284906ff` while the target has not moved. `<N>` is 358 plus the line count of this plan, as committed. A rename score other than `R098` is fine if it starts with `R`. Any other difference is a failure: go to Step 4.

How each section maps to the spec's verification table: 1 and 1b are "Identifier search", 2 "Stale phrases gone", 3 "M3 boundary", 4 "Plan gone, spec archived", 5 "No current links to either file", 6 "Links resolve" (with deviation 2), 7 "Markdown format", 8 "No code touched", 9 "Size".

- [ ] **Step 2: Record the identifier table**

The spec asks for the table of tokens and hits in the implementation report. Copy the 71 `PASS` lines of `.temp/feat-fs-m2-docs/m2-identifiers-1284906ff.out` into the report, and name the files for `HEAD` and the merge target beside it.

- [ ] **Step 3: Read what changed**

```sh
git diff --no-ext-diff -M 1284906ff -- apps/ava-video-producer/docs docs/superpowers/archive
```

Read the whole diff once. Confirm that each new passage reads as current behaviour, that no edited table row lost a cell (section 7 counts the pipes), and that nothing outside the hunks listed in Tasks 2 to 6 changed.

- [ ] **Step 4: If any check forced a change**

Fix it with the smallest edit, commit it with its own Conventional Commit (same scope and trailer), and rerun Step 1. If the fix adds a backticked token, add a manifest row with a probe that resolves at `1284906ff` and report it. Never edit a check script to make a failure pass.

Leave `.temp/feat-fs-m2-docs/` in place for the final review. Delete it when the branch is finished.

## Final review

help-me-pick: bug-hunting-and-code-review L2 (hours=0.5 cause=known material=familiar stakes=none verified=yes)

Review the branch from `1284906ff` to `HEAD` after Task 7. Then run `super-wrapper`'s "Finishing a plan" sequence (`avandar-code-review`, then the full `review-prep`), which the controller owns.

| Check | How |
| --- | --- |
| Every kept statement resolves in code at `1284906ff` | Task 7 section 1 shows 69 tokens and 0 failures at `1284906ff`, `HEAD` and the merge target, and section 1b shows 0 fact failures at each |
| No document an agent reads first teaches the deleted model | Task 7 section 2 prints `no stale phrase`. Read the two new subsections and the two new paragraphs for any slot producer, neighbour clearance or theme admission claim the phrase list would miss |
| Coverage counts gone, nothing contradicts AVA-793 | `docs/video-theme.md` "Studio theme catalog coverage" states no count and points to the Atlas report and `studioFontAdmission.integration.test.ts` |
| M3 boundary | `filmFontSignature` appears once in `docs/video-theme.md`, on an unchanged line, and no added line names a signature, closure, font dependency or font binding. The `fonts.ts` row and `docs/scene-api.md:313-318` are unchanged |
| Plan deleted, spec archived and marked historical | Task 7 section 4 shows `D` and `R`, and the header's three links resolve (section 6 shows no `BROKEN` line for the archive) |
| Archive header facts | The dates match `git log --format='%h %ad' --date=short -- apps/ava-video-producer/docs/font-system/spec.md` at `1284906ff`, and `renderTextFit` has no match in `src`, `scripts` or `tests` |
| Format | No whitespace error, no em dash, table pipe counts unchanged, no formatter run |
| Repository rules | Conventional Commit subjects with the `ava-video-producer` scope and the trailer. No session or Slack link. Nothing under `.temp/` committed |

## Spec coverage

| Spec item | Task |
| --- | --- |
| Goal 1, section 1 replacement (rows 203, 206, 207 and lines 249-453) | 2 |
| Goal 1, section 2 replacement (lines 514-577) and its re-check at the merge head | 1 (Steps 7, 8), 3 |
| Goal 2, no slot producers, `legacy-neighbor` or neighbour clearance | 2, 3, 4, 7 (section 2) |
| Goal 3 and decision M2-2, Studio counts removed | 4 |
| Decision M2-3, line 98 left to M3 | 4 (Step 3), 7 (section 3) |
| Sections 4 and 5, scene API and video pipeline | 5 |
| Goal 4, section 6 and decision M2-4, plan deleted and spec archived | 6 |
| Coordinator condition on M2-1: facts resolve at `1284906ff`, nothing M3 removes is restated | 1 (Steps 6, 7), 7 (sections 1, 1b, 3) |
| Verification table, every row | 7 |
| Risks: a kept claim stops being true before integration | 1 (Step 8), 7 (merge target column) |

## Follow-ups outside M2

- `docs/scene-api.md:313-318` names `tests/scenes.test.ts`, which exists neither here nor on `develop` (from the spec).
- Three relative links in lines M2 does not touch are broken at `1284906ff`: `docs/stock-motion-library.md` to `../src/stock/catalog.ts`, and `docs/video-pipeline.md` to `../scripts/lib/media.ts` and `../src/storyboard/schema.ts`.

# Font System M5: One Stage Preflight, Built on Each Scene's Own Layout. Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task, with `super-wrapper` choosing the execution mode. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the themed text fit report the only stage preflight, have every stage check call the pure layout function its scene draws with, refuse a tilted-window counter that cannot fit under a curated theme (drawn at its smallest size instead of its target), and delete the storyboard refinement's themed stage walk and its two validator modules, with Classic markup unchanged.

**Architecture:** A green guard lands first: an agreement table that runs the report and renders the scene for a fitting and a failing input of every shared fit, plus a Classic and Studio markup capture of every shipped stage shot. Each scene fit then moves verbatim into a `*Layout.ts` module beside its scene, which the scene and its report check both call (one task per scene, the guard and the markup capture green after each). The counter refusal, the metric per-field fit and the refinement deletion are the behaviour changes and run red then green. Docs and a full-suite checkpoint close the milestone.

**Tech Stack:** Node `node:test` with `tsx`, React 19 `renderToStaticMarkup` with the `registerRemotionTestHooks` stubs, zod 4, TypeScript, oxlint and oxfmt.

**Spec:** [`docs/superpowers/specs/2026-12-10-font-system-m5-stage-preflight-design.md`](../specs/2026-12-10-font-system-m5-stage-preflight-design.md) (commit `3eb653b6b`, approved by the coordinator; decisions M5-D1 to M5-D12 settled). **Start revision:** `718834cc83277fd5b86746a5984e4fe6410a2b40`. **Branch:** `feat/fs-m5-stage-preflight`.

---

## Ground rules

- **Paths and working directory.** Paths are relative to `apps/ava-video-producer` unless they start with `docs/superpowers`, `docs/roadmaps` or the step says "(repository root)". The worktree is `/Users/pablo/src/worktrees/avandar/feat/fs-m5-stage-preflight`.
- **Start every command block with the shared setup.** Agent shells keep no variables or directory between calls:

  ```bash
  cd /Users/pablo/src/worktrees/avandar/feat/fs-m5-stage-preflight/apps/ava-video-producer
  EVIDENCE=/Users/pablo/jpsyx-downloads/font-system-roadmap-run/m5-impl; mkdir -p "$EVIDENCE"
  START=718834cc83277fd5b86746a5984e4fe6410a2b40
  ```

  `$EVIDENCE` holds logs, the markup captures and the scratch scripts. It is outside the repository and never committed.
- **Node.** Run `node --version` once per session. It must print `v24.x`. If it prints `v26`, prefix every node and pnpm command with `PATH="$HOME/.nvm/versions/node/v24.18.0/bin:$PATH"`.
- **Focused test command.** `node --import tsx --import ./scripts/yaml/registerYaml.ts --test <file> [<file>...]` from `apps/ava-video-producer`. This is how `scripts/testing/runProducerTestsCommand.ts` runs every file. Spell it out each time (zsh does not split an unquoted variable into words).
- **Stage test set.** `bash "$EVIDENCE/runStageTests.sh" > "$EVIDENCE/stage-<label>.log" 2>&1; echo "exit=$?"; tail -n 12 "$EVIDENCE/stage-<label>.log"` runs the stage tests the spec names in one `node:test` run (created in Task 1). It includes the token reader audit, so it takes a few minutes.
- **Markup compare.** `bash "$EVIDENCE/compareStageMarkup.sh" <label>` renders every stage shot under `classic`, `figtree-studio` and `inter-studio` into `$EVIDENCE/markup-<label>` and diffs it against the start capture (created in Task 1). Expected: `markup diff exit=0`. Any difference, in any theme, is a stop: send `$EVIDENCE/markup-<label>.diff` to the controller and wait. Never recapture `markup-start` after Task 1.
- **Per-task checks.** After a task's focused tests, from the repository root: `pnpm type-check:video-producer`, then `pnpm format:oxfmt <every touched .ts/.tsx file>` (it sorts imports), then `./node_modules/.bin/oxlint --report-unused-disable-directives-severity=error <same files>` and `pnpm format:oxfmt --check <same files>` (paths prefixed with `apps/ava-video-producer/`). Markdown is not checked by oxfmt; keep tables on one line per row.
- **Full suite.** Only in Task 15, alone in the worktree (about 15 to 18 minutes).
- **One heavy run at a time.** Never run two test runs, captures, type checks, lint runs or builds at once in this worktree. Another milestone may be running on this machine. If a spawned script needs more than 10 seconds to start, time `node --import tsx -e "1"` and, when it is slow, clear `/tmp/tsx-501` with `find /tmp/tsx-501 -type f -delete`.
- **Ports.** Nothing in this plan serves a port. A showcase server runs from the coordinator checkout on port 4273: never stop, restart or load it.
- **Credentials.** Never open, print, copy or create `.env.local` or `.env.video-producer.local`. Never add a skip-licence variable. Every executable entry point keeps the licence guard. The scratch capture script renders in Node and is not a producer entry point.
- **No Supabase.** Never run a command that rebuilds, resets or reseeds a database.
- **Commits.** One commit per task that changes files, on `feat/fs-m5-stage-preflight`, Conventional Commit subject with the `ava-video-producer` scope, ending with a `Co-Authored-By` trailer naming the model that wrote the commit (the commands show `Claude Opus 5.5`; replace it when another model commits). Never push, merge or rebase. Never put session or Slack links in commits.
- **Writing.** No em dashes in code, comments, docs or commit messages. Functions of 45 lines or fewer (`avandar/function-length`, test callbacks included), files of 400 lines or fewer, `_` prefixes on private helpers, block-bodied arrows, no `for` or `while` loops in TypeScript, explicit return types, one component per file, docstrings on exported module keys (not on the `_` function behind them). Comments describe the code as it is, never this plan, its task numbers or what the code used to do. A `TextLayout` import that ends up used only inside `typeof` in a type becomes `import type { TextLayout }`.
- **Scope.** Change only the files in the Files table. Never edit the video theme schema or its resolution, `themes/figtree-studio.theme.json`, `themes/inter-studio.theme.json`, their item overrides, or the editor's theme writer: milestone M11 edits them in parallel (M5-D12). Any other file needs the controller's approval first and is listed in the final report with a one-sentence reason.
- **Same arithmetic, same order (spec design section 4.1).** An extraction moves expressions verbatim. A literal may become a named constant field (`width * 0.88` to `width * SCENE_TITLE_FIT.widthFraction`), but nothing is regrouped, simplified or reordered, and `??` defaults stay where they are.
- **Same token reads (spec design section 4.2).** A shared function takes `text` (the resolved `text` token group) and spells out `text.stage.<role>` itself, so the token reader audit (`_scriptReads` in `scripts/videoTheme/__tests__/every-token-has-a-reader/every-token-has-a-reader.fixtures.ts`) still finds the literal path in stage source. Each scene passes the object it reads today: `tokens.text` where it read `tokens.text.stage.*` from `useVideoTokens()` (the usage-recording proxy), and `theme.semantic.text` where it read `theme.semantic.text.stage.*` from `useVideoTheme()` (not proxied). The report passes `theme.semantic.text`. A shared function reads only the roles its scene read for that fit, and reads them under the same conditions (unconditional reads stay unconditional).

## Plan decisions

Where the spec left a choice to the plan, or a detail it did not fix.

| ID | Decision | Reason |
| --- | --- | --- |
| P1 | Order: baseline and scratch scripts (Task 1), agreement guard (2), heading (3), bar comparison (4), window headline (5), counter refusal (6), typography (7), media (8), metric stack (9), metric field diagnostics (10), brand lockup (11), graph edge (12), refinement deletion with the three moved tests (13), docs (14), checkpoint (15), final verification (16) | Each task compiles, passes its focused tests and keeps the markup identical on its own. The refinement still calls the validator copies until Task 13, so they are deleted last, in one commit |
| P2 | The spec's Part B agreement table lands first and green (Task 2) as the guard for every extraction. The thirteen extraction rows have no new red test of their own: their behaviour does not change, and the only red a new module could give is "module not found", which `docs/rules/testing.md` rejects as a test that fails only when a symbol is missing. Red then green runs where behaviour changes: the heading constant (Task 3, Part A), the counter (Task 6), the refinement (Task 13). The window headline's Part A case is green before Task 5 because the validator already reads `HEADLINE_BOX`, so it lands as a guard | M4 precedent (guards first, red where a test proves a change); spec "Test strategy" sections 1 to 3 are all covered |
| P3 | Part A overrides a scene constant by assigning the field and restoring it with `context.after`, not with `context.mock.property` | The installed `@types/node` is 22.19.19, whose `MockTracker` has no `property` member, so `context.mock.property` fails `pnpm type-check:video-producer` even though Node 24 has it at runtime. The override still targets the constant object the scene reads, with no module mock, which is M5-D8's mechanism. Open decision O1 |
| P4 | Part B rows live in `src/__tests__/stage-preflight-follows-scene-layout.fixtures.ts`; failing inputs are runs of `W` within each field's schema limit; size rows use the Inter stage theme, glyph rows the Figtree stage theme (it lacks U+2603, which `stageAttribution` already relies on), and the bar hero row reuses the start revision's known-failing input and `heroLineHeight: 1` theme | Keeps the test file under 400 lines; inputs with wide margins; the bar hero row is the existing `BarComparison preflight rejects tight heroFigure lineHeight` input |
| P5 | Part B asserts each row's expected verdict as well as agreement: a fitting input has no issue at the row's field and renders; a failing input has an issue at the field and the render throws with `cannot fit`, `cannot wrap` or `cannot be measured` | An "if and only if" alone passes vacuously when a "failing" input happens to fit |
| P6 | `BarPanel` and `WindowHeadlines` pass `theme.semantic.text`, not `tokens.text` | They read `useVideoTheme()`, which the usage proxy does not wrap. Passing `tokens.text` would add usage records the editor did not show before, which spec rule 4.2's own reason forbids. Open decision O2 |
| P7 | `MediaLayout.fitCalloutPill` computes `caption.lineHeight ?? 1` itself, so the `captionLineHeight` value `useMediaSceneState` computed and `MediaFigure` and `MediaCallout` carried is deleted from all three. `MediaFigure.tsx` is outside the spec's file list | It becomes a prop nothing reads. Open decision O3 |
| P8 | The local type `TypographyLayout` in `TypographyScene.tsx` is renamed `TypographySceneLayout` | Frees the name for the new module object the scene imports |
| P9 | `fitMetricCopyField` is a second exported function in `src/scenes/layout/fitMetricStack.ts`, as the spec places it | It shares the private `_fitMetricLabel`, `_fitMetricDetail`, `_chooseStep`, `METRIC_STEPS` and padding constant with the stack. The file then has two exported functions, which the file naming rule does not describe; the code review may rename. Open decision O4 |
| P10 | `MetricLayout` keeps the four-role mapping inline in Task 9 and moves it to `_createMetricRolesFromText` in Task 10, when `fitCopyField` becomes its second caller | The inline rule (`docs/rules/typescript.md`) forbids a one-caller helper of this size |
| P11 | The counter's scene test lives in `themedStageValidation.integration.test.ts` beside the existing `RaceCounter` render test; its report tests and the three moved preflight tests live in `stageAttribution.integration.test.ts`; the markup font-size reader `getCounterFontSizeFromMarkup` and the snapshot builder `makeStageThemeSnapshot` are added to `themedStageTestHelpers.ts` | One helper file already shared by the themed stage tests |
| P12 | The overlong-heading CLI case lands in Task 2 as a guard (green at the start revision); the counter CLI case lands in Task 6, red first | The spec asks for both; only the counter one changes |
| P13 | The markup capture renders every non-product stage shot (every scene except `continuity` and `avandar`, `stock` and `title` included) of every `storyboards/**/*.json`, plus a synthetic plan of two media shots, because no shipped storyboard has a `media` shot. Frames: first, middle, last, and the midpoint of every media callout window | `MediaScene` and `MediaCallout` are touched and would otherwise be unchecked |
| P14 | `TiltedWindowLayout.fitHeadline` takes `lines: string[]` and passes the array through; the validator's `[...lines]` copy goes with the validator | The scene passed the array itself; a copy changes no output |
| P15 | `GraphLayout.getEdgeLabelWidth` holds the whole `label ? measure + 24 : 0` expression, so `GraphEdgeView`'s `labelWidth` is exactly its result and `text.stage.sceneBody` is still read only for a labelled edge | Same value, same conditional token read |
| P16 | The report's pair check throws from a small `_assertCounterFits` helper | Keeps `_evaluateTiltedPairs` under 45 lines |
| P17 | Docs land in one docs task (Task 14), after the last code change they describe | All three inventories describe the final state; they still land in this milestone |

### Open decisions for the coordinator

| ID | Decision | Options | Recommendation |
| --- | --- | --- | --- |
| O1 | How Part A overrides a constant | (a) Assign the field and restore it with `context.after` (P3). (b) `context.mock.property` behind a local type assertion that adds `property` to `MockTracker`. (c) Upgrade `@types/node` (lockfile change, out of scope) | (a). Same constant object, no cast, no dependency change |
| O2 | Token object for the two scenes that read `useVideoTheme()` | (a) `theme.semantic.text`, usage records unchanged (P6). (b) `tokens.text`, as the spec's wording says, adding `text.stage.heroFigure` and `text.stage.windowHeadline` usage records in the editor | (a). Rule 4.2's stated reason is that the usage record does not change |
| O3 | Deleting the dead `captionLineHeight` prop from `MediaFigure.tsx` | (a) Delete it (P7). (b) Leave the prop on `MediaFigure` and `MediaCallout` unread | (a). Three lines, no drawing change |
| O4 | Where `fitMetricCopyField` lives | (a) `fitMetricStack.ts`, as the spec says (P9). (b) Export the stack's step helpers and put it in its own file | (a). (b) widens the stack's surface to satisfy a naming rule |

## Files

| File | Change | Task |
| --- | --- | --- |
| `src/scenes/layout/__tests__/themedStageTestHelpers.ts` | Export `ThemeSourceOptions`; add `makeStageThemeSnapshot` (2) and `getCounterFontSizeFromMarkup` (6) | 2, 6 |
| `src/__tests__/stage-preflight-follows-scene-layout.fixtures.ts` | New: Part B rows; `makeWindowShot`; `makePairShot` and `COUNTER_FIELD` (6) | 2, 6 |
| `src/__tests__/stage-preflight-follows-scene-layout.integration.test.tsx` | New: Part B (2), Part A heading (3), window headline (5), counter Part A and rows (6) | 2, 3, 5, 6 |
| `scripts/video/__tests__/themedTextPreflight.integration.test.ts` | Heading CLI guard (2), counter CLI case (6) | 2, 6 |
| `src/scenes/SceneShell/SceneHeader/SceneHeaderLayout.ts` | New | 3 |
| `src/scenes/SceneShell/SceneHeader/SceneHeader.tsx` | Calls `SceneHeaderLayout.fitTitle` | 3 |
| `src/showcase/textFit/evaluateStageShotTextFit.ts` | Heading check (3); dispatch list moved in, docstring (13) | 3, 13 |
| `src/scenes/BarComparisonScene/BarComparisonLayout.ts` | New | 4 |
| `src/scenes/BarComparisonScene/BarComparisonScene.tsx`, `BarPanel/BarPanel.tsx` | Call `BarComparisonLayout` | 4 |
| `src/showcase/textFit/evaluateBarOrWindowShot.ts` | Bar (4), headline (5), pairs (6), wordmark (11) | 4, 5, 6, 11 |
| `src/scenes/TiltedWindowScene/TiltedWindowLayout.ts` | New with `fitHeadline` (5); `RACE_COUNTER_FIT`, `fitCounter` (6) | 5, 6 |
| `src/scenes/TiltedWindowScene/WindowHeadlines/WindowHeadlines.tsx` | Calls `fitHeadline` | 5 |
| `src/scenes/TiltedWindowScene/RaceStats/RaceCounter.tsx` | Calls `fitCounter` | 6 |
| `src/showcase/textFit/__tests__/stageAttribution.integration.test.ts` | Counter report tests (6); three moved preflight tests (13) | 6, 13 |
| `src/scenes/layout/__tests__/themedStageValidation.integration.test.ts` | Counter scene test (6); three tests moved out, refinement acceptance test, header (13) | 6, 13 |
| `src/scenes/TypographyScene/TypographyLayout.ts` | New | 7 |
| `src/scenes/TypographyScene/TypographyScene.tsx` | Calls `TypographyLayout.fitLines`; constants moved out | 7 |
| `src/showcase/textFit/stageSceneCheckHelpers.ts` | Typography (7), metric stack (9), metric diagnostics (10) | 7, 9, 10 |
| `src/scenes/MediaScene/MediaLayout.ts` | New | 8 |
| `src/scenes/MediaScene/useMediaSceneState.ts`, `MediaCallout/MediaCallout.tsx`, `MediaFigure/MediaFigure.tsx` | Call `MediaLayout`; `captionLineHeight` removed | 8 |
| `src/showcase/textFit/evaluateMediaShot.ts` | Calls `MediaLayout` | 8 |
| `src/scenes/MetricScene/MetricLayout.ts` | New with `fitContent` (9); `fitCopyField` (10) | 9, 10 |
| `src/scenes/MetricScene/useMetricScene.ts` | Calls `MetricLayout.fitContent` | 9 |
| `src/scenes/layout/fitMetricStack.ts` | `_fitMetricCopy` split, `METRIC_PADDING_X`, `fitMetricCopyField` | 10 |
| `src/scenes/layout/TextLayout.ts` | `fitMetricCopyField` member | 10 |
| `src/scenes/BrandLockupScene/BrandLockupLayout.ts` | New | 11 |
| `src/scenes/BrandLockupScene/BrandLockupScene.tsx` | Calls `BrandLockupLayout.getGeometry` | 11 |
| `src/scenes/layout/GraphLayout.ts` | `getEdgeLabelWidth` | 12 |
| `src/scenes/GraphScene/GraphEdgeView/GraphEdgeView.tsx` | Calls `getEdgeLabelWidth` | 12 |
| `src/showcase/textFit/evaluateGraphFamilyShot.ts` | Calls `GraphLayout` directly | 12 |
| `src/storyboard/schema/storyboardSchema/validateStoryboard/validateStageShotGeometry.ts`, `StageSceneGeometryValidation.ts`, `StageMediaGeometryValidation.ts` | Deleted | 13 |
| `src/storyboard/schema/storyboardSchema/validateStoryboard/validateStoryboardShot.ts` | Stage walk call removed | 13 |
| `src/storyboard/schema/storyboardSchema/storyboardSchema.ts` | Docstrings | 13 |
| `docs/scene-api.md`, `docs/video-pipeline.md`, `docs/shared-scene-library.md` | Inventories | 14 |

---

### Task 1: Baseline facts, scratch scripts and the start capture

help-me-pick: agents-following-long-procedures L1 (hours=0.6 cause=known material=familiar stakes=none verified=no)

**Kind:** mechanical procedure. **High-risk:** no. **Files:** none in the repository (scratch files in `$EVIDENCE` only).

- [ ] **Step 1: Confirm no code differs from the start revision**

```bash
git -C ../.. diff --name-only "$START" HEAD; git status --short; node --version
```

Expected: only `docs/superpowers/specs/2026-12-10-font-system-m5-stage-preflight-design.md` and `docs/superpowers/plans/2026-12-10-font-system-m5-stage-preflight.md`, a clean status, `v24.x`. Stop and report if any other file differs: the start capture below must describe the start revision's code.

- [ ] **Step 2: Build the test prerequisites once**

```bash
pnpm test --test-shard=1/100000 > "$EVIDENCE/prerequisites.log" 2>&1; echo "exit=$?"; ls src/gallery/theme-colors.json
```

Expected: `exit=0` and the palette file exists (licence guard, product build, palette writer, one test file). If a later run fails because `src/gallery/theme-colors.json` or `src/avandar/generated/` output is missing, run this step again.

- [ ] **Step 3: Write the stage test set script**

```bash
cat > "$EVIDENCE/runStageTests.sh" <<'SCRIPT'
#!/usr/bin/env bash
# Runs the M5 stage test set in one node:test run from the producer app.
set -uo pipefail
cd /Users/pablo/src/worktrees/avandar/feat/fs-m5-stage-preflight/apps/ava-video-producer
files=(
  src/__tests__/stage-preflight-follows-scene-layout.integration.test.tsx
  src/showcase/textFit/__tests__/stageAttribution.integration.test.ts
  src/showcase/textFit/__tests__/filmTextFit.integration.test.ts
  src/scenes/layout/__tests__/themedStageValidation.integration.test.ts
  src/scenes/layout/__tests__/themedStageLayout.integration.test.ts
  src/scenes/layout/__tests__/themedCaptionGeometry.integration.test.ts
  src/scenes/layout/__tests__/scene-layout-preserves-geometry-text-and-captions.integration.test.ts
  src/scenes/layout/__tests__/scene-layout-preserves-graph-and-flow-geometry.integration.test.ts
  src/videoTheme/builtInVideoThemes/__tests__/studioFontAdmission.integration.test.ts
  src/__tests__/curated-fonts-follow-a-sentinel-theme.integration.test.tsx
  src/__tests__/scene-films-follow-a-sentinel-theme.integration.test.tsx
  src/gallery/HelperGallery/__tests__/helper-catalog-matches-preview-exports.integration.test.ts
  scripts/video/__tests__/themedTextPreflight.integration.test.ts
  scripts/videoTheme/__tests__/every-token-has-a-reader/every-token-has-a-reader.integration.test.tsx
  scripts/videoTheme/__tests__/renderers-draw-no-literals.integration.test.ts
)
existing=()
for file in "${files[@]}"; do
  if [ -f "$file" ]; then existing+=("$file"); fi
done
node --import tsx --import ./scripts/yaml/registerYaml.ts --test "${existing[@]}"
SCRIPT
bash "$EVIDENCE/runStageTests.sh" > "$EVIDENCE/stage-start.log" 2>&1; echo "exit=$?"; tail -n 12 "$EVIDENCE/stage-start.log"
```

Expected: `exit=0`, `# fail 0`. Record the `# tests` count. Stop and report any failure: it predates M5.

- [ ] **Step 4: Write the markup capture script**

```bash
cat > "$EVIDENCE/captureStageMarkup.mts" <<'SCRIPT'
// Renders every non-product stage shot of every shipped storyboard, plus a
// synthetic media plan, to static markup: one file per theme, plan, shot and
// frame. Run from apps/ava-video-producer with the YAML and Remotion test
// hooks registered (see compareStageMarkup.sh). Never part of the repository.
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { pathToFileURL } from "node:url";

const APP_ROOT = process.cwd();
const THEME_IDS = ["classic", "figtree-studio", "inter-studio"];
const SKIPPED_SCENES = new Set(["continuity", "avandar"]);
const outputDirectory = process.argv[2];
if (!outputDirectory) {
  throw new Error("Usage: captureStageMarkup.mts <output directory>");
}

async function load(relativePath: string): Promise<any> {
  return import(pathToFileURL(path.join(APP_ROOT, relativePath)).href);
}

const appRequire = createRequire(path.join(APP_ROOT, "package.json"));
const reactModule = await import(pathToFileURL(appRequire.resolve("react")).href);
const createElement = reactModule.createElement ?? reactModule.default.createElement;
const { storyboardStructureSchema } = await load("src/storyboard/schema/schema.ts");
const { ShotView } = await load("src/storyboard/StoryFilm/ShotView.tsx");
const { StoryFilmShared } = await load("src/storyboard/StoryFilm/StoryFilmShared/StoryFilmShared.ts");
const { makeThemePatchesFromTheme } = await load("src/storyboard/StoryFilm/makeThemePatchesFromTheme/makeThemePatchesFromTheme.ts");
const { ContinuityThemePlans } = await load("src/continuity/ContinuityThemePlans/ContinuityThemePlans.ts");
const { getScopedVideoThemeSource } = await load("src/videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource.ts");
const { makeResolvedVideoThemeFromSource } = await load("src/videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource.ts");
const { VideoThemeSnapshots } = await load("src/videoTheme/VideoThemeSnapshots/VideoThemeSnapshots.ts");
const { renderThemedElement } = await load("src/scenes/layout/__tests__/themedStageTestHelpers.ts");
const { loadVideoThemeSnapshot } = await load("scripts/videoTheme/loadVideoThemeSnapshot/loadVideoThemeSnapshot.ts");

const SYNTHETIC_MEDIA_PLAN = {
  version: 1,
  id: "m5-synthetic-media",
  title: "M5 synthetic media",
  description: "Media shots for the M5 markup capture.",
  sourceNotes: ["Synthetic fixture, never committed"],
  purpose: "standalone",
  fps: 30,
  width: 1600,
  height: 1000,
  delivery: { width: 1600, height: 1000 },
  captions: false,
  narration: [],
  shots: [
    {
      id: "media-full",
      scene: "media",
      durationInFrames: 120,
      transitionInFrames: 0,
      props: {
        kind: "image",
        src: "avandar/logo.png",
        title: "Product Overview",
        kicker: "Weekly review of every regional office",
        callouts: [
          { id: "c1", label: "Filter applied", x: 0.2, y: 0.2, width: 0.3, height: 0.3, startFrame: 10, endFrame: 60 },
          { id: "c2", label: "A longer callout label that wraps onto a second line", x: 0.6, y: 0.05, width: 0.3, height: 0.3, startFrame: 60, endFrame: 110 },
        ],
      },
    },
    {
      id: "media-bare",
      scene: "media",
      durationInFrames: 60,
      transitionInFrames: 0,
      props: { kind: "image", src: "avandar/logo.png" },
    },
  ],
};

function framesFor(shot: any): number[] {
  const duration = shot.durationInFrames;
  const calloutFrames = (shot.scene === "media" ? (shot.props.callouts ?? []) : []).map((callout: any) => {
    return Math.floor((callout.startFrame + callout.endFrame) / 2);
  });
  return [...new Set([0, Math.floor(duration / 2), duration - 1, ...calloutFrames])].sort((left, right) => {
    return left - right;
  });
}

const storyboardFiles = fs
  .readdirSync(path.join(APP_ROOT, "storyboards"), { recursive: true, encoding: "utf8" })
  .filter((file) => {
    return file.endsWith(".json");
  })
  .sort();
const plans = [
  ...storyboardFiles.map((file) => {
    const raw = JSON.parse(fs.readFileSync(path.join(APP_ROOT, "storyboards", file), "utf8"));
    return { name: file.replaceAll("/", "__").replace(/\.json$/, ""), plan: storyboardStructureSchema.parse(raw) };
  }),
  { name: "m5-synthetic-media", plan: storyboardStructureSchema.parse(SYNTHETIC_MEDIA_PLAN) },
];
let fileCount = 0;
let errorCount = 0;
for (const themeId of THEME_IDS) {
  const snapshot = await loadVideoThemeSnapshot({ request: { id: themeId } });
  for (const { name, plan } of plans) {
    const overrideIds = [plan.id];
    const themedPlan = ContinuityThemePlans.fromVideoThemeSnapshot({ plan, snapshot, overrideIds });
    const planSource = getScopedVideoThemeSource({
      outer: VideoThemeSnapshots.toSource({ snapshot, overrideIds }),
      inner: { patches: makeThemePatchesFromTheme(themedPlan.theme) },
    });
    const height = StoryFilmShared.getSceneHeight(themedPlan, { theme: makeResolvedVideoThemeFromSource(planSource) });
    themedPlan.shots.forEach((shot: any, shotIndex: number) => {
      if (SKIPPED_SCENES.has(shot.scene)) {
        return;
      }
      const shotSource = getScopedVideoThemeSource({
        outer: planSource,
        inner: { patches: makeThemePatchesFromTheme(shot.theme) },
      });
      framesFor(shot).forEach((frame) => {
        Object.assign(globalThis, { __testFrame: frame });
        let markup: string;
        try {
          markup = renderThemedElement({
            source: shotSource,
            children: createElement(ShotView, { shot, frame, width: themedPlan.width, height }),
          });
        } catch (error) {
          markup = `ERROR ${error instanceof Error ? error.message : String(error)}`;
          errorCount += 1;
        }
        const file = path.join(
          outputDirectory,
          themeId,
          name,
          `${String(shotIndex).padStart(2, "0")}-${shot.id}-f${String(frame).padStart(4, "0")}.html`,
        );
        fs.mkdirSync(path.dirname(file), { recursive: true });
        fs.writeFileSync(file, markup);
        fileCount += 1;
      });
    });
  }
}
console.log(JSON.stringify({ fileCount, errorCount }));
SCRIPT
cat > "$EVIDENCE/compareStageMarkup.sh" <<'SCRIPT'
#!/usr/bin/env bash
# Usage: compareStageMarkup.sh <label>. Captures stage markup into
# $EVIDENCE/markup-<label> and diffs it against $EVIDENCE/markup-start.
set -uo pipefail
EVIDENCE=/Users/pablo/jpsyx-downloads/font-system-roadmap-run/m5-impl
label="$1"
cd /Users/pablo/src/worktrees/avandar/feat/fs-m5-stage-preflight/apps/ava-video-producer
rm -rf "$EVIDENCE/markup-$label"
if ! node --import tsx --import ./scripts/yaml/registerYaml.ts --import ./tests/helpers/registerRemotionTestHooks.ts "$EVIDENCE/captureStageMarkup.mts" "$EVIDENCE/markup-$label" > "$EVIDENCE/markup-$label.log" 2>&1; then
  echo "capture failed, see $EVIDENCE/markup-$label.log"
  exit 2
fi
tail -n 1 "$EVIDENCE/markup-$label.log"
diff -r "$EVIDENCE/markup-start" "$EVIDENCE/markup-$label" > "$EVIDENCE/markup-$label.diff"
status=$?
echo "markup diff exit=$status"
if [ "$status" -eq 0 ]; then rm -rf "$EVIDENCE/markup-$label"; fi
exit "$status"
SCRIPT
```

- [ ] **Step 5: Capture the start markup twice and prove the capture is deterministic**

```bash
rm -rf "$EVIDENCE/markup-start"
node --import tsx --import ./scripts/yaml/registerYaml.ts --import ./tests/helpers/registerRemotionTestHooks.ts "$EVIDENCE/captureStageMarkup.mts" "$EVIDENCE/markup-start" > "$EVIDENCE/markup-start.log" 2>&1; echo "exit=$?"; tail -n 1 "$EVIDENCE/markup-start.log"
bash "$EVIDENCE/compareStageMarkup.sh" start-repeat
```

Expected: `exit=0`, a `{"fileCount":N,"errorCount":M}` line with `N` in the thousands, and `markup diff exit=0` for the repeat. Check that every theme folder holds the same number of plan folders (`ls "$EVIDENCE/markup-start/classic" | wc -l` equals the other two) and list the error files with `grep -rl "^ERROR" "$EVIDENCE/markup-start"`. Classic is expected to have none, since every shipped plan validates under Classic; any error file, Classic or Studio, is the start revision's behaviour, is recorded with `N` and `M`, and must stay byte identical through the milestone. Tell the controller about any Classic error file. If the repeat differs, the capture is not deterministic: stop and report the diff.

- [ ] **Step 6: Write the two plans built to fail and run the heading plan at the start revision**

```bash
node -e '
const fs = require("node:fs");
const base = { version: 1, title: "M5 built to fail", description: "A plan whose stage text cannot fit.", sourceNotes: ["Synthetic M5 verification plan"], purpose: "standalone", fps: 30, width: 1600, height: 1000, delivery: { width: 1600, height: 1000 }, captions: false, narration: [] };
const shot = { durationInFrames: 90, transitionInFrames: 0 };
fs.writeFileSync(process.argv[1], JSON.stringify({ ...base, id: "m5-heading-built-to-fail", shots: [{ ...shot, id: "shot-heading", scene: "typography", props: { title: "W".repeat(70), lines: ["Hello world"] } }] }, null, 2));
const column = (label, counter) => ({ label, window: { kind: "image", src: "media/a.png" }, counter: { from: 0, startFrame: 0, endFrame: 30, ...counter } });
fs.writeFileSync(process.argv[2], JSON.stringify({ ...base, id: "m5-counter-built-to-fail", shots: [{ ...shot, id: "shot-pair", scene: "tilted-window", props: { layout: "pair", pair: [column("Left", { to: 1e20, precision: 3 }), column("Right", { to: 20 })] } }] }, null, 2));
' "$EVIDENCE/heading-built-to-fail.json" "$EVIDENCE/counter-built-to-fail.json"
pnpm video validate "$EVIDENCE/heading-built-to-fail.json" --theme inter-studio > "$EVIDENCE/heading-validate-start.log" 2>&1; echo "exit=$?"; tail -n 5 "$EVIDENCE/heading-validate-start.log"
```

Expected: the producer wrapper rejects the flag (`Unknown option: --theme.`): `scripts/runProducerCommand/CommandSchemas.mjs` lists `--theme` only for `preview` and `render`. Record it as a finding for the controller (fixing the wrapper is out of scope). Then run the spec's fallback, which calls the same `validate()` first:

```bash
pnpm video preview "$EVIDENCE/heading-built-to-fail.json" --theme inter-studio > "$EVIDENCE/heading-preview-start.log" 2>&1; echo "exit=$?"; grep -n "shots.0.props.title (heading, text.stage.sceneHeading)" "$EVIDENCE/heading-preview-start.log"
```

Expected: non-zero exit and one matching line `m5-heading-built-to-fail: shots.0.props.title (heading, text.stage.sceneHeading): Text cannot fit legibly; shorten the copy or split it across scenes`. The counter plan runs only on the head (Task 16).

- [ ] **Step 7: Tell the controller the start capture is done**

Send the controller one line: the start markup capture (`N` files, determinism checked) and the start stage test run are recorded in `$EVIDENCE`, and the theme parity reference capture must be taken before Task 3 edits drawing code. Continue with Task 2 (it changes no drawing code).

No commit (nothing in the repository changed).

---

### Task 2: Agreement guard for every shared fit, and the heading CLI guard

help-me-pick: implement L2 (hours=1.25 cause=known material=familiar stakes=none verified=no)

**Kind:** judgement (input calibration). **High-risk:** no.

**Files:**
- Modify: `src/scenes/layout/__tests__/themedStageTestHelpers.ts`
- Create: `src/__tests__/stage-preflight-follows-scene-layout.fixtures.ts`
- Create: `src/__tests__/stage-preflight-follows-scene-layout.integration.test.tsx`
- Modify: `scripts/video/__tests__/themedTextPreflight.integration.test.ts`

Every test in this task passes at the start revision. They are the guard the extraction tasks keep green.

- [ ] **Step 1: Export the theme options type and add the snapshot builder**

In `src/scenes/layout/__tests__/themedStageTestHelpers.ts`, replace the `type ThemeSourceOptions = {` line (line 13) with:

```ts
/**
 * Stage role overrides `makeStageThemeSource` and `makeStageThemeSnapshot`
 * apply to Classic, such as a curated face or a tight hero line height.
 */
export type ThemeSourceOptions = {
```

Add to the imports:

```ts
import {
  CLASSIC_VIDEO_THEME_SNAPSHOT,
  VideoThemeSnapshots,
  type VideoThemeSnapshot,
} from "../../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
```

Add after `makeStageThemeSource`:

```ts
/**
 * Builds a Classic `VideoThemeSnapshot` carrying the same stage role patch as
 * `makeStageThemeSource`, so a text fit report test and a scene render see
 * one theme: pass the snapshot to `getStoryboardTextFitReport` and the source
 * to `renderThemedElement`.
 */
export function makeStageThemeSnapshot(
  options: Readonly<ThemeSourceOptions> = {},
): VideoThemeSnapshot {
  return VideoThemeSnapshots.addPatches({
    snapshot: CLASSIC_VIDEO_THEME_SNAPSHOT,
    patches: [_buildStagePatch(options)],
  });
}
```

- [ ] **Step 2: Write the Part B rows**

Create `src/__tests__/stage-preflight-follows-scene-layout.fixtures.ts`:

```ts
/*
 * Shots for `stage-preflight-follows-scene-layout`: a fitting and a failing
 * input for every stage text fit the report shares with a scene, the report
 * field an issue for it names, and the stage theme the row runs under.
 */
import type { ThemeSourceOptions } from "../scenes/layout/__tests__/themedStageTestHelpers";
import type { Storyboard } from "../storyboard/schema/schema";

type Shot = Storyboard["shots"][number];

type MediaProps = Extract<Shot, { scene: "media" }>["props"];

/** One shared fit's fitting and failing input, as the proof test runs them. */
export type AgreementRow = Readonly<{
  /** The shared fit, as it reads in a test name. */
  fit: string;
  /** The report field an issue for this fit names. */
  field: string;
  /** Stage role overrides for both the report and the render. */
  theme: ThemeSourceOptions;
  fitting: Shot;
  failing: Shot;
}>;

const SHOT = { id: "shot-1", durationInFrames: 90, transitionInFrames: 0 };

const INTER: ThemeSourceOptions = { fontId: "inter" };

/** Figtree lacks U+2603, so the glyph-only checks fail on it. */
const FIGTREE: ThemeSourceOptions = { fontId: "figtreeStudio" };

function _makeMediaShot(
  props: Readonly<Pick<MediaProps, "title" | "kicker" | "callouts">>,
): Shot {
  return {
    ...SHOT,
    scene: "media",
    props: { kind: "image", src: "assets/frame.png", ...props },
  };
}

function _makeCallout(label: string): NonNullable<MediaProps["callouts"]>[number] {
  return {
    id: "c1",
    label,
    x: 0.2,
    y: 0.2,
    width: 0.3,
    height: 0.3,
    startFrame: 10,
    endFrame: 90,
  };
}

function _makeGraphShot(label: string): Shot {
  return {
    ...SHOT,
    scene: "graph",
    props: {
      nodes: [
        { id: "a", label: "Source", x: 0.25, y: 0.5 },
        { id: "b", label: "Target", x: 0.75, y: 0.5 },
      ],
      edges: [{ id: "e1", from: "a", to: "b", label }],
    },
  };
}

/** A single tilted window with one one-line headline, for headline cases. */
export function makeWindowShot(line: string): Shot {
  return {
    ...SHOT,
    scene: "tilted-window",
    props: {
      windows: [{ kind: "image", src: "media/a.png" }],
      headlines: [{ atFrame: 0, lines: [line] }],
    },
  };
}

/**
 * Every shared stage fit the scene refuses by throwing. The race counter is
 * not here: its scene draws a counter that cannot fit at its smallest size.
 */
export const AGREEMENT_ROWS: readonly AgreementRow[] = [
  {
    fit: "scene heading",
    field: "shots.0.props.title",
    theme: INTER,
    fitting: { ...SHOT, scene: "typography", props: { title: "Overview", lines: ["Hello world"] } },
    failing: { ...SHOT, scene: "typography", props: { title: "W".repeat(70), lines: ["Hello world"] } },
  },
  {
    fit: "bar comparison hero",
    field: "shots.0.props.panels.0.value",
    theme: { fontId: "inter", heroLineHeight: 1 },
    fitting: { ...SHOT, scene: "bar-comparison", props: { panels: [{ value: 42, rows: [{ label: "Alpha", value: 42 }] }] } },
    failing: { ...SHOT, scene: "bar-comparison", props: { panels: [{ value: 12345, unit: " ms avg", rows: [{ label: "Alpha", value: 42 }] }] } },
  },
  {
    fit: "typography display line",
    field: "shots.0.props.lines",
    theme: INTER,
    fitting: { ...SHOT, scene: "typography", props: { lines: ["Hello world"] } },
    failing: { ...SHOT, scene: "typography", props: { lines: ["W".repeat(120)] } },
  },
  {
    fit: "typography caption line",
    field: "shots.0.props.lines",
    theme: INTER,
    fitting: { ...SHOT, scene: "typography", props: { lines: ["A short caption"], size: "caption" } },
    failing: { ...SHOT, scene: "typography", props: { lines: ["W".repeat(120)], size: "caption" } },
  },
  {
    fit: "media title",
    field: "shots.0.props.title",
    theme: INTER,
    fitting: _makeMediaShot({ title: "Product Overview" }),
    failing: _makeMediaShot({ title: "W".repeat(60) }),
  },
  {
    fit: "media kicker",
    field: "shots.0.props.kicker",
    theme: INTER,
    fitting: _makeMediaShot({ kicker: "Weekly review" }),
    failing: _makeMediaShot({ kicker: "W".repeat(60) }),
  },
  {
    fit: "media callout",
    field: "shots.0.props.callouts.0.label",
    theme: INTER,
    fitting: _makeMediaShot({ callouts: [_makeCallout("Filter applied")] }),
    failing: _makeMediaShot({ callouts: [_makeCallout("W".repeat(40))] }),
  },
  {
    fit: "window headline",
    field: "shots.0.props.headlines.0.lines",
    theme: INTER,
    fitting: makeWindowShot("Ship faster"),
    failing: makeWindowShot("W".repeat(40)),
  },
  {
    fit: "metric value",
    field: "shots.0.props.value",
    theme: INTER,
    fitting: { ...SHOT, scene: "metric", props: { label: "Throughput", value: 120, unit: "ops/s" } },
    failing: { ...SHOT, scene: "metric", props: { label: "Throughput", value: 1e20, precision: 6, unit: "W".repeat(24) } },
  },
  {
    fit: "metric label",
    field: "shots.0.props.label",
    theme: INTER,
    fitting: { ...SHOT, scene: "metric", props: { label: "Throughput", value: 120 } },
    failing: { ...SHOT, scene: "metric", props: { label: "W".repeat(60), value: 120 } },
  },
  {
    fit: "metric detail",
    field: "shots.0.props.detail",
    theme: INTER,
    fitting: { ...SHOT, scene: "metric", props: { label: "Throughput", value: 120, detail: "Sustained steady state" } },
    failing: { ...SHOT, scene: "metric", props: { label: "Throughput", value: 120, detail: "W".repeat(90) } },
  },
  {
    fit: "brand lockup wordmark",
    field: "shots.0.props.wordmark",
    theme: FIGTREE,
    fitting: { ...SHOT, scene: "brand-lockup", props: { logo: { src: "avandar/logo.png", aspectRatio: 1 }, wordmark: "Avandar" } },
    failing: { ...SHOT, scene: "brand-lockup", props: { logo: { src: "avandar/logo.png", aspectRatio: 1 }, wordmark: "Avandar ☃" } },
  },
  {
    fit: "graph edge label",
    field: "shots.0.props.edges.0.label",
    theme: FIGTREE,
    fitting: _makeGraphShot("feeds"),
    failing: _makeGraphShot("Unsupported ☃ edge"),
  },
];
```

The long row lines are reflowed by oxfmt in the per-task checks.

- [ ] **Step 3: Write the proof test with the agreement table**

Create `src/__tests__/stage-preflight-follows-scene-layout.integration.test.tsx`:

```tsx
/*
 * The stage text fit report and the stage scenes share one layout. For every
 * shared fit, the report accepts what the scene draws and names the field of
 * what the scene cannot draw, and a scene constant moves both verdicts.
 */
import "../../scripts/yaml/registerYaml";
import "../../tests/helpers/registerRemotionTestHooks";
import assert from "node:assert/strict";
import test from "node:test";
import { prop } from "@avandar/utils";
import { createElement } from "react";
import { AGREEMENT_ROWS } from "./stage-preflight-follows-scene-layout.fixtures";
import type { ThemeSourceOptions } from "../scenes/layout/__tests__/themedStageTestHelpers";
import type { Storyboard } from "../storyboard/schema/schema";

// Loaded after the hooks register, so scenes get the test Remotion.
const { ShotView } = await import("../storyboard/StoryFilm/ShotView");
const { getStoryboardTextFitReport } =
  await import("../showcase/textFit/getStoryboardTextFitReport");
const { makeMixedStoryboardPlan } =
  await import("../showcase/textFit/__tests__/filmTextFit.fixtures");
const { makeStageThemeSnapshot, makeStageThemeSource, renderThemedElement } =
  await import("../scenes/layout/__tests__/themedStageTestHelpers");

type Shot = Storyboard["shots"][number];

type ShotCheck = Readonly<{ shot: Shot; theme: ThemeSourceOptions }>;

/** Every fixture's timing holds this frame, so each scene draws its text. */
const FRAME = 30;

/** What a scene throws when its text cannot be drawn. */
const CANNOT_DRAW = /cannot (?:fit|wrap|be measured)/;

function _makePlanWithShot(shot: Shot): Storyboard {
  return {
    ...makeMixedStoryboardPlan(),
    id: `stage-preflight-${shot.scene}`,
    captions: false,
    narration: [],
    shots: [shot],
  };
}

function _getReportFields({ shot, theme }: ShotCheck): string[] {
  const report = getStoryboardTextFitReport({
    plan: _makePlanWithShot(shot),
    theme: makeStageThemeSnapshot(theme),
  });
  return report.issues.map(prop("field"));
}

function _renderShot({ shot, theme }: ShotCheck): string {
  const plan = _makePlanWithShot(shot);
  Object.assign(globalThis, { __testFrame: FRAME });
  // Captions are off, so the report checks the scene at the plan's height.
  return renderThemedElement({
    source: makeStageThemeSource(theme),
    children: createElement(ShotView, {
      shot,
      frame: FRAME,
      width: plan.width,
      height: plan.height,
    }),
  });
}

function _getRenderError(check: ShotCheck): string | undefined {
  try {
    _renderShot(check);
    return undefined;
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
}

AGREEMENT_ROWS.forEach((row) => {
  test(`a fitting ${row.fit} passes the report and draws`, () => {
    const check = { shot: row.fitting, theme: row.theme };
    assert.equal(_getReportFields(check).includes(row.field), false);
    assert.equal(_getRenderError(check), undefined);
  });
  test(`a failing ${row.fit} is refused at ${row.field} and does not draw`, () => {
    const check = { shot: row.failing, theme: row.theme };
    assert.equal(_getReportFields(check).includes(row.field), true);
    assert.match(_getRenderError(check) ?? "", CANNOT_DRAW);
  });
});
```

- [ ] **Step 4: Run the proof test at the start revision**

```bash
node --import tsx --import ./scripts/yaml/registerYaml.ts --test src/__tests__/stage-preflight-follows-scene-layout.integration.test.tsx > "$EVIDENCE/task2-proof.log" 2>&1; echo "exit=$?"; grep -E "^# (tests|pass|fail)|^not ok" "$EVIDENCE/task2-proof.log"
```

Expected: `exit=0`, `# tests 26`, `# pass 26`, `# fail 0`. These are characterization tests: every row's copies agree at the start revision. If a row fails, fix the input, never the code: a "fitting" input that is reported or does not draw gets shorter copy; a "failing" input that passes gets a longer `W` run, within the field's schema limit (title 100, kicker 160, typography line 120, metric label 60, unit 24, detail 100, callout label 60, headline line 40). A failing render whose message does not match `CANNOT_DRAW` is a real finding: stop and report the message. Record any changed input in the commit body.

- [ ] **Step 5: Add the heading CLI guard**

In `scripts/video/__tests__/themedTextPreflight.integration.test.ts`, add the import:

```ts
import { loadVideoThemeSnapshot } from "../../videoTheme/loadVideoThemeSnapshot/loadVideoThemeSnapshot";
```

and append:

```ts
test("CLI validate reports an overlong stage heading under a Studio theme at shots.0.props.title", async () => {
  const plan: Storyboard = {
    ...makeMixedStoryboardPlan(),
    id: "heading-preflight-fixture",
    captions: false,
    narration: [],
    shots: [
      {
        id: "shot-heading",
        scene: "typography",
        durationInFrames: 90,
        transitionInFrames: 0,
        props: { title: "W".repeat(70), lines: ["Hello world"] },
      },
    ],
  };
  const theme = await loadVideoThemeSnapshot({
    request: { id: "inter-studio" },
  });
  const error = await _capturePreflightError(() => {
    return validate({ plan, workspace: "/nonexistent", theme });
  });
  assert.deepEqual(_pickDiagnostic(error.issues[0]), {
    item: "heading-preflight-fixture",
    field: "shots.0.props.title",
    slotId: "heading",
    tokenPath: "text.stage.sceneHeading",
  });
  assert.match(
    error.message,
    /heading-preflight-fixture: shots\.0\.props\.title \(heading, text\.stage\.sceneHeading\): Text cannot fit legibly/,
  );
});
```

- [ ] **Step 6: Run the CLI test file**

```bash
node --import tsx --import ./scripts/yaml/registerYaml.ts --test scripts/video/__tests__/themedTextPreflight.integration.test.ts > "$EVIDENCE/task2-cli.log" 2>&1; echo "exit=$?"; grep -E "^# (tests|pass|fail)" "$EVIDENCE/task2-cli.log"
```

Expected: `exit=0`, `# tests 8`, `# fail 0`.

- [ ] **Step 7: Stage test set and per-task checks**

Run the stage test set with label `task2` (expected `exit=0`, `# fail 0`, the start count plus 27), then the per-task checks on the four files. No drawing code changed, so no markup compare.

- [ ] **Step 8: Commit**

```bash
git add src/scenes/layout/__tests__/themedStageTestHelpers.ts src/__tests__/stage-preflight-follows-scene-layout.fixtures.ts src/__tests__/stage-preflight-follows-scene-layout.integration.test.tsx scripts/video/__tests__/themedTextPreflight.integration.test.ts
git commit -m "$(cat <<'MSG'
test(ava-video-producer): pin stage preflight and scene agreement for every shared fit

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
MSG
)"
```

---

### Task 3: Scene heading fit in `SceneHeaderLayout`

help-me-pick: implement L1 (hours=0.75 cause=known material=familiar stakes=none verified=no)

**Kind:** mechanical, with one calibrated test input. **High-risk:** no.

**Files:**
- Create: `src/scenes/SceneShell/SceneHeader/SceneHeaderLayout.ts`
- Modify: `src/scenes/SceneShell/SceneHeader/SceneHeader.tsx`
- Modify: `src/showcase/textFit/evaluateStageShotTextFit.ts`
- Modify: `src/__tests__/stage-preflight-follows-scene-layout.integration.test.tsx`

**Constraints.**
- Role read: `text.stage.sceneHeading` only. `SceneHeader` keeps its own `tokens.text.stage.sceneHeading` and `tokens.text.stage.sceneBody` reads for drawing, so passing `tokens.text` adds no usage record. The report passes `theme.semantic.text`.
- Arithmetic kept: `width * SCENE_TITLE_FIT.widthFraction` (was `width * 0.88`), `height: SCENE_TITLE_FIT.height` (was `74`), `requested: heading.fontSize`, `minimum: SCENE_TITLE_FIT.minFontSize` (was `TITLE_MIN_FONT_SIZE`, `32`), `fixedTrackingPx: (heading.letterSpacing ?? 0) * heading.fontSize`.
- Deleted: in `SceneHeader.tsx`, the `TextLayout` import (line 1), the inline `TextLayout.fitTextLines` call (lines 47 to 55, replaced) and `TITLE_MIN_FONT_SIZE` with its docstring (lines 70 to 71). The validator copy `StageSceneGeometryValidation._checkThemedHeadingGeometry` stays until Task 13, because the storyboard refinement still calls it.

- [ ] **Step 1: Write the failing Part A heading case**

In the proof test, change the `node:test` import to `import test, { type TestContext } from "node:test";`, add `makeThemeFromSource` to the destructured helper import, and add after the helper import:

```ts
const { SCENE_TITLE_FIT, SceneHeaderLayout } =
  await import("../scenes/SceneShell/SceneHeader/SceneHeaderLayout");
```

Add after `_getRenderError`:

```ts
/** Long enough to shrink below the heading's size, short enough for 32 px. */
const SHRINKING_TITLE =
  "Quarterly revenue by region, product line and sales channel";

const INTER_THEME: ThemeSourceOptions = { fontId: "inter" };

function _overrideForTest<Target extends object, Key extends keyof Target>({
  context,
  target,
  key,
  value,
}: Readonly<{
  context: TestContext;
  target: Target;
  key: Key;
  value: Target[Key];
}>): void {
  const original = target[key];
  target[key] = value;
  context.after(() => {
    target[key] = original;
  });
}
```

Append:

```ts
test("raising the scene title minimum above a heading's fitted size makes the report and the scene refuse it", (context) => {
  const shot: Shot = {
    id: "shot-1",
    scene: "typography",
    durationInFrames: 90,
    transitionInFrames: 0,
    props: { title: SHRINKING_TITLE, lines: ["Hello world"] },
  };
  const check = { shot, theme: INTER_THEME };
  const { text } = makeThemeFromSource(makeStageThemeSource(INTER_THEME))
    .semantic;
  const fitted = SceneHeaderLayout.fitTitle({
    title: SHRINKING_TITLE,
    width: 1600,
    text,
  });
  assert.ok(
    fitted.fontSize < text.stage.sceneHeading.fontSize,
    "the title must shrink to fit, so the new minimum stays at or below the requested size",
  );
  assert.equal(_getReportFields(check).includes("shots.0.props.title"), false);
  _overrideForTest({
    context,
    target: SCENE_TITLE_FIT,
    key: "minFontSize",
    value: fitted.fontSize + 1,
  });
  assert.equal(_getReportFields(check).includes("shots.0.props.title"), true);
  assert.match(_getRenderError(check) ?? "", CANNOT_DRAW);
});
```

- [ ] **Step 2: Run it and see it fail**

```bash
node --import tsx --import ./scripts/yaml/registerYaml.ts --test src/__tests__/stage-preflight-follows-scene-layout.integration.test.tsx > "$EVIDENCE/task3-red.log" 2>&1; echo "exit=$?"; grep -n "ERR_MODULE_NOT_FOUND\|SceneHeaderLayout" "$EVIDENCE/task3-red.log" | head -3
```

Expected: non-zero exit; the file fails to load with `ERR_MODULE_NOT_FOUND` naming `SceneHeaderLayout`. The behaviour under test, a scene constant that moves the report's verdict, cannot exist before the constant does.

- [ ] **Step 3: Create the shared module**

Create `src/scenes/SceneShell/SceneHeader/SceneHeaderLayout.ts`:

```ts
import { TextLayout, type FittedTextLines } from "../../layout/TextLayout";
import type { ResolvedVideoSemantic } from "../../../videoTheme/videoTheme.types";

/**
 * The scene title's box and its smallest fitted size. `SceneHeaderLayout`
 * reads it on every fit, so a change here moves the drawn heading and the
 * stage text fit report's heading verdict together.
 */
export const SCENE_TITLE_FIT = {
  /** Title width, as a fraction of the canvas width. */
  widthFraction: 0.88,
  /** Title box height, in pixels. */
  height: 74,
  /** The smallest fitted scene title, in pixels. */
  minFontSize: 32,
};

function _fitTitle({
  title,
  width,
  text,
}: Readonly<{
  title: string;
  width: number;
  text: ResolvedVideoSemantic["text"];
}>): FittedTextLines {
  const heading = text.stage.sceneHeading;
  return TextLayout.fitTextLines({
    lines: [title],
    width: width * SCENE_TITLE_FIT.widthFraction,
    height: SCENE_TITLE_FIT.height,
    requested: heading.fontSize,
    minimum: SCENE_TITLE_FIT.minFontSize,
    role: heading,
    fixedTrackingPx: (heading.letterSpacing ?? 0) * heading.fontSize,
  });
}

/**
 * Fits the shared scene heading. `SceneHeader` draws the title at the size
 * it returns, and `evaluateStageShotTextFit` runs it as the heading check, so
 * the drawing and its preflight cannot disagree.
 */
export const SceneHeaderLayout = {
  /** Fits a scene title into the header box, throwing when no size fits. */
  fitTitle: _fitTitle,
};
```

- [ ] **Step 4: Draw with it**

In `SceneHeader.tsx`, replace the import `import { TextLayout } from "../../layout/TextLayout";` with `import { SceneHeaderLayout } from "./SceneHeaderLayout";`, replace

```tsx
  const titleSize = title
    ? TextLayout.fitTextLines({
        lines: [title],
        width: width * 0.88,
        height: 74,
        requested: heading.fontSize,
        minimum: TITLE_MIN_FONT_SIZE,
        role: heading,
        fixedTrackingPx: (heading.letterSpacing ?? 0) * heading.fontSize,
      }).fontSize
    : heading.fontSize;
```

with

```tsx
  const titleSize = title
    ? SceneHeaderLayout.fitTitle({ title, width, text: tokens.text }).fontSize
    : heading.fontSize;
```

and delete the last two lines of the file:

```tsx
/** The smallest fitted scene title, in pixels. */
const TITLE_MIN_FONT_SIZE = 32;
```

- [ ] **Step 5: Check with it**

In `src/showcase/textFit/evaluateStageShotTextFit.ts`, add `import { SceneHeaderLayout } from "../../scenes/SceneShell/SceneHeader/SceneHeaderLayout";` and replace the heading check

```ts
    check: () => {
      StageSceneGeometryValidation.checkHeading({
        title: headingTitle,
        width: plan.width,
        theme,
      });
    },
```

with

```ts
    check: () => {
      SceneHeaderLayout.fitTitle({
        title: headingTitle,
        width: plan.width,
        text: theme.semantic.text,
      });
    },
```

The `StageSceneGeometryValidation` import stays (`SCENE_SHELL_SCENES` and `getShotHeadingProps` move in Task 13).

- [ ] **Step 6: Run the proof test**

Same command as Step 2, log `task3-green.log`. Expected: `exit=0`, `# tests 27`, `# fail 0`. If the precondition assertion fails, the probe title fits at its requested size: lengthen `SHRINKING_TITLE` (100 characters at most). If `fitTitle` throws in the probe, shorten it.

- [ ] **Step 7: Stage test set, markup compare, per-task checks**

Stage test set with label `task3` (expected `# fail 0`); `bash "$EVIDENCE/compareStageMarkup.sh" task3` (expected `markup diff exit=0`); per-task checks on the four files.

- [ ] **Step 8: Commit**

```bash
git add src/scenes/SceneShell/SceneHeader/SceneHeaderLayout.ts src/scenes/SceneShell/SceneHeader/SceneHeader.tsx src/showcase/textFit/evaluateStageShotTextFit.ts src/__tests__/stage-preflight-follows-scene-layout.integration.test.tsx
git commit -m "$(cat <<'MSG'
refactor(ava-video-producer): share the scene heading fit with its preflight

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
MSG
)"
```

---

### Task 4: Bar comparison columns and hero in `BarComparisonLayout`

help-me-pick: implement L1 (hours=0.5 cause=known material=familiar stakes=none verified=no)

**Kind:** mechanical. **High-risk:** no.

**Files:**
- Create: `src/scenes/BarComparisonScene/BarComparisonLayout.ts`
- Modify: `src/scenes/BarComparisonScene/BarComparisonScene.tsx`, `src/scenes/BarComparisonScene/BarPanel/BarPanel.tsx`
- Modify: `src/showcase/textFit/evaluateBarOrWindowShot.ts`

**Constraints.**
- Role read: `text.stage.heroFigure`. `BarPanel` passes `theme.semantic.text`: it reads its `theme` prop, which `BarComparisonScene` takes from `useVideoTheme()` (not proxied) (P6). The report passes `theme.semantic.text`.
- Arithmetic kept: `boundsWidth * PANEL_GAP`, `(boundsWidth - gap * (panelCount - 1)) / panelCount`, the hero string `${formatMetric({ value, precision: precision ?? 0 })}${unit ?? ""}`, `rect.height * 0.3`, `requested: 150`, `minimum: 40`. The report passes `rect: { width: panelWidth, height: bounds.height }`, which is what `BarPanelList` gives `BarPanel` (`rect.height` is `bounds.height`).
- Deleted: `BarComparisonScene.tsx` lines 21 to 22 (`PANEL_GAP` and its docstring, moved) and the two column lines 105 to 106 (replaced); `BarPanel.tsx` lines 71 to 82 (hero string and fit, replaced). The report stops calling `StageSceneGeometryValidation.getBarPanelWidth`, `formatBarPanelHero` and `checkBarComparisonPanel`; those stay in the validator until Task 13.
- No refactor-only red test (P2): the Part B bar hero rows and the markup compare are the guard.

- [ ] **Step 1: Confirm the guard is green**

```bash
node --import tsx --import ./scripts/yaml/registerYaml.ts --test --test-name-pattern="bar comparison hero" src/__tests__/stage-preflight-follows-scene-layout.integration.test.tsx > "$EVIDENCE/task4-guard.log" 2>&1; echo "exit=$?"; grep -E "^# (pass|fail)" "$EVIDENCE/task4-guard.log"
```

Expected: `exit=0`, `# pass 2`, `# fail 0`.

- [ ] **Step 2: Create the shared module**

Create `src/scenes/BarComparisonScene/BarComparisonLayout.ts`:

```ts
import { TextLayout, type FittedTextLines } from "../layout/TextLayout";
import type { ResolvedVideoSemantic } from "../../videoTheme/videoTheme.types";
import type { Rect } from "../layout/SceneGeometry";
import type { BarComparisonPanel } from "../scenes.types";

/** Gap between two panels, as a fraction of the content width. */
const PANEL_GAP = 0.06;

function _getPanelColumns({
  boundsWidth,
  panelCount,
}: Readonly<{ boundsWidth: number; panelCount: number }>): {
  gap: number;
  panelWidth: number;
} {
  const gap = boundsWidth * PANEL_GAP;
  const panelWidth = (boundsWidth - gap * (panelCount - 1)) / panelCount;
  return { gap, panelWidth };
}

function _getHeroText(
  panel: Readonly<Pick<BarComparisonPanel, "value" | "precision" | "unit">>,
): string {
  return `${TextLayout.formatMetric({
    value: panel.value,
    precision: panel.precision ?? 0,
  })}${panel.unit ?? ""}`;
}

function _fitHero({
  heroText,
  rect,
  text,
}: Readonly<{
  heroText: string;
  rect: Readonly<Pick<Rect, "width" | "height">>;
  text: ResolvedVideoSemantic["text"];
}>): FittedTextLines {
  return TextLayout.fitTextLines({
    lines: [heroText],
    width: rect.width,
    height: rect.height * 0.3,
    requested: 150,
    minimum: 40,
    role: text.stage.heroFigure,
  });
}

/**
 * Bar comparison panel columns and hero figure fit. `BarComparisonScene` and
 * `BarPanel` draw with them, and `evaluateBarOrWindowShot` runs them as the
 * hero check, so a panel cannot be drawn one way and checked another.
 */
export const BarComparisonLayout = {
  /** Splits the content width into the panel columns and their gap. */
  getPanelColumns: _getPanelColumns,
  /** The hero a panel draws: its value at its precision, then its unit. */
  getHeroText: _getHeroText,
  /** Fits a panel's hero figure into the top of its panel. */
  fitHero: _fitHero,
};
```

- [ ] **Step 3: Draw with it**

In `BarComparisonScene.tsx`, add `import { BarComparisonLayout } from "./BarComparisonLayout";`, delete

```tsx
/** Gap between two panels, as a fraction of the content width. */
const PANEL_GAP = 0.06;
```

and replace

```tsx
  const gap = bounds.width * PANEL_GAP;
  const panelWidth = (bounds.width - gap * (panels.length - 1)) / panels.length;
```

with

```tsx
  const { gap, panelWidth } = BarComparisonLayout.getPanelColumns({
    boundsWidth: bounds.width,
    panelCount: panels.length,
  });
```

In `BarPanel.tsx`, change `import { TextLayout } from "../../layout/TextLayout";` to `import type { TextLayout } from "../../layout/TextLayout";` (it stays only in `PanelLayout.hero`'s type), add `import { BarComparisonLayout } from "../BarComparisonLayout";`, and replace

```tsx
  const heroText = `${TextLayout.formatMetric({
    value: panel.value,
    precision: panel.precision ?? 0,
  })}${panel.unit ?? ""}`;
  const hero = TextLayout.fitTextLines({
    lines: [heroText],
    width: rect.width,
    height: rect.height * 0.3,
    requested: 150,
    minimum: 40,
    role: theme.semantic.text.stage.heroFigure,
  });
```

with

```tsx
  const hero = BarComparisonLayout.fitHero({
    heroText: BarComparisonLayout.getHeroText(panel),
    rect,
    text: theme.semantic.text,
  });
```

- [ ] **Step 4: Check with it**

In `evaluateBarOrWindowShot.ts`, add `import { BarComparisonLayout } from "../../scenes/BarComparisonScene/BarComparisonLayout";` and replace the body of `_evaluateBarComparisonShot` from `const panelWidth = ...` through the `check` callback with:

```ts
  const { panelWidth } = BarComparisonLayout.getPanelColumns({
    boundsWidth: bounds.width,
    panelCount: shot.props.panels.length,
  });
  const { heroFigure } = theme.semantic.text.stage;
  return shot.props.panels.flatMap((panel, panelIndex) => {
    const heroText = BarComparisonLayout.getHeroText(panel);
    return runStageGeometryCheck({
      check: () => {
        BarComparisonLayout.fitHero({
          heroText,
          rect: { width: panelWidth, height: bounds.height },
          text: theme.semantic.text,
        });
      },
```

The `spec` object after it is unchanged (slot `bar-comparison.panel.N`, field `shots.N.props.panels.N.value`, token path `text.stage.heroFigure`, offending text `heroText`).

- [ ] **Step 5: Run the guard, the stage test set and the markup compare**

Step 1's command (expected `# pass 2`), stage test set with label `task4` (expected `# fail 0`), `bash "$EVIDENCE/compareStageMarkup.sh" task4` (expected `markup diff exit=0`), then the per-task checks on the four files.

- [ ] **Step 6: Commit**

```bash
git add src/scenes/BarComparisonScene/BarComparisonLayout.ts src/scenes/BarComparisonScene/BarComparisonScene.tsx src/scenes/BarComparisonScene/BarPanel/BarPanel.tsx src/showcase/textFit/evaluateBarOrWindowShot.ts
git commit -m "$(cat <<'MSG'
refactor(ava-video-producer): share the bar comparison panel and hero fit with its preflight

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
MSG
)"
```

---

### Task 5: Window headline fit in `TiltedWindowLayout`

help-me-pick: implement L1 (hours=0.5 cause=known material=familiar stakes=none verified=no)

**Kind:** mechanical. **High-risk:** no.

**Files:**
- Create: `src/scenes/TiltedWindowScene/TiltedWindowLayout.ts`
- Modify: `src/scenes/TiltedWindowScene/WindowHeadlines/WindowHeadlines.tsx`
- Modify: `src/showcase/textFit/evaluateBarOrWindowShot.ts`
- Modify: `src/__tests__/stage-preflight-follows-scene-layout.integration.test.tsx`

**Constraints.**
- Role read: `text.stage.windowHeadline`. `WindowHeadlines` passes `theme.semantic.text` (it reads `useVideoTheme()`, P6). Nothing is added to `windowTilt.ts` (spec rule 4.4): the module imports `HEADLINE_BOX` from it.
- Arithmetic kept: `width * HEADLINE_BOX.width`, `height * 0.3`, `Math.round(height * 0.066)`, `minimum: 32`. `WindowHeadlines` keeps computing `columnWidth = width * HEADLINE_BOX.width` for drawing.
- Deleted: in `WindowHeadlines.tsx`, the `role:` argument (line 48), the `role` option type (lines 73 to 75), the `role` destructure (line 85) and the inline fit (lines 93 to 100, replaced). The report stops calling `StageSceneGeometryValidation.checkTiltedHeadline`.
- The Part A `HEADLINE_BOX` case passes before and after this task (the validator copy already reads `HEADLINE_BOX.width`), so it lands as a guard (P2).

- [ ] **Step 1: Add the Part A headline case (guard)**

In the proof test, add after the helper imports:

```ts
const { HEADLINE_BOX } =
  await import("../scenes/TiltedWindowScene/windowTilt");
```

add `makeWindowShot` to the fixtures import, and append:

```ts
test("narrowing HEADLINE_BOX makes the report and the scene refuse a headline both accepted", (context) => {
  const check = { shot: makeWindowShot("Ship faster"), theme: INTER_THEME };
  const field = "shots.0.props.headlines.0.lines";
  assert.equal(_getReportFields(check).includes(field), false);
  _overrideForTest({ context, target: HEADLINE_BOX, key: "width", value: 0.02 });
  assert.equal(_getReportFields(check).includes(field), true);
  assert.match(_getRenderError(check) ?? "", CANNOT_DRAW);
});
```

Run the proof test (Task 3 Step 2's command, log `task5-guard.log`). Expected: `# tests 28`, `# fail 0`.

- [ ] **Step 2: Create the shared module**

Create `src/scenes/TiltedWindowScene/TiltedWindowLayout.ts`:

```ts
import { TextLayout, type FittedTextLines } from "../layout/TextLayout";
import { HEADLINE_BOX } from "./windowTilt";
import type { ResolvedVideoSemantic } from "../../videoTheme/videoTheme.types";

function _fitHeadline({
  lines,
  width,
  height,
  text,
}: Readonly<{
  lines: string[];
  width: number;
  height: number;
  text: ResolvedVideoSemantic["text"];
}>): FittedTextLines {
  return TextLayout.fitTextLines({
    lines,
    width: width * HEADLINE_BOX.width,
    height: height * 0.3,
    requested: Math.round(height * 0.066),
    minimum: 32,
    role: text.stage.windowHeadline,
  });
}

/**
 * Tilted window text fits. `WindowHeadlines` draws with them, and
 * `evaluateBarOrWindowShot` runs them as the headline checks, so a headline
 * cannot be drawn one way and checked another.
 */
export const TiltedWindowLayout = {
  /** Fits one headline into the column beside the window. */
  fitHeadline: _fitHeadline,
};
```

- [ ] **Step 3: Draw with it**

In `WindowHeadlines.tsx`, change `import { TextLayout } from "../../layout/TextLayout";` to `import type { TextLayout } from "../../layout/TextLayout";`, add `import { TiltedWindowLayout } from "../TiltedWindowLayout";`, replace `role: theme.semantic.text.stage.windowHeadline,` in the `_getHeadlineLayoutFromStage` call with `text: theme.semantic.text,`, and in `HeadlineLayoutOptions` replace

```tsx
  role: ReturnType<
    typeof useVideoTheme
  >["semantic"]["text"]["stage"]["windowHeadline"];
```

with

```tsx
  text: ReturnType<typeof useVideoTheme>["semantic"]["text"];
```

In `_getHeadlineLayoutFromStage`, rename the destructured `role` to `text` and replace

```tsx
  const fitted = TextLayout.fitTextLines({
    lines: headline.lines,
    width: columnWidth,
    height: height * 0.3,
    requested: Math.round(height * 0.066),
    minimum: 32,
    role,
  });
```

with

```tsx
  const fitted = TiltedWindowLayout.fitHeadline({
    lines: headline.lines,
    width,
    height,
    text,
  });
```

- [ ] **Step 4: Check with it**

In `evaluateBarOrWindowShot.ts`, add `import { TiltedWindowLayout } from "../../scenes/TiltedWindowScene/TiltedWindowLayout";` and replace the headline check

```ts
      check: () => {
        StageSceneGeometryValidation.checkTiltedHeadline({
          lines: headline.lines,
          width: plan.width,
          height: sceneHeight,
          theme,
        });
      },
```

with

```ts
      check: () => {
        TiltedWindowLayout.fitHeadline({
          lines: headline.lines,
          width: plan.width,
          height: sceneHeight,
          text: theme.semantic.text,
        });
      },
```

- [ ] **Step 5: Run the proof test, the stage test set and the markup compare**

Proof test (expected `# tests 28`, `# fail 0`), stage test set with label `task5`, `bash "$EVIDENCE/compareStageMarkup.sh" task5` (expected `markup diff exit=0`), per-task checks on the four files.

- [ ] **Step 6: Commit**

```bash
git add src/scenes/TiltedWindowScene/TiltedWindowLayout.ts src/scenes/TiltedWindowScene/WindowHeadlines/WindowHeadlines.tsx src/showcase/textFit/evaluateBarOrWindowShot.ts src/__tests__/stage-preflight-follows-scene-layout.integration.test.tsx
git commit -m "$(cat <<'MSG'
refactor(ava-video-producer): share the window headline fit with its preflight

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
MSG
)"
```

---

### Task 6: A race counter no size fits is refused under a curated theme and drawn at its smallest size

help-me-pick: implement L2 (hours=1.5 cause=known material=familiar stakes=none verified=no)

**Kind:** judgement (behaviour change, several red tests). **High-risk:** no.

**Files:**
- Modify: `src/scenes/TiltedWindowScene/TiltedWindowLayout.ts`
- Modify: `src/scenes/TiltedWindowScene/RaceStats/RaceCounter.tsx`
- Modify: `src/showcase/textFit/evaluateBarOrWindowShot.ts`
- Modify: `src/scenes/layout/__tests__/themedStageTestHelpers.ts`
- Modify: `src/__tests__/stage-preflight-follows-scene-layout.fixtures.ts`, `src/__tests__/stage-preflight-follows-scene-layout.integration.test.tsx`
- Modify: `src/showcase/textFit/__tests__/stageAttribution.integration.test.ts`
- Modify: `src/scenes/layout/__tests__/themedStageValidation.integration.test.ts`
- Modify: `scripts/video/__tests__/themedTextPreflight.integration.test.ts`

**Constraints.**
- Role read: `text.stage.windowHeadline`, by `fitCounter` and again by `RaceCounter` for `stageStyle` on curated themes. `RaceCounter` passes `tokens.text` (it read `tokens.text.stage.windowHeadline` from `useVideoTokens()` before), so the usage record is the same path.
- Arithmetic kept: `targetSize = height * RACE_COUNTER_FIT.heightFraction` (was `line.height * 0.1`), the `measureTextRun({ text: "0", fontSize: targetSize, role })` curated test, `Math.max(RACE_COUNTER_FIT.minFontSize, Math.floor(targetSize * RACE_COUNTER_FIT.minSizeFraction))` (was `Math.max(24, Math.floor(targetSize * 0.5))`), and `fitCounterRange`'s arguments (`from ?? 0`, `to`, `precision ?? 1`, `unit`, `PAIR_BOXES[side].width * width`, `maxFontSize: targetSize`, `minFontSize`, `role`).
- The one drawing change: curated, and only when no size fits, the counter is drawn at its minimum instead of its target. Classic is unchanged: no range is measured, nothing is refused.
- Deleted: `RaceCounter._getCounterSizing`'s body (lines 29 to 54, replaced), the `PAIR_BOXES` import and the `ResolvedTypeStyle` type import. The report stops calling `StageSceneGeometryValidation.checkTiltedPair` (it stays in the validator until Task 13).
- The report check keeps today's scope (every pair column, whatever the layout) and attribution (slot `tilted-window.pair.M`, field `shots.N.props.pair.M.counter`, token path `text.stage.windowHeadline`, reason `stage-fit`).

- [ ] **Step 1: Add the counter fixtures and the markup reader**

Append to `src/__tests__/stage-preflight-follows-scene-layout.fixtures.ts`:

```ts
/** The report field of the left race counter. */
export const COUNTER_FIELD = "shots.0.props.pair.0.counter";

/** A race pair whose left counter runs to `leftCounter`, for counter cases. */
export function makePairShot(
  leftCounter: Readonly<{ to: number; precision?: number }>,
): Shot {
  const window = { kind: "image", src: "media/a.png" } as const;
  return {
    ...SHOT,
    scene: "tilted-window",
    props: {
      layout: "pair",
      pair: [
        {
          label: "Left",
          window,
          counter: { from: 0, startFrame: 0, endFrame: 30, ...leftCounter },
        },
        {
          label: "Right",
          window,
          counter: { from: 0, to: 20, startFrame: 0, endFrame: 30 },
        },
      ],
    },
  };
}
```

Append to `src/scenes/layout/__tests__/themedStageTestHelpers.ts`:

```ts
/**
 * Reads the pixel `font-size` of the element whose text starts with
 * `counterText` in rendered markup, for race counter tests that check the
 * size a counter is drawn at. Undefined when no element shows that text.
 */
export function getCounterFontSizeFromMarkup({
  markup,
  counterText,
}: Readonly<{ markup: string; counterText: string }>): number | undefined {
  const escapedText = counterText.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = new RegExp(
    `font-size:([\\d.]+)px[^>]*>${escapedText}`,
  ).exec(markup);
  return match ? Number(match[1]) : undefined;
}
```

- [ ] **Step 2: Write the failing report tests**

In `stageAttribution.integration.test.ts`, add after the existing imports:

```ts
import "../../../../tests/helpers/registerRemotionTestHooks";
import { makePairShot } from "../../../__tests__/stage-preflight-follows-scene-layout.fixtures";

// Loaded after the hooks register, as the themed stage tests load it.
const { makeStageThemeSnapshot } =
  await import("../../../scenes/layout/__tests__/themedStageTestHelpers");
```

(where oxfmt puts the hooks side-effect import among the static imports does not matter: the static imports need no stubs, and the helpers file loads through `await import` after every static import has run), and append:

```ts
function _getCounterIssues(
  report: ReturnType<typeof getStoryboardTextFitReport>,
): ReturnType<typeof getStoryboardTextFitReport>["issues"] {
  return report.issues.filter((issue) => {
    return issue.slotId.startsWith("tilted-window.pair.");
  });
}

test("a race counter no size fits is refused at pair.0.counter under a curated theme", () => {
  const report = getStoryboardTextFitReport({
    plan: _makePlanWithShot(makePairShot({ to: 1e20, precision: 3 })),
    theme: makeStageThemeSnapshot({ fontId: "inter" }),
  });
  const counterIssues = _getCounterIssues(report);
  assert.deepEqual(
    counterIssues.map((issue) => {
      return [issue.field, issue.slotId, issue.tokenPath, issue.reason];
    }),
    [
      [
        "shots.0.props.pair.0.counter",
        "tilted-window.pair.0",
        "text.stage.windowHeadline",
        "stage-fit",
      ],
    ],
  );
  assert.match(counterIssues[0].message, /^Counter cannot fit legibly in its window/);
});

test("Classic reports no counter issue for a race counter no size fits", () => {
  const report = getStoryboardTextFitReport({
    plan: _makePlanWithShot(makePairShot({ to: 1e20, precision: 3 })),
  });
  assert.deepEqual(_getCounterIssues(report), []);
});

test("a fitting race counter reports no counter issue under Classic or a curated theme", () => {
  const plan = _makePlanWithShot(makePairShot({ to: 10 }));
  [undefined, makeStageThemeSnapshot({ fontId: "inter" })].forEach((theme) => {
    assert.deepEqual(
      _getCounterIssues(getStoryboardTextFitReport({ plan, theme })),
      [],
    );
  });
});
```

- [ ] **Step 3: Write the failing scene test**

In `themedStageValidation.integration.test.ts`, add `getCounterFontSizeFromMarkup` to the helper import and append after the `RaceCounter honors curated normal figures` test:

```ts
test("RaceCounter draws a counter no size fits at its smallest size on curated themes", () => {
  const markup = renderThemedElement({
    source: makeStageThemeSource({ fontId: "inter" }),
    children: createElement(TiltedWindowScene, {
      frame: 30,
      height: 1000,
      layout: "pair",
      pair: [
        {
          ...makeRaceColumnFixture({ label: "Left", to: 1e20 }),
          counter: { from: 0, to: 1e20, precision: 3, startFrame: 0, endFrame: 30 },
        },
        makeRaceColumnFixture({ label: "Right", to: 20 }),
      ],
    }),
  });
  // A 1000 px scene targets 100 px; the smallest size is max(24, 100 / 2).
  assert.equal(
    getCounterFontSizeFromMarkup({
      markup,
      counterText: "100,000,000,000,000,000,000.000",
    }),
    50,
  );
});
```

- [ ] **Step 4: Write the failing CLI test**

In `themedTextPreflight.integration.test.ts`, append:

```ts
test("CLI validate refuses a race counter no size fits under a Studio theme at its own field", async () => {
  const window = { kind: "image", src: "media/a.png" } as const;
  const plan: Storyboard = {
    ...makeMixedStoryboardPlan(),
    id: "counter-preflight-fixture",
    captions: false,
    narration: [],
    shots: [
      {
        id: "shot-pair",
        scene: "tilted-window",
        durationInFrames: 90,
        transitionInFrames: 0,
        props: {
          layout: "pair",
          pair: [
            { label: "Left", window, counter: { from: 0, to: 1e20, precision: 3, startFrame: 0, endFrame: 30 } },
            { label: "Right", window, counter: { from: 0, to: 20, startFrame: 0, endFrame: 30 } },
          ],
        },
      },
    ],
  };
  const theme = await loadVideoThemeSnapshot({ request: { id: "inter-studio" } });
  const error = await _capturePreflightError(() => {
    return validate({ plan, workspace: "/nonexistent", theme });
  });
  assert.deepEqual(error.issues.map(_pickDiagnostic), [
    {
      item: "counter-preflight-fixture",
      field: "shots.0.props.pair.0.counter",
      slotId: "tilted-window.pair.0",
      tokenPath: "text.stage.windowHeadline",
    },
  ]);
});
```

- [ ] **Step 5: Write the failing proof test cases**

In the proof test, add `COUNTER_FIELD` and `makePairShot` to the fixtures import, `getCounterFontSizeFromMarkup` to the helper import, and add after the `HEADLINE_BOX` import:

```ts
const { RACE_COUNTER_FIT, TiltedWindowLayout } =
  await import("../scenes/TiltedWindowScene/TiltedWindowLayout");
```

Append:

```ts
/** Every proof plan is 1000 px tall with captions off. */
const SCENE_HEIGHT = 1000;

function _getLeftCounterFontSize(
  check: ShotCheck & Readonly<{ counterText: string }>,
): number | undefined {
  return getCounterFontSizeFromMarkup({
    markup: _renderShot(check),
    counterText: check.counterText,
  });
}

function _getSmallestCounterSize(): number {
  const targetSize = SCENE_HEIGHT * RACE_COUNTER_FIT.heightFraction;
  return Math.max(
    RACE_COUNTER_FIT.minFontSize,
    Math.floor(targetSize * RACE_COUNTER_FIT.minSizeFraction),
  );
}

test("a fitting race counter passes the report and draws above its smallest size", () => {
  const check = { shot: makePairShot({ to: 10 }), theme: INTER_THEME };
  assert.equal(_getReportFields(check).includes(COUNTER_FIELD), false);
  assert.notEqual(
    _getLeftCounterFontSize({ ...check, counterText: "10.0" }),
    _getSmallestCounterSize(),
  );
});

test("a race counter no size fits is refused at its field and drawn at its smallest size", () => {
  const check = {
    shot: makePairShot({ to: 1e20, precision: 3 }),
    theme: INTER_THEME,
  };
  assert.equal(_getReportFields(check).includes(COUNTER_FIELD), true);
  assert.equal(
    _getLeftCounterFontSize({
      ...check,
      counterText: "100,000,000,000,000,000,000.000",
    }),
    _getSmallestCounterSize(),
  );
});

test("raising the race counter minimum above a counter's fitted size makes the report refuse it and the scene draw it at that minimum", (context) => {
  const counter = { from: 0, to: 1234567890, precision: 1 };
  const check = { shot: makePairShot(counter), theme: INTER_THEME };
  const { text } = makeThemeFromSource(makeStageThemeSource(INTER_THEME))
    .semantic;
  const sizing = TiltedWindowLayout.fitCounter({
    counter,
    side: 0,
    width: 1600,
    height: SCENE_HEIGHT,
    text,
  });
  assert.ok(
    sizing.fits &&
      sizing.fontSize < SCENE_HEIGHT * RACE_COUNTER_FIT.heightFraction,
    "the counter must shrink to fit, so the new minimum stays below its target",
  );
  assert.equal(_getReportFields(check).includes(COUNTER_FIELD), false);
  const raisedMinimum = sizing.fontSize + 1;
  _overrideForTest({
    context,
    target: RACE_COUNTER_FIT,
    key: "minFontSize",
    value: raisedMinimum,
  });
  assert.equal(_getReportFields(check).includes(COUNTER_FIELD), true);
  assert.equal(
    _getLeftCounterFontSize({ ...check, counterText: "1,234,567,890.0" }),
    raisedMinimum,
  );
});
```

- [ ] **Step 6: Run the red tests**

```bash
node --import tsx --import ./scripts/yaml/registerYaml.ts --test src/__tests__/stage-preflight-follows-scene-layout.integration.test.tsx src/showcase/textFit/__tests__/stageAttribution.integration.test.ts src/scenes/layout/__tests__/themedStageValidation.integration.test.ts scripts/video/__tests__/themedTextPreflight.integration.test.ts > "$EVIDENCE/task6-red.log" 2>&1; echo "exit=$?"; grep -E "^# (tests|pass|fail)|^not ok" "$EVIDENCE/task6-red.log"
```

Expected: non-zero exit and exactly these failing, for these reasons:
- `a race counter no size fits is refused at pair.0.counter under a curated theme`: no counter issue (the start revision accepts the range).
- `RaceCounter draws a counter no size fits at its smallest size on curated themes`: `100 !== 50` (drawn at its target).
- `CLI validate refuses a race counter no size fits ...`: `Expected TextFitPreflightError` (validation passes preflight and stops at a later asset or schema check).
- `a race counter no size fits is refused at its field and drawn at its smallest size`: no issue at the field.
- `raising the race counter minimum ...`: `TypeError` reading `fitCounter` (not exported yet).
- `a fitting race counter passes the report ...` fails too, on `RACE_COUNTER_FIT` being undefined in `_getSmallestCounterSize`; it is a guard and turns green with the constant.

Every other test passes. If `a fitting race counter reports no counter issue ...` or `Classic reports no counter issue ...` fails, stop: they describe the start revision.

- [ ] **Step 7: Add the counter fit**

In `TiltedWindowLayout.ts`, change the `windowTilt` import to `import { HEADLINE_BOX, PAIR_BOXES } from "./windowTilt";`, add `import type { RaceColumn } from "../scenes.types";`, and add above `_fitHeadline`:

```ts
/**
 * How the race counter sizes itself against the scene height.
 * `TiltedWindowLayout.fitCounter` reads it on every call, so a change here
 * moves the drawn counter and the stage text fit report's pair verdict
 * together.
 */
export const RACE_COUNTER_FIT = {
  /** Target counter size, as a fraction of the scene height. */
  heightFraction: 0.1,
  /** The smallest counter size, in pixels. */
  minFontSize: 24,
  /** The smallest counter size, as a fraction of the target size. */
  minSizeFraction: 0.5,
};

/**
 * The size a race counter draws at. `isCurated` is false under Classic, where
 * the counter is never fitted. `fits` is false when no size from the target
 * down to the smallest one holds the whole range in the counter's window.
 */
type CounterFit = { fontSize: number; isCurated: boolean; fits: boolean };
```

Add after `_fitHeadline`:

```ts
function _fitCounter({
  counter,
  side,
  width,
  height,
  text,
}: Readonly<{
  counter: Readonly<
    Pick<RaceColumn["counter"], "from" | "to" | "precision" | "unit">
  >;
  side: number;
  width: number;
  height: number;
  text: ResolvedVideoSemantic["text"];
}>): CounterFit {
  const role = text.stage.windowHeadline;
  const targetSize = height * RACE_COUNTER_FIT.heightFraction;
  const isCurated = Boolean(
    TextLayout.measureTextRun({ text: "0", fontSize: targetSize, role }),
  );
  if (!isCurated) {
    return { fontSize: targetSize, isCurated: false, fits: true };
  }
  const minFontSize = Math.max(
    RACE_COUNTER_FIT.minFontSize,
    Math.floor(targetSize * RACE_COUNTER_FIT.minSizeFraction),
  );
  const fitted = TextLayout.fitCounterRange({
    from: counter.from ?? 0,
    to: counter.to,
    precision: counter.precision ?? 1,
    unit: counter.unit,
    width: PAIR_BOXES[side].width * width,
    maxFontSize: targetSize,
    minFontSize,
    role,
  });
  return fitted
    ? { fontSize: fitted.fontSize, isCurated: true, fits: true }
    : { fontSize: minFontSize, isCurated: true, fits: false };
}
```

Replace the module object with:

```ts
/**
 * Tilted window text fits. `WindowHeadlines` and `RaceCounter` draw with
 * them, and `evaluateBarOrWindowShot` runs them as the headline and pair
 * checks, so a headline or a counter cannot be drawn one way and checked
 * another.
 */
export const TiltedWindowLayout = {
  /** Fits one headline into the column beside the window. */
  fitHeadline: _fitHeadline,
  /**
   * Sizes a race counter over its whole range in its window, from its target
   * size down to its smallest, and says whether any size fits.
   */
  fitCounter: _fitCounter,
};
```

- [ ] **Step 8: Draw with it**

In `RaceCounter.tsx`, remove `import { PAIR_BOXES } from "../windowTilt";` and `import type { ResolvedTypeStyle } from "../../../videoTheme/videoTheme.types";`, add `import { TiltedWindowLayout } from "../TiltedWindowLayout";` and `import type { ResolvedVideoSemantic } from "../../../videoTheme/videoTheme.types";`, and replace `_getCounterSizing` with:

```tsx
function _getCounterSizing({
  counter,
  line,
  text,
}: Readonly<{
  counter: RaceColumn["counter"];
  line: StatLineProps;
  text: ResolvedVideoSemantic["text"];
}>): { fontSize: number; stageStyle: CSSProperties } {
  const { fontSize, isCurated } = TiltedWindowLayout.fitCounter({
    counter,
    side: line.side,
    width: line.width,
    height: line.height,
    text,
  });
  if (!isCurated) {
    return { fontSize, stageStyle: {} };
  }
  return {
    fontSize,
    stageStyle: StageTheme.getStageTextStyle({
      role: text.stage.windowHeadline,
      fields: ["fontFamily"],
      sizePx: fontSize,
    }),
  };
}
```

In `RaceCounter`, replace `role: tokens.text.stage.windowHeadline,` in the `_getCounterSizing` call with `text: tokens.text,`. `TextLayout` stays imported (it formats the counter value).

- [ ] **Step 9: Refuse it in the report**

In `evaluateBarOrWindowShot.ts`, add above `_evaluateTiltedPairs`:

```ts
function _assertCounterFits(
  options: Parameters<typeof TiltedWindowLayout.fitCounter>[0],
): void {
  if (!TiltedWindowLayout.fitCounter(options).fits) {
    throw new Error(
      "Counter cannot fit legibly in its window; shorten the range, reduce the precision or shorten the unit",
    );
  }
}
```

In `_evaluateTiltedPairs`, add `plan` to the destructured options and replace the check

```ts
      check: () => {
        StageSceneGeometryValidation.checkTiltedPair({
          counter: column.counter,
          height: sceneHeight,
          theme,
        });
      },
```

with

```ts
      check: () => {
        _assertCounterFits({
          counter: column.counter,
          side: columnIndex,
          width: plan.width,
          height: sceneHeight,
          text: theme.semantic.text,
        });
      },
```

- [ ] **Step 10: Run the tests green**

Step 6's command, log `task6-green.log`. Expected: `exit=0`, `# fail 0`; the proof test now has 31 tests, `stageAttribution` 6, `themedStageValidation` 10, `themedTextPreflight` 9. If the `raising the race counter minimum` precondition fails, the probe counter fits at its target: lengthen `to` (for example `12345678901`, keeping it within 15 digits).

- [ ] **Step 11: Stage test set, markup compare, per-task checks**

Stage test set with label `task6` (expected `# fail 0`), `bash "$EVIDENCE/compareStageMarkup.sh" task6` (expected `markup diff exit=0`: no shipped plan has a counter that cannot fit, so Classic and Studio markup are unchanged; any difference is a stop), per-task checks on the nine files.

- [ ] **Step 12: Commit**

```bash
git add src/scenes/TiltedWindowScene/TiltedWindowLayout.ts src/scenes/TiltedWindowScene/RaceStats/RaceCounter.tsx src/showcase/textFit/evaluateBarOrWindowShot.ts src/scenes/layout/__tests__/themedStageTestHelpers.ts src/__tests__/stage-preflight-follows-scene-layout.fixtures.ts src/__tests__/stage-preflight-follows-scene-layout.integration.test.tsx src/showcase/textFit/__tests__/stageAttribution.integration.test.ts src/scenes/layout/__tests__/themedStageValidation.integration.test.ts scripts/video/__tests__/themedTextPreflight.integration.test.ts
git commit -m "$(cat <<'MSG'
fix(ava-video-producer): refuse a race counter no size fits and draw it at its minimum

Under a curated theme the stage text fit report now refuses a tilted
window counter whose range fits its window at no size, at
shots.N.props.pair.M.counter, and RaceCounter draws such a counter at
its smallest size instead of its target. Classic is unchanged.

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
MSG
)"
```

---

### Task 7: Typography lines in `TypographyLayout`

help-me-pick: implement L1 (hours=0.5 cause=known material=familiar stakes=none verified=no)

**Kind:** mechanical. **High-risk:** no.

**Files:**
- Create: `src/scenes/TypographyScene/TypographyLayout.ts`
- Modify: `src/scenes/TypographyScene/TypographyScene.tsx`
- Modify: `src/showcase/textFit/stageSceneCheckHelpers.ts`

**Constraints.**
- Roles read: `text.stage.sceneBody` for a caption, otherwise `text.stage.sceneHeading` (spread with `lineHeight: undefined`), never both, as the scene reads today. `TypographyScene` passes `tokens.text`.
- Arithmetic kept: `icon ? (icon.size ?? ICON_SIZE) : 0`, `size === "caption"`, `bounds.height - 56 - (icon ? iconSize + 48 : 0)`, `isCaption ? CAPTION_FONT_SIZE : (fontSize ?? 92)`, `isCaption ? CAPTION_MIN_FONT_SIZE : undefined`, `width: bounds.width`.
- Moved: `CAPTION_FONT_SIZE`, `CAPTION_MIN_FONT_SIZE`, `ICON_SIZE` with their docstrings (`TypographyScene.tsx` lines 14 to 19). Deleted: the inline fit (lines 144 to 156, replaced). The local type `TypographyLayout` (line 119, used at line 138) is renamed `TypographySceneLayout` (P8). The report stops calling `StageSceneGeometryValidation.checkTypography`.

- [ ] **Step 1: Confirm the guard is green**

```bash
node --import tsx --import ./scripts/yaml/registerYaml.ts --test --test-name-pattern="typography" src/__tests__/stage-preflight-follows-scene-layout.integration.test.tsx > "$EVIDENCE/task7-guard.log" 2>&1; echo "exit=$?"; grep -E "^# (pass|fail)" "$EVIDENCE/task7-guard.log"
```

Expected: `exit=0`, `# pass 4`, `# fail 0`.

- [ ] **Step 2: Create the shared module**

Create `src/scenes/TypographyScene/TypographyLayout.ts`:

```ts
import { TextLayout, type FittedTextLines } from "../layout/TextLayout";
import type { ResolvedVideoSemantic } from "../../videoTheme/videoTheme.types";
import type { Rect } from "../layout/SceneGeometry";

/** Largest font size a `caption` typography shot uses. */
const CAPTION_FONT_SIZE = 28;
/** Smallest font size a `caption` may shrink to while fitting. */
const CAPTION_MIN_FONT_SIZE = 18;
/** Default icon height above the lines, in pixels. */
const ICON_SIZE = 160;

/** The fitted lines, the icon height they leave room for, and the size. */
type TypographyLinesFit = {
  fitted: FittedTextLines;
  iconSize: number;
  isCaption: boolean;
};

function _fitLines({
  lines,
  size,
  fontSize,
  icon,
  bounds,
  text,
}: Readonly<{
  lines: string[];
  size: "display" | "caption" | undefined;
  fontSize: number | undefined;
  icon: Readonly<{ size?: number }> | undefined;
  bounds: Readonly<Pick<Rect, "width" | "height">>;
  text: ResolvedVideoSemantic["text"];
}>): TypographyLinesFit {
  const iconSize = icon ? (icon.size ?? ICON_SIZE) : 0;
  const isCaption = size === "caption";
  const role = isCaption
    ? text.stage.sceneBody
    : { ...text.stage.sceneHeading, lineHeight: undefined };
  const fitted = TextLayout.fitTextLines({
    lines,
    width: bounds.width,
    height: bounds.height - 56 - (icon ? iconSize + 48 : 0),
    requested: isCaption ? CAPTION_FONT_SIZE : (fontSize ?? 92),
    minimum: isCaption ? CAPTION_MIN_FONT_SIZE : undefined,
    role,
  });
  return { fitted, iconSize, isCaption };
}

/**
 * Fits a typography shot's lines below its icon. `TypographyScene` draws with
 * it and `evaluateTypographyOrMetricShot` runs it as the lines check, so the
 * statement drawn is the one its preflight accepted.
 */
export const TypographyLayout = {
  /** Fits the lines into the bounds left under the icon, if any. */
  fitLines: _fitLines,
};
```

- [ ] **Step 3: Draw with it**

In `TypographyScene.tsx`: delete the three constants and their docstrings (lines 14 to 19); change `import { TextLayout } from "../layout/TextLayout";` to `import type { TextLayout } from "../layout/TextLayout";`; add `import { TypographyLayout } from "./TypographyLayout";`; rename `type TypographyLayout = {` to `type TypographySceneLayout = {` and the return annotation `}>): TypographyLayout {` to `}>): TypographySceneLayout {`; and replace

```tsx
  const iconSize = input.icon ? (input.icon.size ?? ICON_SIZE) : 0;
  const isCaption = input.size === "caption";
  const role = isCaption
    ? tokens.text.stage.sceneBody
    : { ...tokens.text.stage.sceneHeading, lineHeight: undefined };
  const fitted = TextLayout.fitTextLines({
    lines: input.lines,
    width: bounds.width,
    height: bounds.height - 56 - (input.icon ? iconSize + 48 : 0),
    requested: isCaption ? CAPTION_FONT_SIZE : (input.fontSize ?? 92),
    minimum: isCaption ? CAPTION_MIN_FONT_SIZE : undefined,
    role,
  });
```

with

```tsx
  const { fitted, iconSize, isCaption } = TypographyLayout.fitLines({
    lines: input.lines,
    size: input.size,
    fontSize: input.fontSize,
    icon: input.icon,
    bounds,
    text: tokens.text,
  });
```

- [ ] **Step 4: Check with it**

In `stageSceneCheckHelpers.ts`, add `import { TypographyLayout } from "../../scenes/TypographyScene/TypographyLayout";` and replace the typography check

```ts
    check: () => {
      StageSceneGeometryValidation.checkTypography({ shot, bounds, theme });
    },
```

with

```ts
    check: () => {
      TypographyLayout.fitLines({
        lines: shot.props.lines,
        size: shot.props.size,
        fontSize: shot.props.fontSize,
        icon: shot.props.icon,
        bounds,
        text: theme.semantic.text,
      });
    },
```

- [ ] **Step 5: Guard, stage test set, markup compare, per-task checks**

Step 1's command (expected `# pass 4`), stage test set with label `task7`, `bash "$EVIDENCE/compareStageMarkup.sh" task7` (expected `markup diff exit=0`), per-task checks on the three files.

- [ ] **Step 6: Commit**

```bash
git add src/scenes/TypographyScene/TypographyLayout.ts src/scenes/TypographyScene/TypographyScene.tsx src/showcase/textFit/stageSceneCheckHelpers.ts
git commit -m "$(cat <<'MSG'
refactor(ava-video-producer): share the typography line fit with its preflight

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
MSG
)"
```

---

### Task 8: Media bounds, header and callout in `MediaLayout`

help-me-pick: implement L1 (hours=0.75 cause=known material=familiar stakes=none verified=no)

**Kind:** mechanical. **High-risk:** no.

**Files:**
- Create: `src/scenes/MediaScene/MediaLayout.ts`
- Modify: `src/scenes/MediaScene/useMediaSceneState.ts`, `src/scenes/MediaScene/MediaCallout/MediaCallout.tsx`, `src/scenes/MediaScene/MediaFigure/MediaFigure.tsx`
- Modify: `src/showcase/textFit/evaluateMediaShot.ts`

**Constraints.**
- Roles read: `text.stage.cardTitle` (title and kicker, each only when present) and `text.stage.caption` (callout pill). `useMediaSceneState` still reads `tokens.text.stage.cardTitle` and `tokens.text.stage.caption` unconditionally for `MediaHeader` and `MediaCalloutContent`, so passing `tokens.text` (state) and `context.tokens.text` (callout) adds no usage record. The report passes `theme.semantic.text`.
- Arithmetic kept: `top = hasHeading ? 92 : 24` with `hasHeading = Boolean(title || kicker)`, bounds `{ x: 24, y: top, width: width - 48, height: height - top - 24 }`; title `width * 0.57`, `54`, `36`, `28`; kicker `width * 0.38`, `54`, `24`, `18`; pill `measureTextWidth({ fontSize: 22, role: caption, defaultLineHeight: captionLineHeight }) + 32`, `Math.min(boundsWidth - 32, Math.max(160, Math.min(460, rawWidth)))`, `fitTextLines({ width: labelWidth - 32, height: 72, requested: 22, minimum: 18, role: caption, defaultLineHeight: captionLineHeight })`, `labelHeight = layout ? Math.ceil(layout.height + 20) : lines.length * fontSize * captionLineHeight + 20`, with `captionLineHeight = caption.lineHeight ?? 1`. The `fontSize: 22` literal keeps its `role` sibling, which the renderer literal audit requires.
- Deleted: `useMediaSceneState.ts` line 43 (`captionLineHeight`), its return key (line 55) and the inline bounds and fits (lines 73 to 99, replaced); `MediaCallout.tsx` `captionLineHeight` in `Props` (line 23), `CalloutPillOptions` and `_fitCalloutPill` (lines 25 to 66), the `captionLineHeight` destructure (line 74) and the pill call (lines 85 to 90, replaced); `MediaFigure.tsx` line 30 (P7). The report stops calling `checkMediaTitle`, `checkMediaKicker` and `checkMediaCalloutPill`, and drops its `plan.width - 48` copy of the bounds inset.

- [ ] **Step 1: Confirm the guard is green**

```bash
node --import tsx --import ./scripts/yaml/registerYaml.ts --test --test-name-pattern="media" src/__tests__/stage-preflight-follows-scene-layout.integration.test.tsx src/showcase/textFit/__tests__/stageAttribution.integration.test.ts > "$EVIDENCE/task8-guard.log" 2>&1; echo "exit=$?"; grep -E "^# (pass|fail)" "$EVIDENCE/task8-guard.log"
```

Expected: `exit=0`, `# pass 7` (six proof rows and the callout attribution test), `# fail 0`.

- [ ] **Step 2: Create the shared module**

Create `src/scenes/MediaScene/MediaLayout.ts`:

```ts
import { TextLayout, type FittedTextLines } from "../layout/TextLayout";
import type { ResolvedVideoSemantic } from "../../videoTheme/videoTheme.types";
import type { Rect } from "../layout/SceneGeometry";

type HeaderFitOptions = Readonly<{
  width: number;
  text: ResolvedVideoSemantic["text"];
}>;

/** A callout pill's width, height and fitted label. */
type CalloutPillFit = {
  labelWidth: number;
  labelHeight: number;
  label: FittedTextLines;
};

function _getBounds({
  width,
  height,
  hasHeading,
}: Readonly<{ width: number; height: number; hasHeading: boolean }>): Rect {
  const top = hasHeading ? 92 : 24;
  return { x: 24, y: top, width: width - 48, height: height - top - 24 };
}

function _fitTitle({
  title,
  width,
  text,
}: HeaderFitOptions & Readonly<{ title: string }>): FittedTextLines {
  return TextLayout.fitTextLines({
    lines: [title],
    width: width * 0.57,
    height: 54,
    requested: 36,
    minimum: 28,
    role: text.stage.cardTitle,
  });
}

function _fitKicker({
  kicker,
  width,
  text,
}: HeaderFitOptions & Readonly<{ kicker: string }>): FittedTextLines {
  return TextLayout.fitTextLines({
    lines: [kicker],
    width: width * 0.38,
    height: 54,
    requested: 24,
    minimum: 18,
    role: text.stage.cardTitle,
  });
}

function _fitCalloutPill({
  label,
  boundsWidth,
  text,
}: Readonly<{
  label: string;
  boundsWidth: number;
  text: ResolvedVideoSemantic["text"];
}>): CalloutPillFit {
  const caption = text.stage.caption;
  const captionLineHeight = caption.lineHeight ?? 1;
  const rawWidth =
    TextLayout.measureTextWidth({
      text: label,
      fontSize: 22,
      role: caption,
      defaultLineHeight: captionLineHeight,
    }) + 32;
  const labelWidth = Math.min(
    boundsWidth - 32,
    Math.max(160, Math.min(460, rawWidth)),
  );
  const fitted = TextLayout.fitTextLines({
    lines: [label],
    width: labelWidth - 32,
    height: 72,
    requested: 22,
    minimum: 18,
    role: caption,
    defaultLineHeight: captionLineHeight,
  });
  const labelHeight = fitted.layout
    ? Math.ceil(fitted.layout.height + 20)
    : fitted.lines.length * fitted.fontSize * captionLineHeight + 20;
  return { labelWidth, labelHeight, label: fitted };
}

/**
 * Media scene geometry: the media bounds, the header's title and kicker, and
 * a callout pill. `useMediaSceneState` and `MediaCallout` draw with them, and
 * `evaluateMediaShot` runs the same fits as the media checks.
 */
export const MediaLayout = {
  /** The media frame inside the canvas, lower when a header is drawn. */
  getBounds: _getBounds,
  /** Fits the header title into the upper header width. */
  fitTitle: _fitTitle,
  /** Fits the header kicker into the upper kicker width. */
  fitKicker: _fitKicker,
  /** Sizes a callout pill to its label and fits the label inside it. */
  fitCalloutPill: _fitCalloutPill,
};
```

- [ ] **Step 3: Draw with it**

In `useMediaSceneState.ts`: change `import { TextLayout } from "../layout/TextLayout";` to `import type { TextLayout } from "../layout/TextLayout";`; add `import { MediaLayout } from "./MediaLayout";`; delete `const captionLineHeight = caption.lineHeight ?? 1;` and the `captionLineHeight,` key of the returned object; change `_getMediaGeometryFromScene({ input, cardTitle })` to `_getMediaGeometryFromScene({ input, text: tokens.text })`; and replace `_getMediaGeometryFromScene`'s signature and its body up to `const mediaStyle` with:

```ts
function _getMediaGeometryFromScene({
  input,
  text,
}: Readonly<{
  input: Readonly<MediaInput>;
  text: ReturnType<typeof useVideoTokens>["text"];
}>): MediaGeometry {
  const bounds = MediaLayout.getBounds({
    width: input.width,
    height: input.height,
    hasHeading: Boolean(input.title || input.kicker),
  });
  const heading = input.title
    ? MediaLayout.fitTitle({ title: input.title, width: input.width, text })
    : undefined;
  const subtitle = input.kicker
    ? MediaLayout.fitKicker({ kicker: input.kicker, width: input.width, text })
    : undefined;
```

`mediaStyle` and the return stay as they are.

In `MediaCallout.tsx`: replace `import { TextLayout } from "../../layout/TextLayout";` with `import { MediaLayout } from "../MediaLayout";`; delete `captionLineHeight: number;` from `Props`; delete `type CalloutPillOptions` and `_fitCalloutPill` entirely; in `_getMediaCalloutLayoutFromCue` delete `captionLineHeight,` from the destructured parameters and replace

```tsx
  const { labelWidth, labelHeight, label } = _fitCalloutPill({
    labelText: callout.label,
    boundsWidth: bounds.width,
    caption: context.caption,
    captionLineHeight,
  });
```

with

```tsx
  const { labelWidth, labelHeight, label } = MediaLayout.fitCalloutPill({
    label: callout.label,
    boundsWidth: bounds.width,
    text: context.tokens.text,
  });
```

In `MediaFigure.tsx`, delete `captionLineHeight: number;` from `Props`.

- [ ] **Step 4: Check with it**

In `evaluateMediaShot.ts`, replace the `StageSceneGeometryValidation` import with `import { MediaLayout } from "../../scenes/MediaScene/MediaLayout";`. Replace the title check body with `MediaLayout.fitTitle({ title: titleText, width: plan.width, text: theme.semantic.text });` and the kicker check body with `MediaLayout.fitKicker({ kicker: kickerText, width: plan.width, text: theme.semantic.text });`. In `_evaluateMediaCallouts`, destructure `sceneHeight` as well, add after `const { caption } = theme.semantic.text.stage;`

```ts
  const mediaBounds = MediaLayout.getBounds({
    width: plan.width,
    height: sceneHeight,
    hasHeading: Boolean(shot.props.title || shot.props.kicker),
  });
```

and replace the callout check body with

```ts
        MediaLayout.fitCalloutPill({
          label: callout.label,
          boundsWidth: mediaBounds.width,
          text: theme.semantic.text,
        });
```

Every `spec` object stays as it is.

- [ ] **Step 5: Guard, stage test set, markup compare, per-task checks**

Step 1's command (expected `# pass 7`), stage test set with label `task8`, `bash "$EVIDENCE/compareStageMarkup.sh" task8` (expected `markup diff exit=0`; the synthetic media plan covers this scene), per-task checks on the five files.

- [ ] **Step 6: Commit**

```bash
git add src/scenes/MediaScene/MediaLayout.ts src/scenes/MediaScene/useMediaSceneState.ts src/scenes/MediaScene/MediaCallout/MediaCallout.tsx src/scenes/MediaScene/MediaFigure/MediaFigure.tsx src/showcase/textFit/evaluateMediaShot.ts
git commit -m "$(cat <<'MSG'
refactor(ava-video-producer): share the media header and callout fits with their preflight

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
MSG
)"
```

---

### Task 9: Metric stack in `MetricLayout`

help-me-pick: implement L1 (hours=0.4 cause=known material=familiar stakes=none verified=no)

**Kind:** mechanical. **High-risk:** no.

**Files:**
- Create: `src/scenes/MetricScene/MetricLayout.ts`
- Modify: `src/scenes/MetricScene/useMetricScene.ts`
- Modify: `src/showcase/textFit/stageSceneCheckHelpers.ts`

**Constraints.**
- Roles read: `text.stage.figure`, `text.stage.caption`, `text.stage.sceneBody` (twice), in that order, as `useMetricScene` reads them today. `useMetricScene` passes `tokens.text`.
- Arithmetic kept: `{ ...props, width: bounds.width, height: bounds.height, roles }` with `props` the scene's whole input (its extra keys ride along as before) or the shot's props. `from` and `precision` defaults stay inside `fitMetricStack`.
- Deleted: `useMetricScene.ts` lines 62 to 72 (replaced). The report stops calling `StageSceneGeometryValidation.checkMetric`, which removes the last use of that import in `stageSceneCheckHelpers.ts`.

- [ ] **Step 1: Confirm the guard is green**

```bash
node --import tsx --import ./scripts/yaml/registerYaml.ts --test --test-name-pattern="metric" src/__tests__/stage-preflight-follows-scene-layout.integration.test.tsx src/showcase/textFit/__tests__/stageAttribution.integration.test.ts > "$EVIDENCE/task9-guard.log" 2>&1; echo "exit=$?"; grep -E "^# (pass|fail)" "$EVIDENCE/task9-guard.log"
```

Expected: `exit=0`, `# pass 7` (six proof rows and the metric label attribution test), `# fail 0`.

- [ ] **Step 2: Create the shared module**

Create `src/scenes/MetricScene/MetricLayout.ts`:

```ts
import { TextLayout, type MetricContentFit } from "../layout/TextLayout";
import type { ResolvedVideoSemantic } from "../../videoTheme/videoTheme.types";
import type { Rect } from "../layout/SceneGeometry";
import type { MetricSceneProps } from "../scenes.types";

function _fitContent({
  props,
  bounds,
  text,
}: Readonly<{
  props: Readonly<
    Pick<
      MetricSceneProps,
      "label" | "value" | "from" | "unit" | "precision" | "detail"
    >
  >;
  bounds: Readonly<Pick<Rect, "width" | "height">>;
  text: ResolvedVideoSemantic["text"];
}>): MetricContentFit {
  return TextLayout.fitMetricContent({
    ...props,
    width: bounds.width,
    height: bounds.height,
    roles: {
      figure: text.stage.figure,
      label: text.stage.caption,
      unit: text.stage.sceneBody,
      detail: text.stage.sceneBody,
    },
  });
}

/**
 * Fits the metric card. `useMetricScene` draws with it and
 * `evaluateTypographyOrMetricShot` runs it as the metric check, so the stack
 * the scene draws is the one its preflight accepted.
 */
export const MetricLayout = {
  /** Fits the label, counter range, unit and detail into the bounds. */
  fitContent: _fitContent,
};
```

- [ ] **Step 3: Draw with it**

In `useMetricScene.ts`, add `import { MetricLayout } from "./MetricLayout";` and replace

```ts
  const layout = TextLayout.fitMetricContent({
    ...input,
    width: bounds.width,
    height: bounds.height,
    roles: {
      figure: tokens.text.stage.figure,
      label: tokens.text.stage.caption,
      unit: tokens.text.stage.sceneBody,
      detail: tokens.text.stage.sceneBody,
    },
  });
```

with

```ts
  const layout = MetricLayout.fitContent({
    props: input,
    bounds,
    text: tokens.text,
  });
```

`TextLayout` stays imported (it formats the displayed figure).

- [ ] **Step 4: Check with it**

In `stageSceneCheckHelpers.ts`, replace the `StageSceneGeometryValidation` import with `import { MetricLayout } from "../../scenes/MetricScene/MetricLayout";` and replace the stack check

```ts
    check: () => {
      StageSceneGeometryValidation.checkMetric({ shot, bounds, theme });
    },
```

with

```ts
    check: () => {
      MetricLayout.fitContent({
        props: shot.props,
        bounds,
        text: theme.semantic.text,
      });
    },
```

- [ ] **Step 5: Guard, stage test set, markup compare, per-task checks**

Step 1's command (expected `# pass 7`), stage test set with label `task9`, `bash "$EVIDENCE/compareStageMarkup.sh" task9` (expected `markup diff exit=0`), per-task checks on the three files.

- [ ] **Step 6: Commit**

```bash
git add src/scenes/MetricScene/MetricLayout.ts src/scenes/MetricScene/useMetricScene.ts src/showcase/textFit/stageSceneCheckHelpers.ts
git commit -m "$(cat <<'MSG'
refactor(ava-video-producer): share the metric stack fit with its preflight

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
MSG
)"
```

---

### Task 10: Metric label and detail diagnostics through the stack's own per-field fit

help-me-pick: implement L2 (hours=1 cause=known material=familiar stakes=none verified=no)

**Kind:** judgement (splits the stack's copy fit). **High-risk:** no.

**Files:**
- Modify: `src/scenes/layout/fitMetricStack.ts`
- Modify: `src/scenes/layout/TextLayout.ts`
- Modify: `src/scenes/MetricScene/MetricLayout.ts`
- Modify: `src/showcase/textFit/stageSceneCheckHelpers.ts`

**Constraints.**
- Roles read: `MetricLayout.fitCopyField` reads the same four roles as `fitContent` through `_createMetricRolesFromText`, so the role mapping is stated once (P10). It runs only in the report, so no usage record changes.
- Arithmetic kept: the stack's content width `width - METRIC_PADDING_X * 2 - 2` (was `width - paddingX * 2 - 2` with `const paddingX = 80`), its last step `METRIC_STEPS[METRIC_STEPS.length - 1]` (24), and each field's call exactly as `_fitMetricCopy` makes it. That is the arithmetic the report's copies restated: `bounds.width - 162`, `requested: 28` (`_chooseStep(42, 28, 24)`), `minimum: 28`, `106`, `1.22` for the label; `requested: 20` (`_chooseStep(28, 20, 24)`), `minimum: 20`, `110`, `1.3` for the detail.
- `_fitMetricCopy` keeps its `try`, now calling `_fitMetricLabel` then `_fitMetricDetail`, in that order.
- Deleted: the report's two `TextLayout.fitTextLines` copies in `_diagnoseMetricLabel` and `_diagnoseMetricDetail` (lines 79 to 87 and 112 to 120), and the `TextLayout` import in `stageSceneCheckHelpers.ts`. Messages, slots (`metric.label`, `metric.detail`, `metric.value`), fields and token paths are unchanged. Behaviour does not change, so the guard is the Part B metric rows and `metric labels attribute label overflow` (P2).

- [ ] **Step 1: Confirm the guard is green**

Task 9 Step 1's command, log `task10-guard.log`. Expected: `# pass 7`, `# fail 0`.

- [ ] **Step 2: Split the stack's copy fit and add the per-field fit**

In `fitMetricStack.ts`, add after `METRIC_STEPS`:

```ts
/** The metric card's inner horizontal padding, in pixels. */
const METRIC_PADDING_X = 80;
```

Add after `MetricContentFit`'s exported types:

```ts
/** Inputs for fitting the metric label or detail on its own. */
export type FitMetricCopyFieldOptions = {
  field: "label" | "detail";
  label: string;
  detail?: string;
  width: number;
  roles?: Readonly<MetricTextRoles>;
};
```

Replace `_fitMetricCopy` with:

```ts
type MetricCopyOptions = Pick<
  MetricStepOptions,
  "step" | "contentWidth" | "label" | "detail" | "roles" | "fitLines"
>;

function _fitMetricLabel(options: Readonly<MetricCopyOptions>): FittedTextLines {
  const { step, contentWidth, label, roles, fitLines } = options;
  return fitLines({
    lines: [label],
    width: contentWidth,
    height: 106,
    requested: _chooseStep(42, 28, step),
    minimum: 28,
    role: roles?.label,
    defaultLineHeight: 1.22,
  });
}

function _fitMetricDetail(
  options: Readonly<MetricCopyOptions>,
): FittedTextLines | undefined {
  const { step, contentWidth, detail, roles, fitLines } = options;
  return detail
    ? fitLines({
        lines: [detail],
        width: contentWidth,
        height: 110,
        requested: _chooseStep(28, 20, step),
        minimum: 20,
        role: roles?.detail,
        defaultLineHeight: 1.3,
      })
    : undefined;
}

function _fitMetricCopy(
  options: Readonly<MetricCopyOptions>,
): { label: FittedTextLines; detail: FittedTextLines | undefined } | undefined {
  try {
    const fittedLabel = _fitMetricLabel(options);
    const fittedDetail = _fitMetricDetail(options);
    return { label: fittedLabel, detail: fittedDetail };
  } catch {
    return undefined;
  }
}
```

In `fitMetricStack`, delete `const paddingX = 80;`, change `const contentWidth = width - paddingX * 2 - 2;` to `const contentWidth = width - METRIC_PADDING_X * 2 - 2;`, and change `paddingX,` in the `_getMetricStackFromStep` call to `paddingX: METRIC_PADDING_X,`. Append:

```ts
/**
 * Fits the metric label or detail alone at the stack's most lenient step and
 * content width, through the same fit the stack uses, and throws when it
 * cannot fit. Use it to name the field to shorten when the whole stack does
 * not fit, for example in a text fit diagnostic. Undefined for an absent
 * detail.
 */
export function fitMetricCopyField(
  options: Readonly<FitMetricCopyFieldOptions & { fitLines: FitLinesCallback }>,
): FittedTextLines | undefined {
  const copyOptions = {
    ...options,
    step: METRIC_STEPS[METRIC_STEPS.length - 1],
    contentWidth: options.width - METRIC_PADDING_X * 2 - 2,
  };
  return options.field === "label"
    ? _fitMetricLabel(copyOptions)
    : _fitMetricDetail(copyOptions);
}
```

- [ ] **Step 3: Expose it through `TextLayout`**

In `TextLayout.ts`, extend the `./fitMetricStack` import with `fitMetricCopyField` and `type FitMetricCopyFieldOptions`, add after `_fitMetricContent`:

```ts
function _fitMetricCopyField(
  options: Readonly<FitMetricCopyFieldOptions>,
): FittedTextLines | undefined {
  return fitMetricCopyField({ ...options, fitLines: _fitTextLines });
}
```

and add to the module object after `fitMetricContent`:

```ts
  /** Fits the metric label or detail alone at the stack's last step. */
  fitMetricCopyField: _fitMetricCopyField,
```

- [ ] **Step 4: Add `fitCopyField` to `MetricLayout`**

In `MetricLayout.ts`, extend the `TextLayout` import with `type FittedTextLines` and `type MetricTextRoles`, add above `_fitContent`:

```ts
function _createMetricRolesFromText(
  text: ResolvedVideoSemantic["text"],
): MetricTextRoles {
  return {
    figure: text.stage.figure,
    label: text.stage.caption,
    unit: text.stage.sceneBody,
    detail: text.stage.sceneBody,
  };
}
```

replace the inline `roles: { ... }` in `_fitContent` with `roles: _createMetricRolesFromText(text),`, add after `_fitContent`:

```ts
function _fitCopyField({
  field,
  props,
  bounds,
  text,
}: Readonly<{
  field: "label" | "detail";
  props: Readonly<Pick<MetricSceneProps, "label" | "detail">>;
  bounds: Readonly<Pick<Rect, "width">>;
  text: ResolvedVideoSemantic["text"];
}>): FittedTextLines | undefined {
  return TextLayout.fitMetricCopyField({
    field,
    label: props.label,
    detail: props.detail,
    width: bounds.width,
    roles: _createMetricRolesFromText(text),
  });
}
```

and replace the module object with:

```ts
/**
 * Fits the metric card. `useMetricScene` draws with `fitContent`, and
 * `evaluateTypographyOrMetricShot` runs `fitContent` as the metric check and
 * `fitCopyField` to name the label or detail to shorten, so the stack the
 * scene draws is the one its preflight accepted.
 */
export const MetricLayout = {
  /** Fits the label, counter range, unit and detail into the bounds. */
  fitContent: _fitContent,
  /** Fits the label or detail alone at the stack's most lenient step. */
  fitCopyField: _fitCopyField,
};
```

- [ ] **Step 5: Diagnose with it**

In `stageSceneCheckHelpers.ts`, delete the `TextLayout` import. In `_diagnoseMetricLabel`, replace the `check` body with:

```ts
      MetricLayout.fitCopyField({
        field: "label",
        props: shot.props,
        bounds,
        text: theme.semantic.text,
      });
```

In `_diagnoseMetricDetail`, replace the `check` body with:

```ts
      MetricLayout.fitCopyField({
        field: "detail",
        props: shot.props,
        bounds,
        text: theme.semantic.text,
      });
```

The `if (shot.scene !== "metric" || !shot.props.detail)` guard, `detailText` and every `spec` stay.

- [ ] **Step 6: Guard, stage test set, markup compare, per-task checks**

Task 9 Step 1's command (expected `# pass 7`), stage test set with label `task10`, `bash "$EVIDENCE/compareStageMarkup.sh" task10` (expected `markup diff exit=0`: the stack's own fits are unchanged), per-task checks on the four files. `fitMetricStack.ts` must stay at 400 lines or fewer.

- [ ] **Step 7: Commit**

```bash
git add src/scenes/layout/fitMetricStack.ts src/scenes/layout/TextLayout.ts src/scenes/MetricScene/MetricLayout.ts src/showcase/textFit/stageSceneCheckHelpers.ts
git commit -m "$(cat <<'MSG'
refactor(ava-video-producer): diagnose metric copy with the stack's own per-field fit

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
MSG
)"
```

---

### Task 11: Brand lockup geometry in `BrandLockupLayout`

help-me-pick: implement L1 (hours=0.4 cause=known material=familiar stakes=none verified=no)

**Kind:** mechanical. **High-risk:** no.

**Files:**
- Create: `src/scenes/BrandLockupScene/BrandLockupLayout.ts`
- Modify: `src/scenes/BrandLockupScene/BrandLockupScene.tsx`
- Modify: `src/showcase/textFit/evaluateBarOrWindowShot.ts`

**Constraints.**
- Role read: `text.stage.wordmark`, first and unconditionally, as `BrandLockupScene` read `tokens.text.stage.wordmark` at the call site whether or not a wordmark exists. The scene passes `tokens.text`.
- Arithmetic kept (moved verbatim from `_getLockupGeometry`): `logo.height ?? Math.round(height * 0.167)`, `markHeight * (logo.aspectRatio ?? 1)`, `markHeight * 0.72`, `markHeight * 0.22`, `measureTextWidth({ fontSize: wordmarkFontSize, role, defaultLineHeight: 1, classicScale: 1.05 })`, `markWidth + (wordmark ? gap + wordmarkWidth : 0)`, `(width - groupWidth) / 2`, `height * (cta ? 0.235 : 0.445) - markHeight / 2`, and both boxes.
- The report's wordmark check stays glyph-only (M5-D5): it calls `getGeometry` and discards the result, never comparing it with the canvas.
- Deleted: `BrandLockupScene.tsx` lines 66 to 114 (`LockupBox`, `LockupGeometry`, `LockupGeometryOptions`, `_getLockupGeometry`, moved) and the `TextLayout` import. The report stops calling `StageSceneGeometryValidation.checkBrandWordmark`, which removes the last use of that import in `evaluateBarOrWindowShot.ts`.

- [ ] **Step 1: Confirm the guard is green**

```bash
node --import tsx --import ./scripts/yaml/registerYaml.ts --test --test-name-pattern="wordmark" src/__tests__/stage-preflight-follows-scene-layout.integration.test.tsx > "$EVIDENCE/task11-guard.log" 2>&1; echo "exit=$?"; grep -E "^# (pass|fail)" "$EVIDENCE/task11-guard.log"
```

Expected: `exit=0`, `# pass 2`, `# fail 0`.

- [ ] **Step 2: Create the shared module**

Create `src/scenes/BrandLockupScene/BrandLockupLayout.ts`:

```ts
import { TextLayout } from "../layout/TextLayout";
import type { ResolvedVideoSemantic } from "../../videoTheme/videoTheme.types";

type LockupBox = { x: number; y: number; width: number; height: number };

/** Pixel boxes of the mark and wordmark, and the wordmark's font size. */
type LockupGeometry = {
  mark: LockupBox;
  wordmarkFontSize: number;
  wordmark: LockupBox | undefined;
};

type LockupGeometryOptions = {
  logo: Readonly<{ height?: number; aspectRatio?: number }>;
  wordmark: string | undefined;
  cta: object | undefined;
  width: number;
  height: number;
  text: ResolvedVideoSemantic["text"];
};

function _getGeometry({
  logo,
  wordmark,
  cta,
  width,
  height,
  text,
}: Readonly<LockupGeometryOptions>): LockupGeometry {
  const wordmarkRole = text.stage.wordmark;
  const markHeight = logo.height ?? Math.round(height * 0.167);
  const markWidth = markHeight * (logo.aspectRatio ?? 1);
  const wordmarkFontSize = markHeight * 0.72;
  const gap = markHeight * 0.22;
  const wordmarkWidth = wordmark
    ? TextLayout.measureTextWidth({
        text: wordmark,
        fontSize: wordmarkFontSize,
        role: wordmarkRole,
        defaultLineHeight: 1,
        classicScale: 1.05,
      })
    : 0;
  const groupWidth = markWidth + (wordmark ? gap + wordmarkWidth : 0);
  const left = (width - groupWidth) / 2;
  const top = height * (cta ? 0.235 : 0.445) - markHeight / 2;
  const mark = { x: left, y: top, width: markWidth, height: markHeight };
  const wordmarkBox = wordmark
    ? {
        x: left + markWidth + gap,
        y: top,
        width: wordmarkWidth,
        height: markHeight,
      }
    : undefined;
  return { mark, wordmarkFontSize, wordmark: wordmarkBox };
}

/**
 * Brand lockup geometry. `BrandLockupScene` draws with it, and
 * `evaluateBarOrWindowShot` runs it as the wordmark check, so the wordmark
 * is measured once, the way it is drawn.
 */
export const BrandLockupLayout = {
  /** Pixel boxes of the mark and wordmark, centred together as one lockup. */
  getGeometry: _getGeometry,
};
```

- [ ] **Step 3: Draw with it**

In `BrandLockupScene.tsx`, replace `import { TextLayout } from "../layout/TextLayout";` with `import { BrandLockupLayout } from "./BrandLockupLayout";`, replace

```tsx
  const geometry = _getLockupGeometry({
    props,
    width,
    height,
    wordmarkRole: tokens.text.stage.wordmark,
  });
```

with

```tsx
  const geometry = BrandLockupLayout.getGeometry({
    logo: props.logo,
    wordmark,
    cta,
    width,
    height,
    text: tokens.text,
  });
```

and delete everything after the `BrandLockupScene` function (the three types and `_getLockupGeometry`).

- [ ] **Step 4: Check with it**

In `evaluateBarOrWindowShot.ts`, delete the `StageSceneGeometryValidation` import, add `import { BrandLockupLayout } from "../../scenes/BrandLockupScene/BrandLockupLayout";`, add `plan` to `evaluateBarOrWindowShot`'s destructured options, and replace the wordmark check

```ts
      check: () => {
        StageSceneGeometryValidation.checkBrandWordmark({
          wordmark: wordmarkText,
          logoHeight: shot.props.logo.height,
          height: sceneHeight,
          theme,
        });
      },
```

with

```ts
      check: () => {
        BrandLockupLayout.getGeometry({
          logo: shot.props.logo,
          wordmark: wordmarkText,
          cta: shot.props.cta,
          width: plan.width,
          height: sceneHeight,
          text: theme.semantic.text,
        });
      },
```

- [ ] **Step 5: Guard, stage test set, markup compare, per-task checks**

Step 1's command (expected `# pass 2`), stage test set with label `task11`, `bash "$EVIDENCE/compareStageMarkup.sh" task11` (expected `markup diff exit=0`), per-task checks on the three files.

- [ ] **Step 6: Commit**

```bash
git add src/scenes/BrandLockupScene/BrandLockupLayout.ts src/scenes/BrandLockupScene/BrandLockupScene.tsx src/showcase/textFit/evaluateBarOrWindowShot.ts
git commit -m "$(cat <<'MSG'
refactor(ava-video-producer): share the brand lockup geometry with its wordmark check

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
MSG
)"
```

---

### Task 12: Graph edge label width in `GraphLayout`

help-me-pick: implement L1 (hours=0.4 cause=known material=familiar stakes=none verified=no)

**Kind:** mechanical. **High-risk:** no.

**Files:**
- Modify: `src/scenes/layout/GraphLayout.ts`
- Modify: `src/scenes/GraphScene/GraphEdgeView/GraphEdgeView.tsx`
- Modify: `src/showcase/textFit/evaluateGraphFamilyShot.ts`

**Constraints.**
- Role read: `text.stage.sceneBody`, only for a labelled edge (P15). `GraphEdgeView` passes `tokens.text`.
- Arithmetic kept: `label ? measureTextWidth({ text: label, fontSize: Number.parseFloat(fontSizes.xl), role }) + 24 : 0`.
- The report's edge check stays glyph-only (M5-D5): it calls `getEdgeLabelWidth` and discards the width. The node check calls `GraphLayout.graphNodeRect` directly with the roles the validator passed (`label` and `detail` both `text.stage.cardTitle`); graph nodes need no other change (M5-D9).
- Deleted: `GraphEdgeView.tsx` lines 50 to 56 (replaced) and the `TextLayout` import. The report stops calling `StageSceneGeometryValidation.checkGraphNode` and `checkGraphEdge`, and its import.

- [ ] **Step 1: Confirm the guard is green**

```bash
node --import tsx --import ./scripts/yaml/registerYaml.ts --test --test-name-pattern="graph edge" src/__tests__/stage-preflight-follows-scene-layout.integration.test.tsx src/showcase/textFit/__tests__/stageAttribution.integration.test.ts > "$EVIDENCE/task12-guard.log" 2>&1; echo "exit=$?"; grep -E "^# (pass|fail)" "$EVIDENCE/task12-guard.log"
```

Expected: `exit=0`, `# pass 3` (two proof rows and the edge attribution test), `# fail 0`.

- [ ] **Step 2: Add the shared measurement**

In `GraphLayout.ts`, change `import type { ResolvedTypeStyle } from "../../videoTheme/videoTheme.types";` to `import type { ResolvedTypeStyle, ResolvedVideoSemantic } from "../../videoTheme/videoTheme.types";`, add before the module object:

```ts
function _getEdgeLabelWidth({
  label,
  fontSizes,
  text,
}: Readonly<{
  label: string | undefined;
  fontSizes: Readonly<{ xl: string }>;
  text: ResolvedVideoSemantic["text"];
}>): number {
  return label
    ? TextLayout.measureTextWidth({
        text: label,
        fontSize: Number.parseFloat(fontSizes.xl),
        role: text.stage.sceneBody,
      }) + 24
    : 0;
}
```

and add to `GraphLayout` after `edgeHighlight`:

```ts
  /**
   * The width of an edge's label pill, or 0 for an unlabelled edge.
   * `GraphEdgeView` draws the pill at this width and the stage text fit
   * report runs it as the edge label check.
   */
  getEdgeLabelWidth: _getEdgeLabelWidth,
```

- [ ] **Step 3: Draw with it**

In `GraphEdgeView.tsx`, delete `import { TextLayout } from "../../layout/TextLayout";` and replace

```tsx
  const labelWidth = edge.label
    ? TextLayout.measureTextWidth({
        text: edge.label,
        fontSize: Number.parseFloat(fontSizes.xl),
        role: tokens.text.stage.sceneBody,
      }) + 24
    : 0;
```

with

```tsx
  const labelWidth = GraphLayout.getEdgeLabelWidth({
    label: edge.label,
    fontSizes,
    text: tokens.text,
  });
```

- [ ] **Step 4: Check with it**

In `evaluateGraphFamilyShot.ts`, delete the `StageSceneGeometryValidation` import. Replace the node check body with:

```ts
        GraphLayout.graphNodeRect({
          node,
          bounds,
          roles: { label: cardTitle, detail: cardTitle },
        });
```

and the edge check body with:

```ts
        GraphLayout.getEdgeLabelWidth({
          label: labelText,
          fontSizes: theme.mantine.fontSizes,
          text: theme.semantic.text,
        });
```

- [ ] **Step 5: Guard, stage test set, markup compare, per-task checks**

Step 1's command (expected `# pass 3`), stage test set with label `task12`, `bash "$EVIDENCE/compareStageMarkup.sh" task12` (expected `markup diff exit=0`), per-task checks on the three files.

- [ ] **Step 6: Commit**

```bash
git add src/scenes/layout/GraphLayout.ts src/scenes/GraphScene/GraphEdgeView/GraphEdgeView.tsx src/showcase/textFit/evaluateGraphFamilyShot.ts
git commit -m "$(cat <<'MSG'
refactor(ava-video-producer): share the graph edge label measurement with its check

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
MSG
)"
```

---

### Task 13: The storyboard refinement leaves stage text fit to the report

help-me-pick: implement L2 (hours=1 cause=known material=familiar stakes=none verified=no)

**Kind:** judgement (deletion, moved tests). **High-risk:** no.

**Files:**
- Delete: `src/storyboard/schema/storyboardSchema/validateStoryboard/validateStageShotGeometry.ts`, `StageSceneGeometryValidation.ts`, `StageMediaGeometryValidation.ts`
- Modify: `src/storyboard/schema/storyboardSchema/validateStoryboard/validateStoryboardShot.ts`
- Modify: `src/storyboard/schema/storyboardSchema/storyboardSchema.ts`
- Modify: `src/showcase/textFit/evaluateStageShotTextFit.ts`
- Modify: `src/showcase/textFit/__tests__/stageAttribution.integration.test.ts`
- Modify: `src/scenes/layout/__tests__/themedStageValidation.integration.test.ts`

**Constraints.**
- Kept in the refinement (M5-D1): the caption band and safe scene height (`getSafeSceneHeight`, `validateStoryboardDimensions`), the 1600 by 840 stage of `avandar` and `continuity` shots, transition timing in the theme's motion (`StoryboardValidation.checkShotTransition`), and the plan and shot theme resolution in `validateStoryboard.ts`. `validateStoryboardShot` keeps `sceneHeight` and `theme` in its options (its continuity and avandar validators read them).
- `SCENE_SHELL_SCENES` and `getShotHeadingProps` move into `evaluateStageShotTextFit.ts` unchanged except for the shot type name (M5-D9).
- No replacement for a theme-bound parse without the report (M5-D2): the two production callers run the report first.

- [ ] **Step 1: Move the three stage tests to the report (green)**

In `stageAttribution.integration.test.ts`, add `import { propEq } from "@avandar/utils";`, add `storyboardStructureSchema` with a dynamic import after the helper import:

```ts
const { storyboardStructureSchema } =
  await import("../../../storyboard/schema/schema");
```

add:

```ts
function _parsePlanWithShot(shot: Readonly<Record<string, unknown>>): Storyboard {
  return storyboardStructureSchema.parse({
    ...makeMixedStoryboardPlan(),
    id: "stage-attribution-moved",
    captions: false,
    narration: [],
    shots: [shot],
  });
}

const STOCK_SHOT = {
  id: "stock-1",
  scene: "stock",
  durationInFrames: 90,
  transitionInFrames: 0,
};
```

and append:

```ts
test("the report refuses a tilted-window headline wider than HEADLINE_BOX at headlines.0.lines", () => {
  const report = getStoryboardTextFitReport({
    plan: _parsePlanWithShot({
      id: "win-1",
      scene: "tilted-window",
      durationInFrames: 90,
      transitionInFrames: 0,
      props: {
        windows: [{ kind: "image", src: "media/example.png" }],
        headlines: [
          { atFrame: 0, lines: ["SupercalifragilisticexpialidociousToken"] },
        ],
      },
    }),
    theme: makeStageThemeSnapshot({ fontId: "inter" }),
  });
  const issue = report.issues.find(
    propEq("field", "shots.0.props.headlines.0.lines"),
  );
  assert.equal(issue?.slotId, "tilted-window.headline.0");
});

test("the report accepts a fitting stock shot heading", () => {
  const report = getStoryboardTextFitReport({
    plan: _parsePlanWithShot({
      ...STOCK_SHOT,
      props: { preset: "word-reveal", title: "Overview" },
    }),
    theme: makeStageThemeSnapshot({ fontId: "inter" }),
  });
  assert.equal(report.issues.some(propEq("field", "shots.0.props.title")), false);
});

test("the report refuses an overflowing stock shot heading at props.title", () => {
  const report = getStoryboardTextFitReport({
    plan: _parsePlanWithShot({
      ...STOCK_SHOT,
      props: { preset: "word-reveal", title: "W".repeat(70) },
    }),
    theme: makeStageThemeSnapshot({ fontId: "inter" }),
  });
  const issue = report.issues.find(propEq("field", "shots.0.props.title"));
  assert.equal(issue?.slotId, "heading");
});

test("the report refuses multiline hero copy under a tight heroFigure lineHeight at panels.0.value", () => {
  const report = getStoryboardTextFitReport({
    plan: _parsePlanWithShot({
      id: "bar-1",
      scene: "bar-comparison",
      durationInFrames: 90,
      transitionInFrames: 0,
      props: {
        panels: [
          { value: 12345, unit: " ms avg", rows: [{ label: "Alpha", value: 42 }] },
        ],
      },
    }),
    theme: makeStageThemeSnapshot({ fontId: "inter", heroLineHeight: 1 }),
  });
  const issue = report.issues.find(
    propEq("field", "shots.0.props.panels.0.value"),
  );
  assert.equal(issue?.slotId, "bar-comparison.panel.0");
});
```

Run `stageAttribution` alone (focused command, log `task13-moved.log`). Expected: `# tests 10`, `# fail 0`: the report already names these fields.

- [ ] **Step 2: Write the failing refinement test and remove the moved tests**

In `themedStageValidation.integration.test.ts`: delete the three tests `preflight rejects tilted-window headlines wider than HEADLINE_BOX`, `preflight accepts fitting stock shot headings and rejects overflowing ones` and `BarComparison preflight rejects tight heroFigure lineHeight on multiline hero copy`; change the schema import to `const { makeStoryboardSchemaFromOptions, safeParseStoryboard, storyboardSchema } = await import("../../../storyboard/schema/schema");`; and add after the Classic `storyboardSchema` test:

```ts
test("a themed storyboard parse accepts a plan whose only fault is an overlong stage heading", () => {
  const plan = makeStoryboardPlanFixture({
    shots: [
      {
        id: "shot-1",
        scene: "typography",
        durationInFrames: 90,
        transitionInFrames: 0,
        props: { title: "W".repeat(70), lines: ["Hello world"] },
      },
    ],
    narration: [],
  });
  assert.equal(
    safeParseStoryboard({ input: plan, theme: INTER_THEME }).success,
    true,
  );
  assert.equal(
    makeStoryboardSchemaFromOptions({
      themeSource: makeStageThemeSource({ fontId: "inter" }),
    }).safeParse(plan).success,
    true,
  );
});
```

Replace the file's header comment with:

```ts
/**
 * Verifies that a themed storyboard parse leaves stage text fit to the text
 * fit report, heroFigure line-height parity, curated normal figure rendering,
 * the race counter's curated sizing, and stage subcomponent CSS presentation.
 */
```

- [ ] **Step 3: Run it and see it fail**

```bash
node --import tsx --import ./scripts/yaml/registerYaml.ts --test src/scenes/layout/__tests__/themedStageValidation.integration.test.ts > "$EVIDENCE/task13-red.log" 2>&1; echo "exit=$?"; grep -E "^# (tests|pass|fail)|^not ok" "$EVIDENCE/task13-red.log"
```

Expected: non-zero exit, `# tests 8`, exactly one failure: `a themed storyboard parse accepts ...`, because the refinement's stage walk reports `shot-1: Text cannot fit legibly; ...`.

- [ ] **Step 4: Delete the stage walk**

```bash
git rm src/storyboard/schema/storyboardSchema/validateStoryboard/validateStageShotGeometry.ts src/storyboard/schema/storyboardSchema/validateStoryboard/StageSceneGeometryValidation.ts src/storyboard/schema/storyboardSchema/validateStoryboard/StageMediaGeometryValidation.ts
```

In `validateStoryboardShot.ts`, delete `import { validateStageShotGeometry } from "./validateStageShotGeometry";` and the call at the end of `validateStoryboardShot`:

```ts
  validateStageShotGeometry({
    plan,
    shot,
    sceneHeight,
    theme,
    issue,
  });
```

- [ ] **Step 5: Move the dispatch list into the report**

In `evaluateStageShotTextFit.ts`, delete the `StageSceneGeometryValidation` import and add after `EvaluateStageShotOptions`:

```ts
/** Scene kinds that render the shared shell heading band. */
const SCENE_SHELL_SCENES = new Set([
  "graph",
  "flowchart",
  "metric",
  "typography",
  "bar-comparison",
  "brand-lockup",
  "stock",
]);

/** Extracts optional string heading fields from any storyboard shot. */
function _getShotHeadingProps(
  shot: Readonly<EvaluateStageShotOptions["shot"]>,
): {
  title?: string;
  kicker?: string;
} {
  const { props } = shot;
  return {
    title:
      "title" in props && typeof props.title === "string"
        ? props.title
        : undefined,
    kicker:
      "kicker" in props && typeof props.kicker === "string"
        ? props.kicker
        : undefined,
  };
}
```

Replace `StageSceneGeometryValidation.SCENE_SHELL_SCENES.has(shot.scene)` with `SCENE_SHELL_SCENES.has(shot.scene)` and `StageSceneGeometryValidation.getShotHeadingProps(shot)` with `_getShotHeadingProps(shot)`. Replace the docstring of `evaluateStageShotTextFit` with:

```ts
/**
 * Evaluates stage heading and body text fit for one storyboard shot in its
 * effective scoped theme, reporting structured slot and token diagnostics.
 * It is the only stage text check: each check calls the layout function its
 * scene draws with, such as `SceneHeaderLayout.fitTitle` for the heading.
 */
```

- [ ] **Step 6: Say what the theme-bound schema checks**

In `storyboardSchema.ts`, replace the docstrings of `makeStoryboardSchemaFromOptions` and `parseStoryboard` with:

```ts
/**
 * Builds a storyboard validator bound to an effective resolved theme, or
 * Classic validation when options are omitted. The bound theme drives the
 * caption band, the 1600 by 840 continuity stage and transition timing.
 * Stage and caption text fit are checked by `getStoryboardTextFitReport`,
 * which every caller that binds a theme runs first.
 */
```

```ts
/**
 * Parses and validates a storyboard in its effective theme. Stage text fit is
 * not checked here: `getStoryboardTextFitReport` reports it per field.
 */
```

- [ ] **Step 7: Run the tests green**

```bash
node --import tsx --import ./scripts/yaml/registerYaml.ts --test src/scenes/layout/__tests__/themedStageValidation.integration.test.ts src/scenes/layout/__tests__/themedCaptionGeometry.integration.test.ts src/showcase/textFit/__tests__/stageAttribution.integration.test.ts scripts/video/__tests__/themedTextPreflight.integration.test.ts > "$EVIDENCE/task13-green.log" 2>&1; echo "exit=$?"; grep -E "^# (tests|pass|fail)" "$EVIDENCE/task13-green.log"
```

Expected: `exit=0`, `# fail 0`. `themedCaptionGeometry` (caption band and continuity stage under a theme) and `CLI validate still rejects non-text semantic storyboard violations under a fitting theme` prove the kept rules still reject.

- [ ] **Step 8: Nothing references the deleted modules**

```bash
rg -n "StageSceneGeometryValidation|StageMediaGeometryValidation|validateStageShotGeometry" src scripts tests docs showcase; echo "rg exit=$?"
```

Expected: `rg exit=1` (no matches).

- [ ] **Step 9: Stage test set, markup compare, per-task checks**

Stage test set with label `task13` (expected `# fail 0`; the token reader audit must still find every token, since the deleted validators spelled stage role paths that scenes also spell), `bash "$EVIDENCE/compareStageMarkup.sh" task13` (expected `markup diff exit=0`), per-task checks on the five modified files.

- [ ] **Step 10: Commit**

```bash
git add -A src/storyboard/schema/storyboardSchema src/showcase/textFit/evaluateStageShotTextFit.ts src/showcase/textFit/__tests__/stageAttribution.integration.test.ts src/scenes/layout/__tests__/themedStageValidation.integration.test.ts
git commit -m "$(cat <<'MSG'
refactor(ava-video-producer): leave stage text fit to the themed text fit report

The storyboard refinement no longer walks stage text under a theme; it
keeps the caption band, the continuity stage and transition timing.
validateStageShotGeometry, StageSceneGeometryValidation and
StageMediaGeometryValidation are deleted, and their three parse tests
assert the report's fields instead.

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
MSG
)"
```

---

### Task 14: Inventories

help-me-pick: implement L1 (hours=0.3 cause=known material=familiar stakes=none verified=no)

**Kind:** mechanical. **High-risk:** no.

**Files:**
- Modify: `docs/scene-api.md`, `docs/video-pipeline.md`, `docs/shared-scene-library.md`

- [ ] **Step 1: `docs/scene-api.md`, the fitting paragraph under "Shared scene props"**

Replace the paragraph that starts `Keep heading copy short.` (about lines 52 to 57) with:

```markdown
Keep heading copy short. Under Classic, font fitting is a conservative character-width
estimate. Under a curated theme, scene text is measured with the curated face's committed
font metrics (`getTextLayoutFromText`), not by a browser. Either way, text that cannot fit
at a readable size throws with an instruction to shorten it or split it across scenes,
and `video validate` reports it with the field it came from before anything renders.
Each of those checks calls the layout function the scene draws with, so a check and its
scene cannot disagree. Some stage text has no width check. The title card's `name` and
`kicker`, a brand lockup's `wordmark`, and graph and flowchart edge labels are checked only
for characters the curated face cannot draw. The shared scene `kicker`, bar comparison
`panels.N.caption`, row labels and values and `footnote`, tilted window `pair.N.label`,
`pair.N.stat`, `badge` and `footnote`, brand lockup `cta` lines and continuity editorial
text are not checked. Rendering and contact-sheet inspection remain required,
particularly for long labels, non-Latin scripts, and dense graphs.
```

- [ ] **Step 2: `docs/scene-api.md`, the `TiltedWindowScene` `pair` row**

At the end of the `pair` row's last cell (after `` `badge` labels the right column``), append:

```markdown
. Under a curated theme the counter is fitted to its window over its whole range, from its target size down to its smallest; a range that cannot fit even at the smallest size is refused at `pair.N.counter`. Classic does not fit the counter
```

Keep the row on one line. Column padding need not be realigned.

- [ ] **Step 3: `docs/video-pipeline.md`, the `validate` row**

Replace the `validate` row's behaviour cell with:

```markdown
Checks with the themed text fit report that every shot's and caption's text fits on every frame under `--theme <id>` (default `classic`), parses the strict schema in that theme (the caption band, the 1600 × 840 continuity stage and transition timing; text fit comes only from the report), resolves every asset under `public/`, probes visual/audio streams and checks media timing
```

- [ ] **Step 4: `docs/shared-scene-library.md`**

After the paragraph that starts `Shared pieces behind these scenes:` (it ends with the Helpers link), add:

```markdown
Each stage scene's text fit lives in a layout module beside the scene:
[SceneHeaderLayout](../src/scenes/SceneShell/SceneHeader/SceneHeaderLayout.ts) for the
shared heading, [BarComparisonLayout](../src/scenes/BarComparisonScene/BarComparisonLayout.ts),
[TypographyLayout](../src/scenes/TypographyScene/TypographyLayout.ts),
[MediaLayout](../src/scenes/MediaScene/MediaLayout.ts),
[TiltedWindowLayout](../src/scenes/TiltedWindowScene/TiltedWindowLayout.ts),
[BrandLockupLayout](../src/scenes/BrandLockupScene/BrandLockupLayout.ts),
[MetricLayout](../src/scenes/MetricScene/MetricLayout.ts), and
[GraphLayout](../src/scenes/layout/GraphLayout.ts) for graphs and flowcharts. The scene
draws with it and the stage text fit preflight calls the same function, so change a fit
there, never in the preflight.
```

- [ ] **Step 5: Check the links resolve and commit**

```bash
for file in src/scenes/SceneShell/SceneHeader/SceneHeaderLayout.ts src/scenes/BarComparisonScene/BarComparisonLayout.ts src/scenes/TypographyScene/TypographyLayout.ts src/scenes/MediaScene/MediaLayout.ts src/scenes/TiltedWindowScene/TiltedWindowLayout.ts src/scenes/BrandLockupScene/BrandLockupLayout.ts src/scenes/MetricScene/MetricLayout.ts src/scenes/layout/GraphLayout.ts; do test -f "$file" || echo "missing $file"; done; echo done
git add docs/scene-api.md docs/video-pipeline.md docs/shared-scene-library.md
git commit -m "$(cat <<'MSG'
docs(ava-video-producer): describe the shared stage layouts and the counter refusal

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
MSG
)"
```

Expected: only `done` before the commit.

---

### Task 15: Checkpoint: full suite, type check, lint, formatting

help-me-pick: agents-following-long-procedures L1 (hours=0.75 cause=known material=familiar stakes=none verified=no)

**Kind:** mechanical procedure. **High-risk:** no. **Files:** none.

- [ ] **Step 1: Full producer suite, alone in the worktree**

```bash
pnpm test > "$EVIDENCE/full-suite.log" 2>&1; echo "exit=$?"; grep -E "^# (tests|pass|fail|cancelled)" "$EVIDENCE/full-suite.log"
```

Expected: `exit=0`, `# fail 0`, `# cancelled 0`. If a timing-sensitive spawn test fails, time `node --import tsx -e "1"`, clear `/tmp/tsx-501` if slow, and rerun only that file once. Report any other failure with its output.

- [ ] **Step 2: Type check (repository root)**

```bash
cd /Users/pablo/src/worktrees/avandar/feat/fs-m5-stage-preflight && pnpm type-check:video-producer > /Users/pablo/jpsyx-downloads/font-system-roadmap-run/m5-impl/type-check.log 2>&1; echo "exit=$?"
```

Expected: `exit=0`. The root `pnpm type-check` (`tsc -b`) is not run: no file outside `apps/ava-video-producer` changed, and it runs out of memory on this host.

- [ ] **Step 3: Lint and formatting (repository root)**

```bash
cd /Users/pablo/src/worktrees/avandar/feat/fs-m5-stage-preflight
EVIDENCE=/Users/pablo/jpsyx-downloads/font-system-roadmap-run/m5-impl
git diff --name-only --diff-filter=ACMR 718834cc83277fd5b86746a5984e4fe6410a2b40 HEAD -- 'apps/ava-video-producer/*.ts' 'apps/ava-video-producer/*.tsx' > "$EVIDENCE/changed-files.txt"
xargs ./node_modules/.bin/oxlint --report-unused-disable-directives-severity=error < "$EVIDENCE/changed-files.txt" > "$EVIDENCE/oxlint.log" 2>&1; echo "oxlint exit=$?"
xargs pnpm format:oxfmt --check < "$EVIDENCE/changed-files.txt"; echo "oxfmt exit=$?"
pnpm lint > "$EVIDENCE/lint.log" 2>&1; echo "lint exit=$?"
```

Expected: `oxlint exit=0`, `oxfmt exit=0`, and no finding in `lint.log` that names a file in `changed-files.txt`. If a finding needs a fix, fix it in the file, rerun Steps 1 to 3, and commit with the subject `refactor(ava-video-producer): satisfy lint in the shared stage layouts`.

No commit unless Step 3 needed fixes.

---

### Task 16: Final verification and the measured change

help-me-pick: agents-following-long-procedures L1 (hours=0.5 cause=known material=familiar stakes=none verified=no)

**Kind:** mechanical procedure. **High-risk:** no. **Files:** none.

- [ ] **Step 1: Markup, start against head**

```bash
bash "$EVIDENCE/compareStageMarkup.sh" head; cp "$EVIDENCE/markup-head.log" "$EVIDENCE/markup-head-summary.log"
```

Expected: `markup diff exit=0` and the same `fileCount` and `errorCount` as the start capture. Classic is byte identical; the Studio themes are byte identical too, since no shipped plan has a counter that cannot fit.

- [ ] **Step 2: The two plans built to fail, on the head**

```bash
pnpm video validate "$EVIDENCE/heading-built-to-fail.json" --theme inter-studio > "$EVIDENCE/heading-validate-head.log" 2>&1; echo "exit=$?"; tail -n 3 "$EVIDENCE/heading-validate-head.log"
pnpm video preview "$EVIDENCE/heading-built-to-fail.json" --theme inter-studio > "$EVIDENCE/heading-preview-head.log" 2>&1; echo "exit=$?"; grep -n "shots.0.props.title (heading, text.stage.sceneHeading)" "$EVIDENCE/heading-preview-head.log"
pnpm video preview "$EVIDENCE/counter-built-to-fail.json" --theme inter-studio > "$EVIDENCE/counter-preview-head.log" 2>&1; echo "exit=$?"; grep -n "shots.0.props.pair.0.counter (tilted-window.pair.0, text.stage.windowHeadline)" "$EVIDENCE/counter-preview-head.log"
```

Expected: the `validate` line still stops at `Unknown option: --theme.` (the wrapper finding from Task 1); both `preview` runs exit non-zero before rendering and print their matching line. The heading line is identical to `heading-preview-start.log`'s. If `validate` accepts `--theme` (someone fixed the wrapper), its output must hold the heading line instead and the fallback is not needed.

- [ ] **Step 3: Conversion gate needed?**

```bash
git -C ../.. diff --name-only "$START" HEAD -- apps/ava-video-producer/src/stock apps/ava-video-producer/src/textMetrics apps/ava-video-producer/src/showcase/textFit/evaluateStockRequestTextFit.ts apps/ava-video-producer/src/showcase/textFit/getStockRequestTextFitReport.ts apps/ava-video-producer/src/showcase/textFit/continuityTextFitHelpers.ts apps/ava-video-producer/src/scenes/StockScene.tsx apps/ava-video-producer/scripts/textFit
```

Expected: no output, so the 170-preset gate is not required (M5-D10). If any file prints, tell the controller: the gate runs on all 170 presets on the final head.

- [ ] **Step 4: No removed name survives**

```bash
rg -n "StageSceneGeometryValidation|StageMediaGeometryValidation|validateStageShotGeometry|TITLE_MIN_FONT_SIZE|_getLockupGeometry|_fitCalloutPill|checkTiltedPair|getBarPanelWidth|formatBarPanelHero" src scripts tests docs showcase; echo "rg exit=$?"
rg -n "captionLineHeight" src; echo "rg exit=$?"
```

Expected: `rg exit=1` for the first; the second lists only `src/scenes/MediaScene/MediaLayout.ts`.

- [ ] **Step 5: Measured line change (repository root paths)**

```bash
git -C ../.. diff --shortstat "$START" HEAD
git -C ../.. diff --shortstat "$START" HEAD -- apps/ava-video-producer ':(exclude)*.md' ':(exclude)*__tests__*' ':(exclude)*.test.*'
git -C ../.. diff --shortstat "$START" HEAD -- '*__tests__*' '*.test.*'
git -C ../.. diff --shortstat "$START" HEAD -- '*.md'
```

Record the four lines (overall, code, tests, docs). Expected from the spec's estimate: code a net deletion (about 350 lines), tests about 330 added, docs a few dozen (plus the spec and this plan). A code net that is not a deletion is reported with the files that grew.

- [ ] **Step 6: Report to the controller**

Send the evidence paths, the four line counts, the markup verdict, the CLI lines, the gate check and the wrapper finding (`video validate` lacks `--theme`). No commit.

---

## Run by the controller, not a task

- **Theme parity (pixels, M5-D11).** `pnpm theme:parity capture --theme classic <ids>` before Task 3 edits drawing code, and `pnpm theme:parity compare --theme classic <ids>` after Task 16, where `<ids>` is every `CONTINUITY_CATALOG` id except `product-to-qetl` (W14). Stock presets are not drawn by any touched file. A 1 to 4 RGB level antialiasing difference under the default rasteriser is checked with gl swangle hashes at both revisions, as M3 did. Never recapture the reference with this branch's output.
- **Reviews.** `avandar-code-review`, then the full `review-prep`, in sequence, per `super-wrapper`'s "Finishing a plan".

## Final review

help-me-pick: bug-hunting-and-code-review L3 (hours=2 cause=unknown material=familiar stakes=none verified=no)

Review from the start revision. Check in particular: every extraction kept its arithmetic and order (compare each new module with the deleted lines quoted in its task); every shared function reads `text.stage.<role>` literally and only under the conditions its scene did; each scene passes the object it read before (`tokens.text` or `theme.semantic.text`); the counter's Classic branch neither fits nor refuses; no report slot, field, token path, reason or message changed except the new counter refusal; the refinement still rejects the caption band, continuity stage and transition faults.

## Spec coverage

| Spec item | Task |
| --- | --- |
| Design 1: refinement keeps only non-text-fit theme rules; validators deleted; docstring | 13 |
| Design 2: report is the one preflight; dispatch list moved; shape unchanged | 3 to 12, 13 |
| Design 3: one layout module beside each scene (13 restated fits, wordmark, graph edge, counter) | 3 (row 1), 4 (rows 2 to 4), 5 (row 5), 6 (counter), 7 (row 6), 8 (rows 10 to 13), 9 (row 7), 10 (rows 8, 9), 11 (wordmark), 12 (graph edge) |
| Design 4: same arithmetic, roles from `text`, constants move, no catalogued exports, literal audit, limits | Ground rules; constraints in every extraction task; stage test set runs `every-token-has-a-reader`, `renderers-draw-no-literals`, `helper-catalog-matches-preview-exports` |
| Design 5: glyph-only checks through the scene's measurement; title card unchanged | 11, 12; `_evaluateTitleShot` untouched |
| Design 6: counter fit, refusal under curated themes, drawn at minimum, Classic unchanged | 6 |
| Design 7: metric field diagnostics through the stack's per-field fit | 10 |
| Design 8: field identity for heading and counter | 2 (heading CLI guard), 6 (counter CLI), 16 (built-to-fail plans) |
| Callers that parse with a theme and no report; three tests move | 13 |
| Classic parity: markup capture (primary), theme parity (backup) | 1, after every drawing task, 16; controller |
| Test strategy 1: Part A (three constants), Part B (every shared fit) | 2 (Part B), 3, 5, 6 (Part A and counter rows) |
| Test strategy 2: counter report, scene, CLI | 6 |
| Test strategy 3: refinement acceptance | 13 |
| Test strategy 4: tests that stay green unchanged | Stage test set in every task; full suite in 15 |
| Verification table | 15, 16 |
| Docs to update | 14 (inventories); 13 (docstrings, test header) |
| Known gap | 14 (scene-api paragraph lists it); Linear issue filed by the run coordinator |
| M11 files untouched (M5-D12) | Ground rules, Scope |

## Self-review

- **Coverage.** Every spec section maps to a task above. The spec's per-field size estimate is checked in Task 16 Step 5.
- **Placeholders.** None: every code step shows its code, every command its expected result. The Part B inputs and the two Part A probe inputs are calibrated by an explicit rule with a stop condition (Task 2 Step 4, Task 3 Step 6, Task 6 Step 10), because no probe was run while writing this plan.
- **Type and name consistency.** `SceneHeaderLayout.fitTitle`, `SCENE_TITLE_FIT`, `BarComparisonLayout.getPanelColumns`/`getHeroText`/`fitHero`, `TiltedWindowLayout.fitHeadline`/`fitCounter`, `RACE_COUNTER_FIT`, `TypographyLayout.fitLines`, `MediaLayout.getBounds`/`fitTitle`/`fitKicker`/`fitCalloutPill`, `MetricLayout.fitContent`/`fitCopyField`, `fitMetricCopyField`, `TextLayout.fitMetricCopyField`, `BrandLockupLayout.getGeometry` and `GraphLayout.getEdgeLabelWidth` are spelled the same in every task, the docs and the spec. Test helpers: `makeStageThemeSnapshot`, `ThemeSourceOptions`, `getCounterFontSizeFromMarkup` (helpers file), `AGREEMENT_ROWS`, `makeWindowShot`, `makePairShot`, `COUNTER_FIELD` (fixtures file), `_overrideForTest`, `_getReportFields`, `_renderShot`, `_getRenderError` (proof test).
- **Line counts the plan relied on** were read at `718834cc8` on 2026-12-10 and are quoted with the code they name, so a drifted line is found by its text.
- **Not verified by running.** Nothing was built or run while writing this plan (a test run may be using the worktree). The Part B inputs, the Part A probes and the expected test counts are reasoned from the code, and each task says what to do when one is off.

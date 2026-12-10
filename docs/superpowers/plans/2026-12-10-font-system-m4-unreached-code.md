# Font System M4: Remove Code Nothing Reaches, Add the Editor Reason Code. Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task, with `super-wrapper` choosing the execution mode. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Delete every listed code path that only tests reach (the fitted-size ladder and style envelope, the catalog's single-item re-check, the structure-only schema twins, storyboard caption overrides, the `admitted` flag and duplicate font id list, two unused baseline modes, the theme read-back test, and the unread fit report `revision`), and make the editor choose capability guidance and one-click fixes from a reason code and the issue's token path instead of message wording.

**Architecture:** Guard tests land first and green (the accept and reject sets), or red where they prove a change (per-field stock request issues, rewording, the full catalog re-check). Each removal then lands as one commit that leaves the suite green. Nothing drawn changes; the one behaviour change is the error shape of a standalone `stockRequestSchema` parse (M4-D7).

**Tech Stack:** Node `node:test` with `tsx`, React 19 with JSDOM test harnesses and `node:module` `registerHooks` stubs, zod 4, TypeScript, Playwright (motion config), oxlint and oxfmt.

**Spec:** [`docs/superpowers/specs/2026-12-10-font-system-m4-unreached-code-design.md`](../specs/2026-12-10-font-system-m4-unreached-code-design.md) (commit `c27013aa1`, signed off; decisions M4-D1 to M4-D17 settled; M4-D6 leaves `TokenRows.describeRowIssue` out, deferred as W21; M4-D12 leaves the picker's `admittedFontIds` option, deferred as W22). **Start revision:** `e229eb370ef5afab1b23bb7f6c26a07efa3c8f9b`.

---

## Ground rules

- **Paths and working directory.** Paths are relative to `apps/ava-video-producer` unless they start with `docs/superpowers`, `docs/roadmaps` or the step says "(repository root)". The worktree is `/Users/pablo/src/worktrees/avandar/feat/fs-m4-unreached-code`.
- **Start every command block with the shared setup.** Agent shells keep no variables or directory between calls:

  ```bash
  cd /Users/pablo/src/worktrees/avandar/feat/fs-m4-unreached-code/apps/ava-video-producer
  EVIDENCE=/Users/pablo/jpsyx-downloads/font-system-roadmap-run/m4-impl; mkdir -p "$EVIDENCE"
  START=e229eb370ef5afab1b23bb7f6c26a07efa3c8f9b
  ```

  `$EVIDENCE` holds logs only. It is never committed.
- **Node.** Run `node --version` once per session. It must print `v24.x`. If it prints `v26`, prefix every node, pnpm and playwright command with `PATH="$HOME/.nvm/versions/node/v24.18.0/bin:$PATH"` (JSDOM and DOM suites misbehave on Node 26).
- **Focused test command.** `node --import tsx --import ./scripts/yaml/registerYaml.ts --test <file> [<file>...]` from `apps/ava-video-producer`. Spell it out each time (the shell is zsh, which does not split an unquoted variable into words). If a run fails because `src/gallery/theme-colors.json` or `src/avandar/generated/` output is missing, run Task 1 Step 3 again.
- **Per-task checks.** After a task's focused tests, from the repository root: `pnpm type-check:video-producer`, then `./node_modules/.bin/oxlint --report-unused-disable-directives-severity=error <every touched .ts/.tsx/.mts file>` and `pnpm format:oxfmt --check <same files>` (paths prefixed with `apps/ava-video-producer/`). On a format difference run `pnpm format:oxfmt <files>` and recheck. Markdown and JSON are not checked by oxfmt here; keep JSON two-space indented.
- **Full-suite checkpoints.** The full producer suite runs only in Task 6 and Task 13, alone in the worktree (about 15 to 18 minutes). The full conversion gate (all 170 presets, about 40 minutes) is run by the controller on the final head, not by a task.
- **One heavy run at a time.** Never run two test runs, builds, type checks, lint runs, gate runs or e2e runs at once in this worktree. Another milestone may be running on this machine: keep heavy runs serial. If a spawned script needs more than 10 seconds to start, time `node --import tsx -e "1"` and, when it is slow, clear `/tmp/tsx-501` with `find /tmp/tsx-501 -type f -delete`.
- **Ports.** A showcase server runs from the coordinator checkout on port 4273. Never stop, restart or load it. This plan serves on 4183 only (Task 12), the motion config's base URL.
- **Credentials.** Never open, print, copy or create `.env.local` or `.env.video-producer.local`. Never add a skip-licence variable. Every executable entry point keeps the licence guard.
- **No Supabase.** Never run a command that rebuilds, resets or reseeds a database.
- **Commits.** One commit per task that changes files, on `feat/fs-m4-unreached-code`, Conventional Commit subject with the `ava-video-producer` scope. Each commit ends with a `Co-Authored-By` trailer naming the model that wrote the commit. The commands below show `Claude Opus 5.5`; replace it when another model commits. Never push, merge or rebase. Never put session or Slack links in commits.
- **Writing.** No em dashes in code, comments, docs or commit messages. Functions of 45 lines or fewer, files of 400 lines or fewer, `_` prefixes on private helpers, block-bodied arrows, no `for` or `while` loops in TypeScript, explicit return types on helpers, one component per file. Comments describe the code as it is, never this plan, its task numbers or what the code used to do.
- **Scope.** Change only the files in the Files table. Any other file needs the controller's approval first, and is listed in the final report with a one-sentence reason.
- **Drawing.** Nothing in M4 changes what is drawn. If any step finds a drawing change (a Classic pixel, a caption band, a baseline), stop and ask the controller before going on (M4-D17).

## Plan decisions

Where the spec left a choice to the plan, or a detail it did not fix. Every "measured" value was read with a read-only probe at the start revision on 2026-12-10 (Node 24.19).

| ID | Decision | Reason |
| --- | --- | --- |
| P1 | Order: accept-set guard (Task 2), twins (3), reason code (4), catalog re-check (5), checkpoint (6), pure deletions ladder (7), caption overrides (8), residues (9), W18 (10), optional gate sample (11), e2e (12), final checks (13, 14) | The spec's staged order. Each task compiles and passes on its own; designs 4 and 5 both edit `src/storyboard/schema/schema.ts` and land in separate commits |
| P2 | Test 1's cases live in `src/__tests__/storyboard-and-stock-request-schemas.fixtures.ts`. The twin agreement checks live in a temporary sibling test, `src/__tests__/schema-twins-agree-on-every-case.integration.test.ts`, that reads the same cases and is deleted in the twin removal commit | Coordinator note: test 1 is written green first and stays byte-identical through the removal. The spec's "twin assertions removed in the same commit as the twins" still holds |
| P3 | Test 1 builds its stock storyboards inline (1280 by 800, 180 frames, the pattern of `stock-compositions-and-storyboards-preserve-content.integration.test.ts`) instead of importing `makeStoryboardPlanFixture` from `src/scenes/layout/__tests__/` | Avoids importing another directory's test helper. The spec's "minimal plan from the existing storyboard fixture" is the same shape |
| P4 | A rejected case names a path; the test requires at least one issue at or under it (and, when given, with an exact message) | One rule serves both schemas. For a standalone request it holds before (one joined issue at `input`) and after (one issue per field under `input`), so test 1 does not change |
| P5 | Measured rejection paths: request `preset`, root, `schemaVersion`, `accent`, `background`, then `input` for the six input cases; storyboard `shots.0.props.input.prompt`, `shots.0.props.preset`, `shots.0.props`, `shots.0.props.accent`, `shots.0.props.schemaVersion`, `shots.0.props.beats.1.content.request.input.prompt` (`study-occlusion-wipe`), `shots.0.props.beats.0.content.diagrams.0.request.input.joinType` (`study-controls-and-meaning`), `shots.0.props` with "Beat IDs must be unique", `shots.0.props.accent`, `shots.0.props.name`; continuity props `beats.1.content.request.input`, `beats.0.content.diagrams.0.request.input`, root with "Beat IDs must be unique", `accent` | Probe output. 1,098 requests accepted by both twins, 45 storyboards accepted, 23 continuity shots accepted by both continuity twins |
| P6 | Test 2 expects exactly `[["input","prompt"],["input","scenarioLabel"]]` for a `decision-fork` input with empty `prompt` and `scenarioLabel` | Measured: today one issue at `["input"]`; the path-preserving body gives these two |
| P7 | Test 3 drafts (measured): stage-only font is `atomic.fontFamily.arial = "figtree"` on `avandar` (19 issues, font fixes `figtreeStudio`, `inter`, `arial`); the others run on the built-in `figtree-studio`: unsupported weight `atomic.fontWeight.unsupported = 900` with `text.graphic.label.weight` pointing at it; non-weight literal `text.graphic.label.weight = "$atomic.fontFamily.primary"` (`Expected a fontWeight, found "figtreeStudio"`); dangling `"$atomic.fontWeight.missing"`; loop `text.graphic.label.weight = "$text.graphic.label.weight"` (`Reference cycle: ...`). The last four give weight fixes `regular`, `semibold`, `bold`. Each role is written whole through `ThemeDrafts.setTokenInDraft` | The spec's loop draft (`atomic.fontWeight.loopA` and `loopB` referencing each other) never reaches the resolver: atomic weights are schema-typed integers 100 to 900, so it fails with `Invalid input: expected number, received string` at `atomic.fontWeight.loopA`. A role weight that references itself gives the cycle at `text.graphic.label.weight`. Writing only `text.graphic.label.weight` through `setTokenInDraft` gives a schema issue at `text.graphic.label`, so whole roles are written. The built-in `figtree-studio` gives the same curated message as the custom Studio test library |
| P8 | Test 3's sixth case: no draft puts a schema issue on a role weight field (a boolean, negative or 5000 role weight reports `Invalid input` at `text.graphic.label`), so the role case is dropped. The one schema issue that does reach a weight path is a non-integer atomic weight (`atomic.fontWeight.regular = "heavy"`, `Invalid input: expected number, received string`). Under the settled rule 3 it moves from the generic copy to the weight headline, with no fixes (no text role to repair). The sixth case pins that | The spec asks the plan to confirm or drop the case. This is the accepted addition of M4-D5 in the only form a draft can reach. Open decision O1 offers dropping the `atomic.fontWeight.` prefix instead |
| P9 | `useCatalogFitReport` keeps the revision as a plain string built by `_buildRevision`, byte-identical to today's `<themeId>:<hash>:<0 or 1>:<sorted overrides JSON>` | The spec's one-field `RevisionInfo` would be a wrapper with no other member |
| P10 | Test 4's first pass runs on a draft that already holds an item override (`network-graph` accent `$atomic.swatch.mint`), then edits `decision-fork` (item scope) or the theme accent (theme scope) to `$atomic.swatch.mint` | Measured revision keys: first and item-edited drafts both `classic:1ea33c3c0e01f50cbd6d98622839:1`, theme-edited `classic:1b07401a518d56184eff7638cfea:1`. An empty first draft flips the built-in flag from `0` to `1` on the first edit, which takes the full path today, so the item test would not be red. A raw hex accent is invalid (`Expected a token reference`) |
| P11 | The e2e helper counts examples in a `tsx` child process, as `DesignTokenDownloads.ts` already evaluates delivery metadata, instead of importing `makeCatalogFitFixturesFromContracts` into the Playwright worker | The fixture builder's import graph is 3,675 modules. Measured count: 647 for an empty `classic` draft and for the two-override draft |
| P12 | `shotSchema` lists its twelve shot schemas inline; `sharedShotSchemas` is deleted | It existed to feed two unions |
| P13 | Design 6 lands as one commit (Task 9), as the spec's "one commit each" asks | Three small mechanical parts |
| P14 | Docs travel in the commit of the code they describe (Tasks 3 and 4) | Root `CLAUDE.md` and the brief: docs travel with code |
| P15 | Full-suite checkpoints: Task 6 (after every guard test and the three behaviour-adjacent tasks) and Task 13 (final head). Other tasks run focused tests, the producer type check and strict lint on touched files | The brief asks for checkpoints, not a suite per task |
| P16 | The stub `/catalogFixtureHelpers.` in `src/gallery/MotionGallery/__tests__/catalogProgressIsolation.integration.test.tsx` becomes unused after Task 5 and stays | Outside M4's files and harmless: nothing in that graph imports the real module any more |

### Open decisions for the coordinator

| ID | Decision | Options | Recommendation |
| --- | --- | --- | --- |
| O1 | The `atomic.fontWeight.` prefix in the capability classifier's path rule (M4-D5) | (a) Keep as settled: a non-integer or out-of-range atomic weight (`Too big: expected number to be <=900`) shows "This font does not support the chosen weight" instead of the generic copy, with no fixes. (b) Drop the prefix: rule 3 is "the path ends with `.weight`", and atomic weight schema issues keep today's generic copy | (b). The prefix was added for a weight loop at an atomic path, which the schema makes impossible, so its only effect is to relabel schema range errors with copy about a font's supported weights. Every resolver weight message lands on a `.weight` field. The plan is written for (a); (b) deletes one line in `_getCapabilityKind` and changes the sixth case's `headline` to `GENERIC_HEADLINE` in Task 4 |

## Files

| File | Change | Task |
| --- | --- | --- |
| `src/__tests__/storyboard-and-stock-request-schemas.fixtures.ts` | New: accept and reject cases | 2 |
| `src/__tests__/storyboard-and-stock-request-schemas-keep-their-accept-sets.integration.test.ts` | New: test 1 | 2 |
| `src/__tests__/schema-twins-agree-on-every-case.integration.test.ts` | New, then deleted with the twins | 2, 3 |
| `src/stock/contracts/stockRequestSchema/stockRequestSchema.ts`, `.test.ts` | One request schema; test 2 | 3 |
| `src/continuity/continuitySchema/continuitySchema.ts` | Structure twins deleted | 3 |
| `src/storyboard/schema/shotSchema/shotSchema.ts` | One shot schema | 3 |
| `src/storyboard/schema/shotSchema/makeStockShotSchemaFromRequestSchema.ts` renamed to `stockShotSchema.ts` | Constant `stockShotSchema` | 3 |
| `src/storyboard/schema/storyboardSchema/storyboardStructureSchema.ts` | Composes `shotSchema` | 3 |
| `src/storyboard/schema/schema.ts` | `shotStructureSchema` export (3); `StoryboardCaptionOptions` export (8) | 3, 8 |
| `src/storyboard/schema/storyboardSchema/validateStoryboard/validateStageShotGeometry.ts` | Dead re-parse deleted | 3 |
| `scripts/stock/buildStockContracts/buildStockContracts.ts`, `__tests__/buildStockContracts.fixtures.ts` | One exported request schema | 3 |
| `scripts/MotionRequests/MotionRequests.ts`, `scripts/showcase/ShowcaseFilms/ShowcaseFilms.ts` | Call `stockRequestSchema` | 3 |
| `docs/stock-motion-library.md` | Per-field request issues | 3 |
| `src/videoTheme/videoTheme.types.ts` | `VideoThemeIssueReason`, `reason` | 4 |
| `src/videoTheme/makeResolvedVideoThemeFromLibrary/makeResolvedVideoThemeFromLibrary.ts` | Sets `reason` | 4 |
| `src/videoThemeEditor/FontFitStatus/capabilityIssues/capabilityIssueGuidance.ts` | Classifier | 4 |
| `src/videoThemeEditor/__tests__/capabilityGuidanceIgnoresWording.integration.test.ts` | New: test 3 | 4 |
| `docs/video-theme.md` | Reason code sentence | 4 |
| `src/videoThemeEditor/catalogFitReport/useCatalogFitReport.ts` | Full pass on every change | 5 |
| `src/videoThemeEditor/catalogFitReport/selectChangedStockContracts.ts` | New: moved helper | 5 |
| `src/videoThemeEditor/catalogFitReport/useCatalogProposedFitFixes.ts` | Import moved | 5 |
| `src/videoThemeEditor/catalogFitReport/catalogIncrementalHelpers.ts`, `src/videoThemeEditor/__tests__/incrementalCatalogSnapshot.integration.test.ts` | Deleted | 5 |
| `src/videoThemeEditor/__tests__/catalogReportRechecksEveryExample.integration.test.tsx` | New: test 4 | 5 |
| `src/textMetrics/getFittedTextLayoutFromText.ts`, `src/textMetrics/getTextEnvelopeFromStyles.ts`, `src/textMetrics/__tests__/textLayoutFittingAndEnvelopes.integration.test.ts` | Deleted | 7 |
| `src/textMetrics/textMetrics.types.ts`, `src/textMetrics/textMetrics.constants.ts` | `TextEnvelope`, `sizes`, `styles` deleted | 7 |
| `scripts/video/validate.ts` | No caption options | 8 |
| `src/showcase/textFit/evaluateCaptionsTextFit.ts`, `filmTextFit.types.ts`, `getStoryboardTextFitReport.ts` | No caption options | 8 |
| `src/storyboard/StoryFilm/StoryFilm.tsx`, `FilmFrame.tsx`, `_FilmCaptions.tsx`, `StoryFilmShared/StoryFilmShared.types.ts`, `StoryFilmShared/StoryFilmShared.ts` | No caption options | 8 |
| `src/storyboard/schema/storyboardSchema/storyboardSchema.ts` and `validateStoryboard/{storyboardValidation.types,validateStoryboard,getSafeSceneHeight,validateStoryboardShot,validateStoryboardDimensions,validateAvandarShot,validateContinuityShot}.ts` | No caption options | 8 |
| `src/scenes/CaptionOverlay.tsx`, `src/scenes/scenes.types.ts` | `borderWidth` prop removed | 8 |
| `src/scenes/layout/__tests__/themedCaptionGeometry.integration.test.ts` | Theme-only geometry | 8 |
| `src/videoTheme/videoFontRegistry/VideoFonts.ts`, `videoFontRegistry.json` | One id list, no `admitted` | 9 |
| `src/videoTheme/makeValueSchemaFromDefinition.ts`, `src/videoThemeEditor/controls/getFontPickerOptionsFromRegistry.ts`, `tests/helpers/SvgPaintAssertions/SvgTextWidth/SvgTextStyleHelpers.ts` | Read `VIDEO_FONT_IDS` | 9 |
| `src/textMetrics/theme/getTextStyleFromTypeStyle/__tests__/getTextStyleFromTypeStyle.themes.test.ts` | One assertion removed | 9 |
| `src/scenes/layout/TextLayout.ts`, `src/scenes/GraphScene/GraphEdgeView/GraphEdgeLabel/GraphEdgeText.tsx`, `src/scenes/layout/__tests__/themedStageLayout.integration.test.ts` | One baseline mode | 9 |
| `scripts/videoTheme/__tests__/every-token-has-a-reader/every-token-has-a-reader.integration.test.tsx` | Read-back test replaced | 9 |
| `src/stock/contracts/stockTextLayout/stockTextLayout.types.ts`, `src/stock/textFit/textFit.types.ts`, `src/stock/textFit/createTextFitCollector/createTextFitCollector.ts`, `src/stock/textFit/getRenderedTextFitReport/getRenderedTextFitReport.tsx` | `revision` removed | 10 |
| `src/stock/textFit/createTextFitCollector/createTextFitCollector.test.tsx`, `src/stock/textFit/measureSlotForPaint.test.ts`, `src/stock/textFit/__tests__/ownBoxDrawingDiagnostics.integration.test.tsx`, `src/stock/graphics-common/__tests__/MeasuredSvgText.test.tsx`, `src/stock/__tests__/stockTextLayout.fixtures.ts`, `src/stock/__tests__/stockTextLayout.paint.integration.test.ts`, `src/stock/__tests__/stockTextLayout.policies.integration.test.ts` | Call sites drop `revision` | 10 |
| `tests/e2e/design-tokens/design-tokens.helpers.ts`, `tests/e2e/design-tokens/design-tokens.editing.spec.ts` | Catalog coverage assertion | 12 |

---

### Task 1: Baseline facts and test prerequisites

help-me-pick: agents-following-long-procedures L1 (hours=0.3 cause=known material=familiar stakes=none verified=yes)

High-risk: no

**Files:** none.

- [ ] **Step 1: Confirm no code differs from the start revision**

```bash
git -C ../.. diff --name-only "$START" HEAD; git status --short; node --version
```

Expected: only `docs/superpowers/specs/2026-12-10-font-system-m4-unreached-code-design.md` and `docs/superpowers/plans/2026-12-10-font-system-m4-unreached-code.md` listed, a clean status, `v24.x`. Stop and report if any other file differs.

- [ ] **Step 2: Record the occurrence baseline**

```bash
rg -c "stockRequestStructureSchema|continuityStructureSchema|shotStructureSchema|structuralBeatSchema|makeStockShotSchemaFromRequestSchema|getFittedTextLayoutFromText|getTextEnvelopeFromStyles|catalogIncrementalHelpers|_tryIncrementalSnapshot|captionOptions|StoryboardCaptionOptions|StoryFilmCaptionOptions|VIDEO_FONT_SCHEMA_IDS|StageBaselineMode" src scripts tests > "$EVIDENCE/baseline-occurrences.txt"; awk -F: '{ total += $2 } END { print total }' "$EVIDENCE/baseline-occurrences.txt"
```

Expected: a positive total. Task 14 expects zero for the same search.

- [ ] **Step 3: Build the test prerequisites once**

```bash
pnpm test --test-shard=1/100000 > "$EVIDENCE/prerequisites.log" 2>&1; echo "exit=$?"; ls src/gallery/theme-colors.json
```

Expected: `exit=0` and the palette file exists. This runs the licence guard, the product build, the palette writer and one test file.

No commit (nothing changed).

---

### Task 2: Hold the accept and reject sets (test 1), green before any schema change

help-me-pick: implement L2 (hours=1 cause=known material=familiar stakes=none verified=yes)

High-risk: no

**Files:**
- Create: `src/__tests__/storyboard-and-stock-request-schemas.fixtures.ts`
- Create: `src/__tests__/storyboard-and-stock-request-schemas-keep-their-accept-sets.integration.test.ts`
- Create: `src/__tests__/schema-twins-agree-on-every-case.integration.test.ts` (temporary; Task 3 deletes it)

- [ ] **Step 1: Write the case fixtures**

`src/__tests__/storyboard-and-stock-request-schemas.fixtures.ts`:

```ts
/*
 * Accept and reject cases shared by the schema accept-set test: every shipped
 * stock request example, storyboard and continuity shot, and the invalid
 * requests, shots and beats each schema must refuse, with the issue path each
 * refusal is reported at or under.
 */
import fs from "node:fs";
import { DECISION_FORK_DENSE_INPUT } from "../stock/presets/DecisionFork/DecisionFork.fixtures";
import { stockContracts } from "../stock/registry/stockContracts";

/** A case a schema must refuse, with the path its issue is at or under. */
export type RejectedSchemaCase = Readonly<{
  name: string;
  input: unknown;
  path: string;
  message?: string;
}>;

/** One stock request built from a shipped preset example. */
export type ShippedStockRequest = Readonly<{ preset: string; input?: unknown }>;

/** A shipped storyboard file and its raw JSON. */
export type ShippedStoryboard = Readonly<{ file: string; raw: StoryboardJson }>;

type StoryboardJson = Readonly<{
  shots: ReadonlyArray<
    Readonly<{
      scene: string;
      props: Readonly<Record<string, unknown>> &
        Readonly<{ beats?: ReadonlyArray<Readonly<{ id: string }>> }>;
    }>
  >;
}>;

type ContractExamples = Readonly<{
  fixtures: ReadonlyArray<Readonly<{ input: unknown }>>;
  bindingExamples: ReadonlyArray<Readonly<{ input: unknown }>>;
}>;

const CONTRACT_EXAMPLES: ReadonlyArray<readonly [string, ContractExamples]> =
  Object.entries(stockContracts);
const STORYBOARD_ROOT = new URL("../../storyboards/", import.meta.url);
const STORYBOARD_FOLDERS = ["", "explainers/", "vocabulary/"] as const;
const OCCLUSION_WIPE = "explainers/study-occlusion-wipe.json";
const CONTROLS_AND_MEANING = "explainers/study-controls-and-meaning.json";

function _readStoryboard(file: string): StoryboardJson {
  return JSON.parse(
    fs.readFileSync(new URL(file, STORYBOARD_ROOT), "utf8"),
  ) as StoryboardJson;
}

/** Returns a copy of `value` with the value at `path` replaced by `next`. */
function _replaceAtPath(
  value: unknown,
  path: ReadonlyArray<string | number>,
  next: unknown,
): unknown {
  if (path.length === 0) {
    return next;
  }
  const [key, ...rest] = path;
  if (Array.isArray(value)) {
    return value.map((item, index) => {
      return index === key ? _replaceAtPath(item, rest, next) : item;
    });
  }
  const record = value as Readonly<Record<string, unknown>>;
  return { ...record, [key]: _replaceAtPath(record[key], rest, next) };
}

function _makePlan(shots: readonly unknown[]): Record<string, unknown> {
  return {
    version: 1,
    id: "schema-sets",
    title: "Schema sets",
    description: "Accept and reject sets of the storyboard schema",
    sourceNotes: ["Fictional demonstration data"],
    purpose: "standalone",
    fps: 30,
    width: 1280,
    height: 800,
    delivery: { width: 1280, height: 800 },
    shots,
  };
}

function _makeStockShot(props: Readonly<Record<string, unknown>>): unknown {
  return { id: "motion", scene: "stock", durationInFrames: 180, props };
}

function _getFirstBeatId(storyboard: StoryboardJson): string {
  return storyboard.shots[0]?.props.beats?.[0]?.id ?? "";
}

/** Every preset default, declared fixture and binding example, as requests. */
export function listShippedStockRequests(): ShippedStockRequest[] {
  return CONTRACT_EXAMPLES.flatMap(([preset, contract]) => {
    return [
      { preset },
      ...contract.fixtures.map((fixture) => {
        return { preset, input: fixture.input };
      }),
      ...contract.bindingExamples.map((example) => {
        return { preset, input: example.input };
      }),
    ];
  });
}

/** A request with an explicit version and both palette colours. */
export const PALETTE_STOCK_REQUEST = {
  preset: "decision-fork",
  schemaVersion: 1,
  accent: "#12abEF",
  background: "#000000",
} as const;

/** Requests the envelope or the preset's contract must refuse. */
export const REJECTED_STOCK_REQUESTS: readonly RejectedSchemaCase[] = [
  {
    name: "unknown preset",
    input: { preset: "no-such-preset" },
    path: "preset",
  },
  {
    name: "unknown envelope field",
    input: { preset: "decision-fork", unknownField: true },
    path: "",
  },
  {
    name: "schema version 2",
    input: { preset: "decision-fork", schemaVersion: 2 },
    path: "schemaVersion",
  },
  {
    name: "three-digit accent",
    input: { preset: "decision-fork", accent: "#fff" },
    path: "accent",
  },
  {
    name: "url background",
    input: { preset: "decision-fork", background: "url(https://example.com)" },
    path: "background",
  },
  {
    name: "null input",
    input: { preset: "decision-fork", input: null },
    path: "input",
  },
  {
    name: "text input",
    input: { preset: "decision-fork", input: "text" },
    path: "input",
  },
  {
    name: "empty input",
    input: { preset: "decision-fork", input: {} },
    path: "input",
  },
  {
    name: "extra input field",
    input: {
      preset: "decision-fork",
      input: { ...DECISION_FORK_DENSE_INPUT, extra: true },
    },
    path: "input",
  },
  {
    name: "selected branch that does not exist",
    input: {
      preset: "decision-fork",
      input: { ...DECISION_FORK_DENSE_INPUT, selectedBranchId: "missing" },
    },
    path: "input",
  },
  {
    name: "another preset's input",
    input: { preset: "network-graph", input: DECISION_FORK_DENSE_INPUT },
    path: "input",
  },
];

/** Every storyboard under `storyboards/`, `explainers/` and `vocabulary/`. */
export function listShippedStoryboards(): ShippedStoryboard[] {
  return STORYBOARD_FOLDERS.flatMap((folder) => {
    return fs
      .readdirSync(new URL(folder, STORYBOARD_ROOT))
      .filter((name) => {
        return name.endsWith(".json");
      })
      .sort()
      .map((name) => {
        const file = `${folder}${name}`;
        return { file, raw: _readStoryboard(file) };
      });
  });
}

/** The props of every continuity shot in the shipped storyboards. */
export function listShippedContinuityProps(): unknown[] {
  return listShippedStoryboards().flatMap(({ raw }) => {
    return raw.shots
      .filter((shot) => {
        return shot.scene === "continuity";
      })
      .map((shot) => {
        return shot.props;
      });
  });
}

/** A stock shot with a heading and an explicit input. */
export const ACCEPTED_STOCK_SHOT_PLAN: Record<string, unknown> = _makePlan([
  _makeStockShot({
    preset: "decision-fork",
    title: "Routes",
    kicker: "One choice",
    input: DECISION_FORK_DENSE_INPUT,
  }),
]);

/** Stock, continuity and title shots the storyboard schema must refuse. */
export function listRejectedStoryboards(): RejectedSchemaCase[] {
  const occlusion = _readStoryboard(OCCLUSION_WIPE);
  const controls = _readStoryboard(CONTROLS_AND_MEANING);
  return [
    {
      name: "stock shot with an invalid input field",
      input: _makePlan([
        _makeStockShot({
          preset: "decision-fork",
          input: { ...DECISION_FORK_DENSE_INPUT, prompt: "" },
        }),
      ]),
      path: "shots.0.props.input.prompt",
    },
    {
      name: "stock shot with an unknown preset",
      input: _makePlan([_makeStockShot({ preset: "no-such-preset" })]),
      path: "shots.0.props.preset",
    },
    {
      name: "stock shot with an extra props key",
      input: _makePlan([
        _makeStockShot({ preset: "decision-fork", customData: [] }),
      ]),
      path: "shots.0.props",
    },
    {
      name: "stock shot with a three-digit accent",
      input: _makePlan([
        _makeStockShot({ preset: "decision-fork", accent: "#fff" }),
      ]),
      path: "shots.0.props.accent",
    },
    {
      name: "stock shot with schema version 2",
      input: _makePlan([
        _makeStockShot({ preset: "decision-fork", schemaVersion: 2 }),
      ]),
      path: "shots.0.props.schemaVersion",
    },
    {
      name: "continuity stock beat with an invalid input field",
      input: _replaceAtPath(
        occlusion,
        ["shots", 0, "props", "beats", 1, "content", "request", "input", "prompt"],
        "",
      ),
      path: "shots.0.props.beats.1.content.request.input.prompt",
    },
    {
      name: "continuity composite diagram with an invalid input field",
      input: _replaceAtPath(
        controls,
        [
          "shots",
          0,
          "props",
          "beats",
          0,
          "content",
          "diagrams",
          0,
          "request",
          "input",
          "joinType",
        ],
        123,
      ),
      path: "shots.0.props.beats.0.content.diagrams.0.request.input.joinType",
    },
    {
      name: "continuity shot with duplicate beat ids",
      input: _replaceAtPath(
        occlusion,
        ["shots", 0, "props", "beats", 1, "id"],
        _getFirstBeatId(occlusion),
      ),
      path: "shots.0.props",
      message: "Beat IDs must be unique",
    },
    {
      name: "continuity shot that authors an accent",
      input: _replaceAtPath(occlusion, ["shots", 0, "props", "accent"], "#ff0000"),
      path: "shots.0.props.accent",
    },
    {
      name: "title shot whose name exceeds 48 characters",
      input: _makePlan([
        {
          id: "title",
          scene: "title",
          durationInFrames: 66,
          props: { name: "N".repeat(49), kicker: "Kicker" },
        },
      ]),
      path: "shots.0.props.name",
    },
  ];
}

/** Continuity props the continuity schema must refuse on its own. */
export function listRejectedContinuityProps(): RejectedSchemaCase[] {
  const occlusion = _readStoryboard(OCCLUSION_WIPE);
  const occlusionProps = occlusion.shots[0]?.props;
  const controlsProps = _readStoryboard(CONTROLS_AND_MEANING).shots[0]?.props;
  return [
    {
      name: "stock beat with an invalid input field",
      input: _replaceAtPath(
        occlusionProps,
        ["beats", 1, "content", "request", "input", "prompt"],
        "",
      ),
      path: "beats.1.content.request.input",
    },
    {
      name: "composite diagram with an invalid input field",
      input: _replaceAtPath(
        controlsProps,
        ["beats", 0, "content", "diagrams", 0, "request", "input", "joinType"],
        123,
      ),
      path: "beats.0.content.diagrams.0.request.input",
    },
    {
      name: "duplicate beat ids",
      input: _replaceAtPath(
        occlusionProps,
        ["beats", 1, "id"],
        _getFirstBeatId(occlusion),
      ),
      path: "",
      message: "Beat IDs must be unique",
    },
    {
      name: "an authored accent",
      input: { ...occlusionProps, accent: "#ff0000" },
      path: "accent",
    },
  ];
}
```

If the file passes 400 lines after formatting, move `REJECTED_STOCK_REQUESTS` and `PALETTE_STOCK_REQUEST` into `src/__tests__/stock-request-schema-cases.fixtures.ts` and import them from there.

- [ ] **Step 2: Write test 1**

`src/__tests__/storyboard-and-stock-request-schemas-keep-their-accept-sets.integration.test.ts`:

```ts
/*
 * The accept and reject sets of the stock request, continuity and storyboard
 * schemas: every shipped request example, continuity shot and storyboard
 * parses, and every refused case is reported at or under the path it names.
 */
import assert from "node:assert/strict";
import test from "node:test";
import { prop } from "@avandar/utils";
import { continuitySchema } from "../continuity/continuitySchema/continuitySchema";
import { stockRequestSchema } from "../stock/contracts/stockRequestSchema/stockRequestSchema";
import { stockContracts } from "../stock/registry/stockContracts";
import { storyboardSchema } from "../storyboard/schema/schema";
import {
  ACCEPTED_STOCK_SHOT_PLAN,
  listRejectedContinuityProps,
  listRejectedStoryboards,
  listShippedContinuityProps,
  listShippedStockRequests,
  listShippedStoryboards,
  PALETTE_STOCK_REQUEST,
  REJECTED_STOCK_REQUESTS,
  type RejectedSchemaCase,
} from "./storyboard-and-stock-request-schemas.fixtures";
import type { z } from "zod";

function _isAtOrUnder(path: string, expected: string): boolean {
  return (
    expected === "" || path === expected || path.startsWith(`${expected}.`)
  );
}

function _assertRefused(
  options: Readonly<{ schema: z.ZodType; refused: RejectedSchemaCase }>,
): void {
  const { schema, refused } = options;
  const result = schema.safeParse(refused.input);
  assert.equal(result.success, false, refused.name);
  const isReported = (result.error?.issues ?? []).some((issue) => {
    return (
      _isAtOrUnder(issue.path.map(String).join("."), refused.path) &&
      (refused.message === undefined || issue.message === refused.message)
    );
  });
  assert.ok(isReported, `${refused.name}: no issue at ${refused.path}`);
}

test("every preset default, fixture and binding example parses as a stock request", () => {
  const requests = listShippedStockRequests();
  assert.deepEqual(
    new Set(requests.map(prop("preset"))),
    new Set(Object.keys(stockContracts)),
  );
  assert.ok(requests.length > Object.keys(stockContracts).length);
  assert.deepEqual(
    requests.filter((request) => {
      return !stockRequestSchema.safeParse(request).success;
    }),
    [],
  );
});

test("a stock request with an explicit version and both palette colours parses", () => {
  assert.equal(stockRequestSchema.safeParse(PALETTE_STOCK_REQUEST).success, true);
});

test("a stock request refuses each bad envelope field or input at the path it names", () => {
  REJECTED_STOCK_REQUESTS.forEach((refused) => {
    _assertRefused({ schema: stockRequestSchema, refused });
  });
});

test("every shipped storyboard parses, including its stock and continuity shots", () => {
  const storyboards = listShippedStoryboards();
  const scenes = new Set(
    storyboards.flatMap(({ raw }) => {
      return raw.shots.map(prop("scene"));
    }),
  );
  assert.ok(scenes.has("stock") && scenes.has("continuity"));
  assert.deepEqual(
    storyboards
      .filter(({ raw }) => {
        return !storyboardSchema.safeParse(raw).success;
      })
      .map(prop("file")),
    [],
  );
  assert.equal(storyboardSchema.safeParse(ACCEPTED_STOCK_SHOT_PLAN).success, true);
});

test("a storyboard refuses each bad stock, continuity or title shot at the path it names", () => {
  listRejectedStoryboards().forEach((refused) => {
    _assertRefused({ schema: storyboardSchema, refused });
  });
});

test("every shipped continuity shot parses on its own", () => {
  const props = listShippedContinuityProps();
  assert.ok(props.length > 0);
  assert.deepEqual(
    props.filter((shotProps) => {
      return !continuitySchema.safeParse(shotProps).success;
    }),
    [],
  );
});

test("continuity refuses each bad beat or authored palette at the path it names", () => {
  listRejectedContinuityProps().forEach((refused) => {
    _assertRefused({ schema: continuitySchema, refused });
  });
});
```

- [ ] **Step 3: Write the temporary twin agreement test**

`src/__tests__/schema-twins-agree-on-every-case.integration.test.ts`:

```ts
/*
 * The structure-only twins of the stock request, continuity and shot schemas
 * accept and refuse exactly what the schemas beside them do, and return the
 * same data, on every case the accept-set test holds.
 */
import assert from "node:assert/strict";
import test from "node:test";
import {
  continuitySchema,
  continuityStructureSchema,
} from "../continuity/continuitySchema/continuitySchema";
import {
  stockRequestSchema,
  stockRequestStructureSchema,
} from "../stock/contracts/stockRequestSchema/stockRequestSchema";
import {
  shotSchema,
  shotStructureSchema,
} from "../storyboard/schema/shotSchema/shotSchema";
import {
  ACCEPTED_STOCK_SHOT_PLAN,
  listRejectedContinuityProps,
  listRejectedStoryboards,
  listShippedContinuityProps,
  listShippedStockRequests,
  listShippedStoryboards,
  PALETTE_STOCK_REQUEST,
  REJECTED_STOCK_REQUESTS,
} from "./storyboard-and-stock-request-schemas.fixtures";
import type { z } from "zod";

function _assertSameOutcome(
  options: Readonly<{
    schemas: readonly [z.ZodType, z.ZodType];
    input: unknown;
    name: string;
  }>,
): void {
  const [first, second] = options.schemas.map((schema) => {
    return schema.safeParse(options.input);
  });
  assert.equal(first?.success, second?.success, options.name);
  assert.deepEqual(first?.data, second?.data, options.name);
}

function _listFirstShots(plans: readonly unknown[]): unknown[] {
  return plans.map((plan) => {
    return (plan as Readonly<{ shots: readonly unknown[] }>).shots[0];
  });
}

test("both stock request schemas give the same outcome and data for every case", () => {
  [
    ...listShippedStockRequests(),
    PALETTE_STOCK_REQUEST,
    ...REJECTED_STOCK_REQUESTS.map((refused) => {
      return refused.input;
    }),
  ].forEach((input, index) => {
    _assertSameOutcome({
      schemas: [stockRequestSchema, stockRequestStructureSchema],
      input,
      name: `request ${index}`,
    });
  });
});

test("both continuity schemas give the same outcome for every continuity case", () => {
  [
    ...listShippedContinuityProps(),
    ...listRejectedContinuityProps().map((refused) => {
      return refused.input;
    }),
  ].forEach((input, index) => {
    _assertSameOutcome({
      schemas: [continuitySchema, continuityStructureSchema],
      input,
      name: `continuity ${index}`,
    });
  });
});

test("both shot schemas give the same outcome for every storyboard shot", () => {
  [
    ...listShippedStoryboards().flatMap(({ raw }) => {
      return raw.shots;
    }),
    ..._listFirstShots([
      ACCEPTED_STOCK_SHOT_PLAN,
      ...listRejectedStoryboards().map((refused) => {
        return refused.input;
      }),
    ]),
  ].forEach((input, index) => {
    _assertSameOutcome({
      schemas: [shotSchema, shotStructureSchema],
      input,
      name: `shot ${index}`,
    });
  });
});
```

- [ ] **Step 4: Run both and see them pass**

```bash
node --import tsx --import ./scripts/yaml/registerYaml.ts --test src/__tests__/storyboard-and-stock-request-schemas-keep-their-accept-sets.integration.test.ts src/__tests__/schema-twins-agree-on-every-case.integration.test.ts 2>&1 | tail -12
```

Expected: `ℹ pass 10`, `ℹ fail 0`. These tests guard existing behaviour, so they are green from the start. If a refusal path does not match, print the issue paths with a one-off `safeParse` and compare with P5 before changing a case; never loosen a case to an empty path.

- [ ] **Step 5: Per-task checks, then commit**

Run the ground-rule checks on the three files, then:

```bash
git add src/__tests__/storyboard-and-stock-request-schemas.fixtures.ts src/__tests__/storyboard-and-stock-request-schemas-keep-their-accept-sets.integration.test.ts src/__tests__/schema-twins-agree-on-every-case.integration.test.ts
git commit -m "test(ava-video-producer): hold the storyboard and stock request accept and reject sets" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 3: One request schema, one continuity schema, one shot schema (test 2)

help-me-pick: implement L2 (hours=1 cause=known material=familiar stakes=none verified=yes)

High-risk: no

**Files:**
- Modify: `src/stock/contracts/stockRequestSchema/stockRequestSchema.ts`, `stockRequestSchema.test.ts`
- Modify: `src/continuity/continuitySchema/continuitySchema.ts`
- Modify: `src/storyboard/schema/shotSchema/shotSchema.ts`
- Rename and rewrite: `src/storyboard/schema/shotSchema/makeStockShotSchemaFromRequestSchema.ts` to `stockShotSchema.ts`
- Modify: `src/storyboard/schema/storyboardSchema/storyboardStructureSchema.ts`, `src/storyboard/schema/schema.ts`
- Modify: `src/storyboard/schema/storyboardSchema/validateStoryboard/validateStageShotGeometry.ts`
- Modify: `scripts/stock/buildStockContracts/buildStockContracts.ts`, `scripts/stock/buildStockContracts/__tests__/buildStockContracts.fixtures.ts`
- Modify: `scripts/MotionRequests/MotionRequests.ts`, `scripts/showcase/ShowcaseFilms/ShowcaseFilms.ts`
- Modify: `docs/stock-motion-library.md`
- Delete: `src/__tests__/schema-twins-agree-on-every-case.integration.test.ts`

- [ ] **Step 1: Write test 2**

Append to `src/stock/contracts/stockRequestSchema/stockRequestSchema.test.ts`:

```ts
test("a request with two bad input fields reports each at its own input path", () => {
  const result = stockRequestSchema.safeParse({
    preset: "decision-fork",
    input: { ...DECISION_FORK_DENSE_INPUT, prompt: "", scenarioLabel: "" },
  });
  assert.deepEqual(
    result.error?.issues.map((issue) => {
      return issue.path;
    }),
    [
      ["input", "prompt"],
      ["input", "scenarioLabel"],
    ],
  );
});
```

- [ ] **Step 2: Run it and see it fail (RED)**

```bash
node --import tsx --import ./scripts/yaml/registerYaml.ts --test src/stock/contracts/stockRequestSchema/stockRequestSchema.test.ts 2>&1 | tail -25
```

Expected: `ℹ fail 1`, the new test failing with an `AssertionError` whose actual value is `[ [ 'input' ] ]` (one joined issue at `input`). The two existing tests pass. Keep this output in `$EVIDENCE/task3-test2-red.log`.

- [ ] **Step 3: One request schema**

In `stockRequestSchema.ts`, delete the `parseStockInput` import, delete the `stockRequestStructureSchema` docstring and declaration and the old `stockRequestSchema` block, and add this after `stockRequestEnvelopeSchema` (the body is the former structure twin's, unchanged):

```ts
/**
 * Validates a stock request where it crosses a boundary, such as a Remotion
 * stock composition's props, a storyboard shot or a stored showcase film: the
 * strict envelope, then the preset's input, or its full default when input is
 * omitted. Each bad input field is reported at its own `["input", ...path]`.
 */
export const stockRequestSchema = stockRequestEnvelopeSchema.transform(
  (request, context): ResolvedStockRequest => {
    const contract = stockContracts[request.preset];
    const candidate =
      request.input === undefined
        ? makeStockDataFromContract(contract).defaultInput
        : request.input;
    const schema = contract.inputSchema;
    const parsed = schema.safeParse(candidate);
    if (!parsed.success) {
      parsed.error.issues.forEach((issue) => {
        context.addIssue({
          code: "custom",
          path: ["input", ...issue.path],
          message: issue.message,
        });
      });
      return z.NEVER;
    }
    // Runtime validation establishes the dependent preset/input relationship.
    return { ...request, input: parsed.data } as ResolvedStockRequest;
  },
) satisfies z.ZodType;
```

`parseStockInput` itself and its joined message stay for its direct callers.

- [ ] **Step 4: One continuity schema**

In `continuitySchema.ts`, replace the import

```ts
import {
  stockRequestSchema,
  stockRequestStructureSchema,
} from "../../stock/contracts/stockRequestSchema/stockRequestSchema";
```

with

```ts
import { stockRequestSchema } from "../../stock/contracts/stockRequestSchema/stockRequestSchema";
```

and delete the whole block from `const structuralBeatSchema: typeof continuityBeatSchema =` through the end of `export const continuityStructureSchema ... .superRefine(_validateContinuityPlan);` (the structural beat, its docstring and the structure schema). `continuitySchema` and its types stay as they are.

- [ ] **Step 5: The stock shot as a constant**

```bash
git mv src/storyboard/schema/shotSchema/makeStockShotSchemaFromRequestSchema.ts src/storyboard/schema/shotSchema/stockShotSchema.ts
```

In `stockShotSchema.ts`, replace the import

```ts
import {
  stockRequestEnvelopeSchema,
  type ResolvedStockRequest,
  type stockRequestSchema,
  type stockRequestStructureSchema,
} from "../../../stock/contracts/stockRequestSchema/stockRequestSchema";
```

with

```ts
import {
  stockRequestEnvelopeSchema,
  stockRequestSchema,
  type ResolvedStockRequest,
} from "../../../stock/contracts/stockRequestSchema/stockRequestSchema";
```

and replace the docstring and function (from `/**` above `export function makeStockShotSchemaFromRequestSchema(` to the end of the file) with:

```ts
/**
 * The strict `stock` shot: an optional heading over one stock request, whose
 * validation issues are forwarded at their own paths. `shotSchema` lists it
 * among the storyboard scenes.
 */
export const stockShotSchema: StockShotSchema = z.strictObject({
  ...shotBase,
  scene: z.literal("stock"),
  props: stockRequestEnvelopeSchema
    .extend(heading)
    .transform((props, context): StockShotProps => {
      const { title, kicker, ...request } = props;
      const result = stockRequestSchema.safeParse(request);
      if (!result.success) {
        result.error.issues.forEach((issue) => {
          return context.addIssue({ ...issue });
        });
        return z.NEVER;
      }
      return {
        ...result.data,
        ...(title === undefined ? {} : { title }),
        ...(kicker === undefined ? {} : { kicker }),
      };
    }),
});
```

`heading`, `shotBase`, `StockEnvelopeWithHeading`, `StockShotProps` and `StockShotSchema` stay unchanged above it.

- [ ] **Step 6: One shot schema**

In `src/storyboard/schema/shotSchema/shotSchema.ts`, replace the first three imports

```ts
import { z } from "zod";
import {
  continuitySchema,
  continuityStructureSchema,
} from "../../../continuity/continuitySchema/continuitySchema";
import {
  stockRequestSchema,
  stockRequestStructureSchema,
} from "../../../stock/contracts/stockRequestSchema/stockRequestSchema";
```

with

```ts
import { z } from "zod";
import { continuitySchema } from "../../../continuity/continuitySchema/continuitySchema";
```

replace `import { makeStockShotSchemaFromRequestSchema } from "./makeStockShotSchemaFromRequestSchema";` with `import { stockShotSchema } from "./stockShotSchema";`, and replace everything from `const continuityStructureShotSchema = z.strictObject({` to the end of the file with:

```ts
/** The scene discriminator is also the renderer's exhaustive registry. */
export const shotSchema = z.discriminatedUnion("scene", [
  continuityShotSchema,
  avandarShotSchema,
  titleShotSchema,
  graphShotSchema,
  flowchartShotSchema,
  metricShotSchema,
  typographyShotSchema,
  mediaShotSchema,
  tiltedWindowShotSchema,
  brandLockupShotSchema,
  barComparisonShotSchema,
  stockShotSchema,
]);
```

- [ ] **Step 7: Storyboards compose `shotSchema`**

In `storyboardStructureSchema.ts`, replace `import { shotStructureSchema } from "../shotSchema/shotSchema";` with `import { shotSchema } from "../shotSchema/shotSchema";` and `shots: z.array(shotStructureSchema).min(1).max(100),` with `shots: z.array(shotSchema).min(1).max(100),`.

In `src/storyboard/schema/schema.ts`, delete the line `export { shotStructureSchema } from "./shotSchema/shotSchema";`.

- [ ] **Step 8: Delete the re-parse nothing can reach**

In `validateStageShotGeometry.ts`, delete the import `import { parseStockInput } from "../../../../stock/contracts/parseStockInput/parseStockInput";` and the block

```ts
  if (shot.scene === "stock") {
    try {
      parseStockInput({
        preset: shot.props.preset,
        rawInput: shot.props.input,
      });
    } catch (error) {
      issue(
        `${shot.id}: ${error instanceof Error ? error.message : "Invalid stock input"}`,
      );
      return;
    }
  }
```

and replace the function's docstring with:

```ts
/**
 * Validates a shot's stage scene text geometry in the effective theme, when a
 * theme and a validated stage height are supplied.
 */
```

A `superRefine` runs only after the base parse succeeds, so this block only ever re-parsed an input that had already parsed.

- [ ] **Step 9: The generated stock bundle exports one request schema**

In `scripts/stock/buildStockContracts/buildStockContracts.ts`, replace `"stockRequestSchema" | "stockRequestStructureSchema"` with `"stockRequestSchema"`, and the bundle entry string with:

```ts
        'export { STOCK_CATALOG, STOCK_FPS } from "./src/stock/stockEntry"; export { stockRequestSchema } from "./src/stock/contracts/stockRequestSchema/stockRequestSchema";',
```

In `scripts/stock/buildStockContracts/__tests__/buildStockContracts.fixtures.ts`, replace the stub source string with:

```ts
      'import { value } from "../../nested"; export const stockRequestSchema={parse: (input) => ({...input, input: value})};',
```

In `scripts/MotionRequests/MotionRequests.ts`, replace `contracts.stockRequestStructureSchema.parse(` with `contracts.stockRequestSchema.parse(`. In `scripts/showcase/ShowcaseFilms/ShowcaseFilms.ts`, replace `const { STOCK_FPS, stockRequestStructureSchema } = contracts;` with `const { STOCK_FPS, stockRequestSchema } = contracts;` and `...stockRequestStructureSchema.parse({` with `...stockRequestSchema.parse({`. Both call the implementation they called before, under its one name.

- [ ] **Step 10: Delete the temporary twin test**

```bash
git rm -q src/__tests__/schema-twins-agree-on-every-case.integration.test.ts
```

- [ ] **Step 11: The stock motion library doc**

In `docs/stock-motion-library.md`, replace the line

```markdown
reports content failures under `input`. Unknown fields/presets, invalid version
```

with

```markdown
reports each content failure at its own `input.<path>`, the same paths a
storyboard reports. Unknown fields/presets, invalid version
```

- [ ] **Step 12: Run the focused tests (GREEN)**

```bash
node --import tsx --import ./scripts/yaml/registerYaml.ts --test src/stock/contracts/stockRequestSchema/stockRequestSchema.test.ts src/__tests__/storyboard-and-stock-request-schemas-keep-their-accept-sets.integration.test.ts src/__tests__/stock-compositions-and-storyboards-preserve-content.integration.test.ts src/__tests__/explainer-films-cover-authored-motion-stories.integration.test.ts src/scenes/layout/__tests__/themedCaptionGeometry.integration.test.ts scripts/stock/buildStockContracts/__tests__/buildStockContracts.dependencies.test.ts scripts/stock/buildStockContracts/__tests__/buildStockContracts.generations.test.ts scripts/__tests__/showcase-watch-reloads-stock-contracts.integration.test.ts tests/e2e/pipeline/stock-contract-entrypoints-preserve-authored-copy.test.ts scripts/showcase/ShowcaseFilms/__tests__/ShowcaseFilms.test.ts scripts/video/__tests__/themedTextPreflight.integration.test.ts 2>&1 | tee "$EVIDENCE/task3-focused.log" | tail -12
```

Expected: `ℹ fail 0`, test 2 passing.

- [ ] **Step 13: Test 1 did not change**

```bash
git diff --exit-code HEAD -- src/__tests__/storyboard-and-stock-request-schemas-keep-their-accept-sets.integration.test.ts src/__tests__/storyboard-and-stock-request-schemas.fixtures.ts && echo "test 1 unchanged"
rg -n "stockRequestStructureSchema|continuityStructureSchema|shotStructureSchema|structuralBeatSchema|makeStockShotSchemaFromRequestSchema|sharedShotSchemas" src scripts tests docs
```

Expected: `test 1 unchanged`, and the `rg` prints nothing.

- [ ] **Step 14: Per-task checks, then commit**

Run the ground-rule checks on every touched TypeScript file, then:

```bash
git add -A src/stock/contracts/stockRequestSchema src/continuity/continuitySchema/continuitySchema.ts src/storyboard/schema scripts/stock/buildStockContracts scripts/MotionRequests/MotionRequests.ts scripts/showcase/ShowcaseFilms/ShowcaseFilms.ts docs/stock-motion-library.md
git status --short
git commit -m "refactor(ava-video-producer): keep one stock request, continuity and shot schema" -m "A standalone stockRequestSchema parse now reports each bad input field at its own input path, as storyboards already did. Accept and reject sets are unchanged." -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 4: Choose capability guidance from a reason code and the token path (test 3)

help-me-pick: implement L2 (hours=1 cause=known material=familiar stakes=none verified=yes)

High-risk: no

**Files:**
- Create: `src/videoThemeEditor/__tests__/capabilityGuidanceIgnoresWording.integration.test.ts`
- Modify: `src/videoTheme/videoTheme.types.ts`
- Modify: `src/videoTheme/makeResolvedVideoThemeFromLibrary/makeResolvedVideoThemeFromLibrary.ts`
- Modify: `src/videoThemeEditor/FontFitStatus/capabilityIssues/capabilityIssueGuidance.ts`
- Modify: `docs/video-theme.md`

- [ ] **Step 1: Write test 3**

`src/videoThemeEditor/__tests__/capabilityGuidanceIgnoresWording.integration.test.ts`:

```ts
/*
 * The editor picks capability guidance and one-click fixes from each issue's
 * reason code and token path. Rewording every resolver message leaves the
 * headline, the how-to-fix line and the offered fixes unchanged, for
 * capability issues and for broken weight values alike.
 */
import assert from "node:assert/strict";
import test from "node:test";
import { prop } from "@avandar/utils";
import { makeVideoThemeLibraryFromDocuments } from "../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { DraftThemeResolution } from "../DraftThemeResolution/DraftThemeResolution";
import {
  createProposedCapabilityFixesFromIssues,
  formatCapabilityDiagnostic,
} from "../FontFitStatus/capabilityIssues/capabilityIssueGuidance";
import {
  EMPTY_THEME_DRAFT,
  ThemeDrafts,
  type ThemeDraft,
} from "../ThemeDrafts/ThemeDrafts";
import type { VideoThemeIssue } from "../../videoTheme/videoTheme.types";

const LIBRARY = makeVideoThemeLibraryFromDocuments([]);
const THEME_SCOPE = { kind: "theme" } as const;
const UNMEASURED_FONT_HEADLINE = "This font cannot be used for motion graphics";
const WEIGHT_HEADLINE = "This font does not support the chosen weight";
const WEIGHT_FIX_IDS = [
  "capability-weight-regular",
  "capability-weight-semibold",
  "capability-weight-bold",
];

type GuidanceCase = Readonly<{
  name: string;
  themeId: string;
  draft: ThemeDraft;
  headline: string;
  fixIds: readonly string[];
}>;

type Guidance = Readonly<{
  diagnostics: ReadonlyArray<
    Readonly<{ headline: string; howToFix: string; why?: string }>
  >;
  fixes: ReadonlyArray<Readonly<{ id: string; title: string }>>;
}>;

function _setTokens(
  entries: ReadonlyArray<readonly [string, unknown]>,
): ThemeDraft {
  return entries.reduce<ThemeDraft>((draft, [tokenPath, value]) => {
    return ThemeDrafts.setTokenInDraft({
      draft,
      scope: THEME_SCOPE,
      tokenPath,
      value,
    });
  }, EMPTY_THEME_DRAFT);
}

function _makeLabelRole(weight: unknown): Readonly<Record<string, unknown>> {
  return {
    family: "$atomic.fontFamily.primary",
    size: "$fontSizes.xl",
    weight,
    color: "$color.text",
  };
}

const CASES: readonly GuidanceCase[] = [
  {
    name: "a stage-only font on graphic roles keeps its font guidance and font fixes",
    themeId: "avandar",
    draft: _setTokens([["atomic.fontFamily.arial", "figtree"]]),
    headline: UNMEASURED_FONT_HEADLINE,
    fixIds: [
      "capability-font-figtreeStudio",
      "capability-font-inter",
      "capability-font-arial",
    ],
  },
  {
    name: "an unsupported curated weight keeps its weight guidance and weight fixes",
    themeId: "figtree-studio",
    draft: _setTokens([
      ["atomic.fontWeight.unsupported", 900],
      ["text.graphic.label", _makeLabelRole("$atomic.fontWeight.unsupported")],
    ]),
    headline: WEIGHT_HEADLINE,
    fixIds: WEIGHT_FIX_IDS,
  },
  {
    name: "a weight that resolves to a font name keeps the weight guidance and weight fixes",
    themeId: "figtree-studio",
    draft: _setTokens([
      ["text.graphic.label", _makeLabelRole("$atomic.fontFamily.primary")],
    ]),
    headline: WEIGHT_HEADLINE,
    fixIds: WEIGHT_FIX_IDS,
  },
  {
    name: "a weight that points at no token keeps the weight guidance and weight fixes",
    themeId: "figtree-studio",
    draft: _setTokens([
      ["text.graphic.label", _makeLabelRole("$atomic.fontWeight.missing")],
    ]),
    headline: WEIGHT_HEADLINE,
    fixIds: WEIGHT_FIX_IDS,
  },
  {
    name: "a weight that references itself keeps the weight guidance and weight fixes",
    themeId: "figtree-studio",
    draft: _setTokens([
      ["text.graphic.label", _makeLabelRole("$text.graphic.label.weight")],
    ]),
    headline: WEIGHT_HEADLINE,
    fixIds: WEIGHT_FIX_IDS,
  },
  {
    name: "a non-numeric atomic weight gets the weight guidance and no fixes",
    themeId: "figtree-studio",
    draft: _setTokens([["atomic.fontWeight.regular", "heavy"]]),
    headline: WEIGHT_HEADLINE,
    fixIds: [],
  },
];

function _getGuidance(
  options: Readonly<{
    themeId: string;
    draft: ThemeDraft;
    issues: readonly VideoThemeIssue[];
  }>,
): Guidance {
  const { themeId, draft, issues } = options;
  return {
    diagnostics: issues.map((issue) => {
      const { headline, why, howToFix } = formatCapabilityDiagnostic(issue);
      // Only the unmeasured-font copy has a fixed `why`; the others show the
      // resolver's message as their detail line.
      return headline === UNMEASURED_FONT_HEADLINE
        ? { headline, why, howToFix }
        : { headline, howToFix };
    }),
    fixes: createProposedCapabilityFixesFromIssues({
      library: LIBRARY,
      themeId,
      draft,
      scope: THEME_SCOPE,
      issues,
    }).map((fix) => {
      return { id: fix.id, title: fix.title };
    }),
  };
}

function _rewordIssues(issues: readonly VideoThemeIssue[]): VideoThemeIssue[] {
  return issues.map((issue, index) => {
    return { ...issue, message: `Reworded resolver message ${index + 1}` };
  });
}

CASES.forEach((guidanceCase) => {
  test(`${guidanceCase.name} when every message is reworded`, () => {
    const { themeId, draft } = guidanceCase;
    const resolved = DraftThemeResolution.makeDraftThemeResultFromDraft({
      library: LIBRARY,
      themeId,
      draft,
      scope: THEME_SCOPE,
    });
    assert.equal(resolved.ok, false);
    if (resolved.ok) {
      return;
    }
    const original = _getGuidance({ themeId, draft, issues: resolved.issues });
    assert.deepEqual(
      new Set(original.diagnostics.map(prop("headline"))),
      new Set([guidanceCase.headline]),
    );
    assert.deepEqual(original.fixes.map(prop("id")), guidanceCase.fixIds);
    assert.deepEqual(
      _getGuidance({ themeId, draft, issues: _rewordIssues(resolved.issues) }),
      original,
    );
  });
});
```

Under open decision O1 option (b), the sixth case's `headline` becomes `"A font or theme setting cannot be used here"` (add a `GENERIC_HEADLINE` constant) and its name becomes "a non-numeric atomic weight keeps the generic guidance and no fixes".

- [ ] **Step 2: Run it and see it fail (RED)**

```bash
node --import tsx --import ./scripts/yaml/registerYaml.ts --test src/videoThemeEditor/__tests__/capabilityGuidanceIgnoresWording.integration.test.ts 2>&1 | tee "$EVIDENCE/task4-test3-red.log" | tail -30
```

Expected: `ℹ fail 6`. Cases 1 to 5 fail on the last `deepEqual` (reworded issues fall to "A font or theme setting cannot be used here"); case 6 fails on the headline set (today's headline is the generic one). Under O1 (b), case 6 passes and the count is `ℹ fail 5`.

- [ ] **Step 3: The reason type**

In `src/videoTheme/videoTheme.types.ts`, replace

```ts
/** Where a theme problem is, by token path, and what it is. */
export type VideoThemeIssue = Readonly<{ path: string; message: string }>;
```

with

```ts
/**
 * Why a theme cannot draw a text role. The editor picks its capability
 * guidance and one-click fixes from it, never from the message wording.
 */
export type VideoThemeIssueReason =
  | "unmeasured-graphic-font"
  | "unsupported-curated-style";

/** Where a theme problem is, by token path, and what it is. */
export type VideoThemeIssue = Readonly<{
  path: string;
  message: string;
  /** Set on capability issues, the two kinds a role's font can fail on. */
  reason?: VideoThemeIssueReason;
}>;
```

- [ ] **Step 4: The resolver sets the reason**

In `_getRoleIssues` of `makeResolvedVideoThemeFromLibrary.ts`, the measured-glyph issue becomes

```ts
    return [
      {
        path,
        message: `Graphic text needs a font with measured glyph widths, such as Arial or Courier New. ${font.label} has none.`,
        reason: "unmeasured-graphic-font",
      },
    ];
```

and each mapped curated issue becomes

```ts
    return {
      path,
      message: `${font.label}: ${issue.reason} (${issue.field ?? "font"}). Select a normal instance at weight ${weights.join(", ")} and normal or admitted tabular figures.`,
      reason: "unsupported-curated-style",
    };
```

Messages do not change. No other issue creator changes.

- [ ] **Step 5: One classifier in the editor**

In `capabilityIssueGuidance.ts`, add after `SUPPORTED_WEIGHT_REPLACEMENTS`:

```ts
type CapabilityKind = "unmeasured-font" | "weight" | "other";

/**
 * Sorts an issue by its reason code, then by whether its token path names a
 * weight field, so rewording a resolver message never changes the guidance
 * or the one-click fixes.
 */
function _getCapabilityKind(issue: Readonly<VideoThemeIssue>): CapabilityKind {
  if (issue.reason === "unmeasured-graphic-font") {
    return "unmeasured-font";
  }
  if (
    issue.reason === "unsupported-curated-style" ||
    issue.path.endsWith(".weight") ||
    issue.path.startsWith("atomic.fontWeight.")
  ) {
    return "weight";
  }
  return "other";
}
```

Under O1 (b), delete the line `issue.path.startsWith("atomic.fontWeight.")` (and the `||` before it).

In `formatCapabilityDiagnostic`, replace the docstring and the two conditions so the function reads:

```ts
/**
 * Translates a theme capability error into plain what/why/how-to-fix copy,
 * chosen by the issue's reason code and token path.
 */
export function formatCapabilityDiagnostic(
  issue: Readonly<VideoThemeIssue>,
): CapabilityDiagnostic {
  const kind = _getCapabilityKind(issue);
  if (kind === "unmeasured-font") {
    return {
      headline: "This font cannot be used for motion graphics",
      why: "Stage-only fonts do not have measured character widths, so motion graphics cannot place text safely.",
      howToFix:
        "Switch to a measured font (such as Figtree Studio, Inter, or Arial) using one of the fixes below.",
    };
  }
  if (kind === "weight") {
    return {
      headline: "This font does not support the chosen weight",
      why: issue.message,
      howToFix:
        "Switch to a supported weight (400, 500, 600, or 700) or pick another font below.",
    };
  }
  return {
    headline: "A font or theme setting cannot be used here",
    why: issue.message,
    howToFix:
      "Adjust the highlighted setting in Design tokens or apply a suggested fix below.",
  };
}
```

In `createProposedCapabilityFixesFromIssues`, replace

```ts
  const isWeightError = issues.some((issue) => {
    return /weight/i.test(issue.message);
  });
```

with

```ts
  const isWeightError = issues.some((issue) => {
    return _getCapabilityKind(issue) === "weight";
  });
```

The `/mono|courier|code/i` test in `_buildFontCapabilityCandidates` reads token paths and stays.

- [ ] **Step 6: The theme doc**

In `docs/video-theme.md`, section "Author diagnostics and export gating", append to the end of the paragraph (after "`fontsReady: true`."):

```markdown
 Capability issues carry a `reason` (`unmeasured-graphic-font` or `unsupported-curated-style`). The editor picks its capability guidance and one-click fixes from that reason and the issue's token path, never from the message wording.
```

(One space before "Capability", same line, so the paragraph stays one line.)

- [ ] **Step 7: Run the focused tests (GREEN)**

```bash
node --import tsx --import ./scripts/yaml/registerYaml.ts --test src/videoThemeEditor/__tests__/capabilityGuidanceIgnoresWording.integration.test.ts src/videoThemeEditor/__tests__/proposedFitFixes.integration.test.ts src/videoThemeEditor/__tests__/fontPickerAndMessages.integration.test.ts src/videoThemeEditor/__tests__/fontFitStatus.integration.test.ts src/videoTheme/makeResolvedVideoThemeFromLibrary/makeResolvedVideoThemeFromLibrary.test.ts src/videoThemeEditor/DraftThemeResolution/DraftThemeResolution.test.ts src/videoThemeEditor/TokenRows/__tests__/TokenRows.contracts.test.ts src/videoThemeEditor/TokenRows/__tests__/TokenRows.settings.test.ts src/showcase/FilmThemeMessages/__tests__/FilmThemeMessages.contracts.test.ts src/showcase/FilmThemeMessages/__tests__/FilmThemeMessages.settings.test.ts 2>&1 | tee "$EVIDENCE/task4-focused.log" | tail -12
rg -n "issue\.message\)" src/videoThemeEditor/FontFitStatus/capabilityIssues/capabilityIssueGuidance.ts
```

Expected: `ℹ fail 0`; the `rg` prints nothing (no branch reads the message). `FilmThemeMessages` bounds issues to `{ path, message }` before its strict acknowledgement schema, so the new field never reaches it.

- [ ] **Step 8: Per-task checks, then commit**

Run the ground-rule checks on the four TypeScript files, then:

```bash
git add src/videoTheme/videoTheme.types.ts src/videoTheme/makeResolvedVideoThemeFromLibrary/makeResolvedVideoThemeFromLibrary.ts src/videoThemeEditor/FontFitStatus/capabilityIssues/capabilityIssueGuidance.ts src/videoThemeEditor/__tests__/capabilityGuidanceIgnoresWording.integration.test.ts docs/video-theme.md
git commit -m "refactor(ava-video-producer): choose capability guidance from a reason code and token path" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 5: Re-check every built-in example on each catalog pass (test 4)

help-me-pick: implement L2 (hours=1.25 cause=known material=familiar stakes=none verified=yes)

High-risk: no

**Files:**
- Create: `src/videoThemeEditor/__tests__/catalogReportRechecksEveryExample.integration.test.tsx`
- Create: `src/videoThemeEditor/catalogFitReport/selectChangedStockContracts.ts`
- Modify: `src/videoThemeEditor/catalogFitReport/useCatalogFitReport.ts`, `useCatalogProposedFitFixes.ts`
- Delete: `src/videoThemeEditor/catalogFitReport/catalogIncrementalHelpers.ts`, `src/videoThemeEditor/__tests__/incrementalCatalogSnapshot.integration.test.ts`

- [ ] **Step 1: Write test 4**

`src/videoThemeEditor/__tests__/catalogReportRechecksEveryExample.integration.test.tsx`:

```tsx
/*
 * The background catalog report re-checks every built-in example after each
 * draft edit, whether the edit is theme-wide or scoped to one item. Only the
 * worker runner is replaced: it records the examples each pass starts with
 * and reports them all checked, so fixtures, drafts and theme resolution are
 * real.
 */
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";
import { JSDOM } from "jsdom";
import { act, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { stockContracts } from "../../stock/registry/stockContracts";
import { makeVideoThemeLibraryFromDocuments } from "../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import {
  EMPTY_THEME_DRAFT,
  ThemeDrafts,
  type ThemeDraft,
  type ThemeEditScope,
} from "../ThemeDrafts/ThemeDrafts";

const globals = globalThis as typeof globalThis & {
  catalogPassStarts?: string[][];
};

/** Records each pass's example ids and reports the pass complete at once. */
const RECORDING_RUNNER_SOURCE = `
  export function createCatalogWorkerRunner() {
    return {
      cancel() {},
      getSnapshot() { return undefined; },
      getPendingJobCount() { return 0; },
      start({ revision, fixtures }) {
        globalThis.catalogPassStarts.push(fixtures.map((fixture) => fixture.id));
        return { revision, total: fixtures.length, checked: fixtures.length,
          pending: 0, failed: 0, failedIds: [], failedExamples: [],
          isComplete: true };
      },
    };
  }`;

const hooks = registerHooks({
  load(url, context, nextLoad) {
    return url.includes("/createCatalogWorkerRunner.")
      ? {
          format: "module",
          shortCircuit: true,
          source: RECORDING_RUNNER_SOURCE,
        }
      : nextLoad(url, context);
  },
});

test.after(() => {
  return hooks.deregister();
});

const { useCatalogFitReport } =
  await import("../catalogFitReport/useCatalogFitReport");

const LIBRARY = makeVideoThemeLibraryFromDocuments([]);
const MINT_ACCENT = "$atomic.swatch.mint";

// The first pass already runs on an edited draft, so the edit under test
// keeps the built-in theme's draft flag in the revision unchanged.
const FIRST_DRAFT: ThemeDraft = ThemeDrafts.setTokenInDraft({
  draft: EMPTY_THEME_DRAFT,
  scope: { kind: "item", itemId: "network-graph" },
  tokenPath: "color.accent",
  value: MINT_ACCENT,
});

function CatalogReportProbe(
  props: Readonly<{ draft: ThemeDraft }>,
): ReactNode {
  useCatalogFitReport({
    library: LIBRARY,
    themeId: "classic",
    draft: props.draft,
    hasCapabilityIssues: false,
  });
  return null;
}

async function _waitPastDebounce(): Promise<void> {
  await act(async () => {
    await new Promise((resolve) => {
      return setTimeout(resolve, 300);
    });
  });
}

/**
 * Renders the report for the first draft, applies one accent edit in `scope`,
 * and returns the example ids of every pass the runner started.
 */
async function _recordPassesAcrossEdit(
  scope: ThemeEditScope,
): Promise<string[][]> {
  const dom = new JSDOM("<div id=root></div>");
  const previousWindow = globalThis.window;
  const previousDocument = globalThis.document;
  Object.assign(globalThis, {
    window: dom.window,
    document: dom.window.document,
    IS_REACT_ACT_ENVIRONMENT: true,
  });
  const passStarts: string[][] = [];
  globals.catalogPassStarts = passStarts;
  const container = dom.window.document.getElementById("root");
  assert.ok(container);
  const root = createRoot(container);
  try {
    await act(async () => {
      root.render(<CatalogReportProbe draft={FIRST_DRAFT} />);
    });
    await _waitPastDebounce();
    const edited = ThemeDrafts.setTokenInDraft({
      draft: FIRST_DRAFT,
      scope,
      tokenPath: "color.accent",
      value: MINT_ACCENT,
    });
    await act(async () => {
      root.render(<CatalogReportProbe draft={edited} />);
    });
    await _waitPastDebounce();
    return passStarts;
  } finally {
    await act(async () => {
      return root.unmount();
    });
    Object.assign(globalThis, {
      window: previousWindow,
      document: previousDocument,
      IS_REACT_ACT_ENVIRONMENT: undefined,
    });
    delete globals.catalogPassStarts;
    dom.window.close();
  }
}

function _assertEveryExampleRechecked(passes: readonly string[][]): void {
  assert.equal(passes.length, 2);
  assert.deepEqual(passes[1], passes[0]);
  assert.deepEqual(
    new Set(
      passes[1]?.map((id) => {
        return id.split(":")[0];
      }),
    ),
    new Set(Object.keys(stockContracts)),
  );
}

test("an item override edit re-checks every built-in example", async () => {
  _assertEveryExampleRechecked(
    await _recordPassesAcrossEdit({ kind: "item", itemId: "decision-fork" }),
  );
});

test("a theme-scope edit re-checks every built-in example", async () => {
  _assertEveryExampleRechecked(
    await _recordPassesAcrossEdit({ kind: "theme" }),
  );
});
```

The hook must be imported after `registerHooks`, so it is a top-level `await import`; static imports above it do not load the runner module.

- [ ] **Step 2: Run it and see the item test fail (RED)**

```bash
node --import tsx --import ./scripts/yaml/registerYaml.ts --test src/videoThemeEditor/__tests__/catalogReportRechecksEveryExample.integration.test.tsx 2>&1 | tee "$EVIDENCE/task5-test4-red.log" | tail -25
```

Expected: `ℹ pass 1`, `ℹ fail 1`. The item test fails on `assert.equal(passes.length, 2)` with actual `1`: Node has no `Worker`, so the single-item branch merged a `decision-fork` result without starting a pass. The theme-scope test passes.

- [ ] **Step 3: Move `selectChangedStockContracts` to its own module**

`src/videoThemeEditor/catalogFitReport/selectChangedStockContracts.ts`:

```ts
import { stockContracts } from "../../stock/registry/stockContracts";

type StockPresetKey = keyof typeof stockContracts;
type PartialStockContracts = Partial<
  Record<StockPresetKey, (typeof stockContracts)[StockPresetKey]>
>;

/**
 * Picks the stock contracts for `itemIds`, or `undefined` when the list is
 * empty or names anything that is not a stock preset. Used by
 * `useCatalogProposedFitFixes` to rebuild only the failing presets' examples
 * when it verifies proposed fixes.
 */
export function selectChangedStockContracts(
  itemIds: readonly string[],
): Readonly<PartialStockContracts> | undefined {
  if (itemIds.length === 0) {
    return undefined;
  }
  const areAllStockPresets = itemIds.every((itemId) => {
    return itemId in stockContracts;
  });
  if (!areAllStockPresets) {
    return undefined;
  }
  return itemIds.reduce<PartialStockContracts>((selected, itemId) => {
    const presetKey = itemId as StockPresetKey;
    selected[presetKey] = stockContracts[presetKey];
    return selected;
  }, {});
}
```

In `useCatalogProposedFitFixes.ts`, replace `import { selectChangedStockContracts } from "./catalogIncrementalHelpers";` with `import { selectChangedStockContracts } from "./selectChangedStockContracts";`.

- [ ] **Step 4: Rewrite the hook**

Replace the whole of `src/videoThemeEditor/catalogFitReport/useCatalogFitReport.ts` with:

```ts
import { startTransition, useEffect, useMemo, useRef, useState } from "react";
import { DraftThemeResolution } from "../DraftThemeResolution/DraftThemeResolution";
import { isBuiltInThemeDraft } from "../isBuiltInThemeDraft/isBuiltInThemeDraft";
import { createCatalogWorkerRunner } from "./createCatalogWorkerRunner/createCatalogWorkerRunner";
import { makeCatalogFitFixturesFromContracts } from "./makeCatalogFitFixturesFromContracts";
import type { VideoThemeLibrary } from "../../videoTheme/videoTheme.types";
import type { ThemeDraft } from "../ThemeDrafts/ThemeDrafts";
import type {
  CatalogFitRunner,
  CatalogFitSnapshot,
} from "./catalogFitReport.types";

type CatalogFitReportOptions = {
  library: VideoThemeLibrary;
  themeId: string;
  draft: ThemeDraft;
  hasCapabilityIssues: boolean;
};

type ScheduleCatalogCheckOptions = {
  runner: CatalogFitRunner;
  revision: string;
  library: VideoThemeLibrary;
  themeId: string;
  draft: ThemeDraft;
  setSnapshot: (snapshot: CatalogFitSnapshot) => void;
};

const CATALOG_CHECK_DEBOUNCE_MS = 250;

const IDLE_SNAPSHOT: CatalogFitSnapshot = {
  revision: "",
  total: 0,
  checked: 0,
  pending: 0,
  failed: 0,
  failedIds: [],
  failedExamples: [],
  isComplete: true,
};

/**
 * The revision a pass is keyed by: the theme, its resolved hash, whether it is
 * an edited built-in theme, and every item override. Undefined when the draft
 * has capability issues or does not resolve, so no pass starts.
 */
function _buildRevision(
  options: Readonly<CatalogFitReportOptions>,
): string | undefined {
  if (options.hasCapabilityIssues) {
    return undefined;
  }
  const result = DraftThemeResolution.makeDraftThemeResultFromDraft({
    library: options.library,
    themeId: options.themeId,
    draft: options.draft,
    scope: { kind: "theme" },
  });
  if (!result.ok) {
    return undefined;
  }
  const isBuiltInDraft = isBuiltInThemeDraft({
    themeId: options.themeId,
    draft: options.draft,
  });
  const overridesPayload = Object.keys(options.draft.overrides)
    .sort()
    .map((itemId) => {
      return [itemId, options.draft.overrides[itemId]];
    });
  return `${options.themeId}:${result.theme.hash}:${isBuiltInDraft ? "1" : "0"}:${JSON.stringify(overridesPayload)}`;
}

/** Creates the runner the hook keeps in a ref; every update goes to state. */
function _createSnapshotRunner(
  setSnapshot: (snapshot: CatalogFitSnapshot) => void,
): CatalogFitRunner {
  return createCatalogWorkerRunner({
    chunkSize: 3,
    onUpdate: (updated) => {
      startTransition(() => {
        setSnapshot({ ...updated });
      });
    },
  });
}

/**
 * Starts one pass over every built-in example after the debounce delay.
 * Returns the cleanup that cancels the pending pass and stops the runner.
 */
function _scheduleCatalogCheckPass(
  options: Readonly<ScheduleCatalogCheckOptions>,
): () => void {
  const { runner, revision, library, themeId, draft, setSnapshot } = options;
  const timerId = window.setTimeout(() => {
    const initialSnapshot = runner.start({
      revision,
      fixtures: makeCatalogFitFixturesFromContracts({
        library,
        themeId,
        draft,
        revision,
        excludeLegacyScriptStressFixtures: true,
      }),
    });
    startTransition(() => {
      setSnapshot(initialSnapshot);
    });
  }, CATALOG_CHECK_DEBOUNCE_MS);
  return () => {
    window.clearTimeout(timerId);
    runner.cancel();
  };
}

/**
 * Runs debounced background text-fit checks of every built-in example under
 * the draft's effective overrides, restarted from scratch on each change.
 * `MotionWorkspace` reads it for the Atlas catalog summary and error list.
 */
export function useCatalogFitReport(
  options: Readonly<CatalogFitReportOptions>,
): CatalogFitSnapshot {
  const { library, themeId, draft, hasCapabilityIssues } = options;
  const revision = useMemo(() => {
    return _buildRevision({ library, themeId, draft, hasCapabilityIssues });
  }, [library, themeId, draft, hasCapabilityIssues]);
  const [snapshot, setSnapshot] = useState<CatalogFitSnapshot>(IDLE_SNAPSHOT);
  const runnerRef = useRef<CatalogFitRunner | undefined>(undefined);
  useEffect(
    function runCatalogFitChecks() {
      runnerRef.current ??= _createSnapshotRunner(setSnapshot);
      const runner = runnerRef.current;
      runner.cancel();
      if (revision === undefined) {
        return;
      }
      return _scheduleCatalogCheckPass({
        runner,
        revision,
        library,
        themeId,
        draft,
        setSnapshot,
      });
    },
    [revision, library, themeId, draft],
  );
  return revision !== undefined && snapshot.revision === revision
    ? snapshot
    : IDLE_SNAPSHOT;
}
```

The revision string is byte-identical to the previous `${themeBaseKey}:${JSON.stringify(overridesPayload)}` (P9). The `requestIdleCallback` branch of `createCatalogFitRunner.ts` and the main-thread fallback of `createCatalogWorkerRunner.ts` stay (M4-D3).

- [ ] **Step 5: Delete the single-item path's helpers and test**

```bash
git rm -q src/videoThemeEditor/catalogFitReport/catalogIncrementalHelpers.ts src/videoThemeEditor/__tests__/incrementalCatalogSnapshot.integration.test.ts
rg -n "catalogIncrementalHelpers|buildIncrementalCatalogSnapshot|getChangedOverrideItemIds|_tryIncrementalSnapshot|completedRef|activeRunMetaRef|themeBaseKey|CompletedCatalogRun|ActiveRunMeta" src scripts tests docs
```

Expected: the `rg` prints nothing.

- [ ] **Step 6: Run the focused tests (GREEN)**

```bash
node --import tsx --import ./scripts/yaml/registerYaml.ts --test src/videoThemeEditor/__tests__/catalogReportRechecksEveryExample.integration.test.tsx src/gallery/MotionGallery/__tests__/catalogProgressIsolation.integration.test.tsx src/gallery/MotionGallery/__tests__/openingFailedMotionExamples.integration.test.tsx src/videoThemeEditor/__tests__/applyingVerifiedCatalogFix.integration.test.tsx src/videoThemeEditor/__tests__/backgroundCatalogReport.integration.test.ts src/videoThemeEditor/__tests__/fontFitRegressions.integration.test.ts src/videoThemeEditor/catalogFitReport/__tests__/catalogRevisionCache.integration.test.ts 2>&1 | tee "$EVIDENCE/task5-focused.log" | tail -12
```

Expected: `ℹ fail 0`, both test 4 cases passing.

- [ ] **Step 7: Per-task checks, then commit**

Run the ground-rule checks on the four TypeScript files, then:

```bash
git add -A src/videoThemeEditor/catalogFitReport src/videoThemeEditor/__tests__/catalogReportRechecksEveryExample.integration.test.tsx
git status --short
git commit -m "refactor(ava-video-producer): re-check every built-in example on each catalog pass" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 6: Checkpoint A: full suite, type check and strict lint

help-me-pick: agents-following-long-procedures L1 (hours=0.5 cause=known material=familiar stakes=none verified=yes)

High-risk: no

**Files:** none unless a check fails.

- [ ] **Step 1: Full producer suite (alone, about 15 to 18 minutes)**

```bash
pnpm test > "$EVIDENCE/checkpoint-a-suite.log" 2>&1; echo "exit=$?"; grep -E "ℹ (tests|pass|fail|cancelled|skipped|todo) " "$EVIDENCE/checkpoint-a-suite.log"
```

Run it in the background if the shell limit is shorter, and wait. Expected: `exit=0`, `ℹ fail 0`. A timing-sensitive failure is rerun alone with the focused command; report both results.

- [ ] **Step 2: Type check and strict lint (repository root)**

```bash
cd /Users/pablo/src/worktrees/avandar/feat/fs-m4-unreached-code && pnpm type-check:video-producer > "$EVIDENCE/checkpoint-a-typecheck.log" 2>&1; echo "typecheck exit=$?"
cd /Users/pablo/src/worktrees/avandar/feat/fs-m4-unreached-code && pnpm lint > "$EVIDENCE/checkpoint-a-lint.log" 2>&1; echo "lint exit=$?"; tail -15 "$EVIDENCE/checkpoint-a-lint.log"
```

Run them one after the other. Expected: both `exit=0`; oxlint reports 0 errors with unused disable directives as errors and stylelint passes. The trailing react-doctor step is advisory.

- [ ] **Step 3: If a check forced a change**

Fix it in its own commit, rerun the failing check, and report the failure, the fix and the rerun.

---

### Task 7: Delete the fitted-size ladder and the multi-style envelope

help-me-pick: implement L1 (hours=0.3 cause=known material=familiar stakes=none verified=yes)

High-risk: no

**Files:**
- Delete: `src/textMetrics/getFittedTextLayoutFromText.ts`, `src/textMetrics/getTextEnvelopeFromStyles.ts`, `src/textMetrics/__tests__/textLayoutFittingAndEnvelopes.integration.test.ts`
- Modify: `src/textMetrics/textMetrics.types.ts`, `src/textMetrics/textMetrics.constants.ts`

- [ ] **Step 1: Confirm nothing else imports them**

```bash
rg -n "getFittedTextLayoutFromText|getTextEnvelopeFromStyles|\bTextEnvelope\b|TEXT_METRICS_LIMITS\.(sizes|styles)" src scripts tests
```

Expected: hits only in the two modules, their test file and `textMetrics.types.ts`.

- [ ] **Step 2: Delete**

```bash
git rm -q src/textMetrics/getFittedTextLayoutFromText.ts src/textMetrics/getTextEnvelopeFromStyles.ts src/textMetrics/__tests__/textLayoutFittingAndEnvelopes.integration.test.ts
```

In `src/textMetrics/textMetrics.types.ts`, delete the last block of the file (and the blank line above it):

```ts
/**
 * Advisory envelope across precisely the supplied styles, including failures.
 */
export type TextEnvelope = {
  /** False means one or more styles lack reliable complete geometry. */
  complete: boolean;
  bounds: TextBounds;
  width: number;
  height: number;
  maxLines: number;
  layouts: Array<{ styleIndex: number; layout: TextLayout }>;
  failures: Array<{ styleIndex: number; issues: TextIssue[] }>;
};
```

In `src/textMetrics/textMetrics.constants.ts`, delete the two lines `  sizes: 256,` and `  styles: 256,` from `TEXT_METRICS_LIMITS`. `TextIssue.knownBounds` stays: `getTextLayoutFromText.ts` reads it.

- [ ] **Step 3: Run the remaining text metrics tests**

```bash
node --import tsx --import ./scripts/yaml/registerYaml.ts --test src/textMetrics/__tests__/textLayoutWrapping.integration.test.ts src/textMetrics/__tests__/textRunMetricsAndCaching.integration.test.ts src/textMetrics/__tests__/textRunValidationAndFallbacks.integration.test.ts src/textMetrics/__tests__/textTransform.integration.test.ts src/textMetrics/__tests__/fontManifestDigests.integration.test.ts 2>&1 | tail -8
```

Expected: `ℹ fail 0`.

- [ ] **Step 4: Per-task checks, then commit**

Run `pnpm type-check:video-producer` (repository root) and the lint and format checks on the two edited files, then:

```bash
git add -A src/textMetrics
git commit -m "refactor(ava-video-producer): delete the unused fitted-size ladder and style envelope" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 8: Remove the storyboard caption overrides no caller sets

help-me-pick: implement L1 (hours=0.75 cause=known material=familiar stakes=none verified=yes)

High-risk: no

**Files:** the design 5 rows of the Files table.

Every override is undefined today, so reservation and drawing already used the theme alone; the caption band of every storyboard is unchanged.

- [ ] **Step 1: Validation types and schema entry points**

`validateStoryboard/storyboardValidation.types.ts`: delete the `StoryboardCaptionOptions` type and its docstring, and replace the options type with:

```ts
/** The scoped theme threaded into storyboard validators. */
export type StoryboardValidationOptions = {
  theme?: Readonly<ResolvedVideoTheme>;
  themeSource?: VideoThemeSource;
};
```

`storyboardSchema/storyboardSchema.ts`: replace the three docstrings and the trailing type re-export:

```ts
/**
 * Builds a storyboard validator bound to an effective resolved theme, or
 * Classic validation when options are omitted.
 */
```

```ts
/** Parses and validates a storyboard in its effective theme. */
```

```ts
/** Safely validates a storyboard in its effective theme. */
```

```ts
export type { StoryboardValidationOptions } from "./validateStoryboard/storyboardValidation.types";
```

`src/storyboard/schema/schema.ts`: delete `  StoryboardCaptionOptions,` from the `export type { ... } from "./storyboardSchema/storyboardSchema";` list.

- [ ] **Step 2: The validators**

`getSafeSceneHeight.ts` becomes:

```ts
import { CaptionLayout } from "../../../../scenes/layout/CaptionLayout";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type { StoryboardPlan } from "./storyboardValidation.types";

type SafeSceneHeightOptions = {
  plan: Readonly<StoryboardPlan>;
  theme?: Readonly<ResolvedVideoTheme>;
};

/** Computes plan-level safe scene height after reserving the caption band. */
export function getSafeSceneHeight({
  plan,
  theme,
}: Readonly<SafeSceneHeightOptions>): number | undefined {
  if (!plan.captions) {
    return plan.height;
  }
  try {
    return (
      plan.height -
      CaptionLayout.captionBand({
        cues: plan.narration,
        width: plan.width,
        height: plan.height,
        theme,
      })
    );
  } catch {
    return undefined;
  }
}
```

`validateStoryboard.ts`: in `_validateAllShots`, delete `      captionOptions: options?.captionOptions,` from the `validateStoryboardShot` call. In `validateStoryboard`, the two calls become:

```ts
  const sceneHeight = getSafeSceneHeight({ plan, theme: planTheme });
  _checkUniquePlanIds({ plan, issue });
  validateStoryboardDimensions({ plan, issue, theme: planTheme });
```

`validateStoryboardShot.ts`: delete `  StoryboardCaptionOptions,` from the type import and `  captionOptions?: StoryboardCaptionOptions;` from `ShotValidationOptions`; delete `  captionOptions,` from both destructurings; the shared object becomes `const shared = { plan, issue, theme, sceneHeight };` and the call becomes `_checkScene({ plan, shot, issue, theme, sceneHeight });`.

`validateStoryboardDimensions.ts`: delete `  StoryboardCaptionOptions,` from the type import, `  captionOptions?: StoryboardCaptionOptions;` from the options type, `  captionOptions,` from both destructurings and `      ...captionOptions,` from the `captionBand` call; the call site becomes `_checkCaptionBandSpace({ plan, issue, theme });`.

`validateAvandarShot.ts` and `validateContinuityShot.ts`: delete `  StoryboardCaptionOptions,` from the type import, `  captionOptions?: StoryboardCaptionOptions;` from the options type and `  captionOptions,` from the destructuring; the height line becomes:

```ts
  const stageHeight = sceneHeight ?? getSafeSceneHeight({ plan, theme });
```

- [ ] **Step 3: Text fit and the `validate` command**

`src/showcase/textFit/filmTextFit.types.ts`: delete the import `import type { StoryboardCaptionOptions } from "../../storyboard/schema/storyboardSchema/storyboardSchema";` and `  captionOptions?: StoryboardCaptionOptions;` from `StoryboardTextFitOptions`.

`src/showcase/textFit/evaluateCaptionsTextFit.ts`: delete the same import, `  captionOptions?: StoryboardCaptionOptions;` from `EvaluateCaptionsOptions`, and `captionOptions` from the destructuring (`const { plan, planTheme, item, showCaptions } = options;`); the effective caption becomes:

```ts
  const effectiveCaption = CaptionLayout.getCaptionOptionsFromTheme({
    theme: planTheme,
  });
```

`src/showcase/textFit/getStoryboardTextFitReport.ts`: delete `    captionOptions,` from the destructuring and from the `evaluateCaptionsTextFit` call.

`scripts/video/validate.ts`: the import becomes `import { makeStoryboardSchemaFromOptions } from "../../src/storyboard/schema/storyboardSchema/storyboardSchema";`; delete `  captionOptions?: StoryboardCaptionOptions;` from `ValidatePlanOptions` and `  captionOptions,` from the destructuring, the text fit call and the schema options.

- [ ] **Step 4: The film renderer and `CaptionOverlay`**

`StoryFilmShared/StoryFilmShared.types.ts`: delete `StoryFilmCaptionOptions` and its docstring, and `  captionOptions?: Readonly<StoryFilmCaptionOptions>;` from `Props`.

`StoryFilmShared/StoryFilmShared.ts`: replace `SceneHeightOptions` and the `captionBand` arguments:

```ts
/** The theme the safe scene height reserves the caption band in. */
export type SceneHeightOptions = {
  theme?: Readonly<ResolvedVideoTheme>;
};
```

```ts
      ? CaptionLayout.captionBand({
          cues: plan.narration,
          width: plan.width,
          height: plan.height,
          theme: options?.theme,
        })
```

`StoryFilm.tsx`: delete `  captionOptions: propsCaptionOptions,` from the parameters and `        captionOptions: propsCaptionOptions,` from the spread object.

`FilmFrame.tsx`: delete `  captionOptions,` from the parameters; `const height = StoryFilmShared.getSceneHeight(plan, { theme });`; the captions element becomes `<_FilmCaptions plan={plan} frame={frame} />`.

`_FilmCaptions.tsx` becomes:

```tsx
import { CaptionOverlay } from "../../scenes/CaptionOverlay";
import { type Storyboard } from "../schema/schema";
import { StoryboardTimeline } from "../schema/StoryboardTimeline";
import type { ReactNode } from "react";

type Props = {
  plan: Storyboard;
  frame: number;
};

/** Shows the active storyboard caption for `FilmFrame` at a film frame. */
export function _FilmCaptions({ plan, frame }: Readonly<Props>): ReactNode {
  return (
    <CaptionOverlay
      frame={frame}
      cues={StoryboardTimeline.absoluteCues(plan)}
      width={plan.width}
      height={plan.height}
    />
  );
}
```

`src/scenes/CaptionOverlay.tsx`: delete `    borderWidth: options.borderWidth,` from the `captionGeometry` call. `src/scenes/scenes.types.ts`: delete `  borderWidth?: number;` from `CaptionOverlayProps` (M4-D11). The documented `bottom` and `fontSize` stay, as does `CaptionLayout`'s own `borderWidth` option.

- [ ] **Step 5: Rewrite the two caption tests**

In `src/scenes/layout/__tests__/themedCaptionGeometry.integration.test.ts`, the `CaptionOverlay renders exact themed box height, border, and wrapped lines` test parses its plan with `const plan = parseStoryboard({ input: makeStoryboardPlanFixture(), theme });` and keeps `bottom: 64` on the component and in `expected`. Replace the `Node validator, StoryFilmShared, and StoryFilmPicture share safe and box heights` test with:

```ts
test("Node validator, StoryFilmShared, and StoryFilmPicture share safe and box heights", () => {
  const theme = makeThemeFromSource(INTER_LOCKSTEP_SOURCE);
  const plan = parseStoryboard({ input: makeStoryboardPlanFixture(), theme });
  const band = CaptionLayout.captionBand({
    cues: plan.narration,
    width: plan.width,
    height: plan.height,
    theme,
  });
  const expected = CaptionLayout.captionGeometry({
    text: LONG_CUE,
    width: plan.width,
    height: plan.height,
    theme,
  });
  const sceneHeight = StoryFilmShared.getSceneHeight(plan, { theme });
  assert.equal(sceneHeight, plan.height - band);
  const filmMarkup = renderThemedElement({
    source: INTER_LOCKSTEP_SOURCE,
    children: createElement(StoryFilmPicture, { plan, frame: 45 }),
  });
  assert.ok(filmMarkup.includes(`height:${sceneHeight}px`));
  assert.ok(filmMarkup.includes(`height:${expected.boxHeight}px`));
});
```

The `captionBand equals max(160, tallest cue) across order and theme overrides` test passes `bottom` straight to `CaptionLayout` and stays.

- [ ] **Step 6: Run the focused tests**

```bash
rg -n "captionOptions|StoryboardCaptionOptions|StoryFilmCaptionOptions" src scripts tests
node --import tsx --import ./scripts/yaml/registerYaml.ts --test src/scenes/layout/__tests__/themedCaptionGeometry.integration.test.ts src/scenes/layout/__tests__/themedStageValidation.integration.test.ts src/scenes/layout/__tests__/scene-layout-preserves-geometry-text-and-captions.integration.test.ts src/showcase/textFit/__tests__/filmTextFit.integration.test.ts scripts/video/__tests__/themedTextPreflight.integration.test.ts scripts/__tests__/validate-and-export-check-every-frame.integration.test.ts src/__tests__/storyboard-and-stock-request-schemas-keep-their-accept-sets.integration.test.ts 2>&1 | tee "$EVIDENCE/task8-focused.log" | tail -12
```

Expected: the `rg` prints nothing; `ℹ fail 0`.

- [ ] **Step 7: Per-task checks, then commit**

Run the ground-rule checks on every touched TypeScript file, then:

```bash
git add -A src/storyboard src/showcase/textFit scripts/video/validate.ts src/scenes/CaptionOverlay.tsx src/scenes/scenes.types.ts src/scenes/layout/__tests__/themedCaptionGeometry.integration.test.ts
git commit -m "refactor(ava-video-producer): remove storyboard caption overrides no caller sets" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 9: One font id list, one baseline mode, no theme read-back test

help-me-pick: implement L1 (hours=0.5 cause=known material=familiar stakes=none verified=yes)

High-risk: no

**Files:** the design 6 rows of the Files table.

- [ ] **Step 1: One font id list**

In `videoFontRegistry.json`, delete the three `"admitted": true` lines and the comma that ends the `"measured": true,` line above each, so each curated entry ends `"measured": true` then `}`.

In `VideoFonts.ts`:

```ts
/** A curated family whose instances are generated and measured from one font. */
export type CuratedVideoFont = Readonly<{
  label: string;
  source: "curated";
  face: string;
  stack: string;
  measured: true;
}>;
```

Delete the last sentence ("Internal families stay out of picker and legacy loading helpers.") of the `VIDEO_FONT_REGISTRY` docstring. Replace `VIDEO_FONT_SCHEMA_IDS` and `VIDEO_FONT_IDS` with:

```ts
/**
 * Every registered font id, in registry order. The theme schema's font enum
 * and the font picker list these, so a theme can name any family here.
 */
export const VIDEO_FONT_IDS: readonly VideoFontId[] = objectKeys(registry);
```

and replace the remaining two `VIDEO_FONT_SCHEMA_IDS` reads (in `VIDEO_FONT_STACKS` and `_getVideoFontIdFromStack`) with `VIDEO_FONT_IDS`.

In `src/videoTheme/makeValueSchemaFromDefinition.ts`, `src/videoThemeEditor/controls/getFontPickerOptionsFromRegistry.ts` and `tests/helpers/SvgPaintAssertions/SvgTextWidth/SvgTextStyleHelpers.ts`, replace each `VIDEO_FONT_SCHEMA_IDS` (import and use) with `VIDEO_FONT_IDS`, merging into an existing `VIDEO_FONT_IDS` import where there is one (`getFontPickerOptionsFromRegistry.ts`). The order is the registry order both ways, so the theme schema's font enum and its JSON Schema do not change.

In `getTextStyleFromTypeStyle.themes.test.ts`, delete `  VIDEO_FONT_SCHEMA_IDS,` from the import and the line `  assert.deepEqual(VIDEO_FONT_SCHEMA_IDS, VIDEO_FONT_IDS);`.

- [ ] **Step 2: One baseline mode**

In `src/scenes/layout/TextLayout.ts`, delete `StageBaselineMode` and its docstring, and replace `_getBaselineOffset` with:

```ts
function _getBaselineOffset({
  run,
}: Readonly<{ run: Readonly<TextRun> }>): number {
  return run.capHeight / 2;
}
```

and its member docstring with `/** The cap-centered baseline offset of a measured run in a box or pill. */`.

In `GraphEdgeText.tsx`, the call becomes `y={TextLayout.getBaselineOffset({ run })}`.

In `src/scenes/layout/__tests__/themedStageLayout.integration.test.ts`, delete the test `descender-inclusive text uses ink-centered baseline offset`, and in `cap-centered pills use capHeight/2 for baseline offset` the call becomes `TextLayout.getBaselineOffset({ run: capRun })`.

- [ ] **Step 3: Replace the read-back test**

In `scripts/videoTheme/__tests__/every-token-has-a-reader/every-token-has-a-reader.integration.test.tsx`, delete the imports of `makeResolvedVideoThemeFromLibrary` and `BUILT_IN_VIDEO_THEMES`, and replace the test `studio semantic font and numeric tokens have actual renderer readers` with:

```ts
test("atomic font family and weight tokens are read through the roles that reference them", () => {
  assert.ok(LIVE_TOKEN_PATHS.has("atomic.fontFamily"));
  assert.ok(LIVE_TOKEN_PATHS.has("atomic.fontWeight"));
});
```

The audit test beside it skips every `atomic.` path, so these two are the only liveness checks for them (M4-D14).

- [ ] **Step 4: Run the focused tests**

```bash
rg -n "VIDEO_FONT_SCHEMA_IDS|\"admitted\"|admitted: boolean|StageBaselineMode|ink-centered" src scripts tests
node --import tsx --import ./scripts/yaml/registerYaml.ts --test src/textMetrics/theme/getTextStyleFromTypeStyle/__tests__/getTextStyleFromTypeStyle.themes.test.ts src/textMetrics/theme/getTextStyleFromTypeStyle/__tests__/getTextStyleFromTypeStyle.classic.test.ts src/videoTheme/videoFontRegistry/videoFontRegistryHelpers.test.ts src/videoThemeEditor/__tests__/fontPickerAndMessages.integration.test.ts src/videoTheme/builtInVideoThemes/__tests__/studioFontAdmission.integration.test.ts tests/helpers/SvgPaintAssertions/SvgTextWidth/SvgTextWidth.test.ts src/scenes/layout/__tests__/themedStageLayout.integration.test.ts scripts/videoTheme/__tests__/every-token-has-a-reader/every-token-has-a-reader.integration.test.tsx 2>&1 | tee "$EVIDENCE/task9-focused.log" | tail -12
```

Expected: the `rg` prints nothing; `ℹ fail 0`.

- [ ] **Step 5: Per-task checks, then commit**

Run the ground-rule checks on every touched TypeScript file, then:

```bash
git add src/videoTheme/videoFontRegistry src/videoTheme/makeValueSchemaFromDefinition.ts src/videoThemeEditor/controls/getFontPickerOptionsFromRegistry.ts tests/helpers/SvgPaintAssertions/SvgTextWidth/SvgTextStyleHelpers.ts src/textMetrics/theme/getTextStyleFromTypeStyle/__tests__/getTextStyleFromTypeStyle.themes.test.ts src/scenes/layout/TextLayout.ts src/scenes/GraphScene/GraphEdgeView/GraphEdgeLabel/GraphEdgeText.tsx src/scenes/layout/__tests__/themedStageLayout.integration.test.ts scripts/videoTheme/__tests__/every-token-has-a-reader/every-token-has-a-reader.integration.test.tsx
git commit -m "refactor(ava-video-producer): drop the admitted flag, two unused baseline modes and the theme read-back test" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 10: Remove the unread fit report `revision` (W18)

help-me-pick: implement L1 (hours=0.5 cause=known material=familiar stakes=none verified=yes)

High-risk: no

**Files:** the design 7 rows of the Files table.

- [ ] **Step 1: The report type and the collector**

`src/stock/contracts/stockTextLayout/stockTextLayout.types.ts`:

```ts
/**
 * Declared-slot results for Node preflight. An empty slot list explicitly
 * represents text-free content, not catalog coverage.
 */
export type TextFitReport = Readonly<{
  item: string;
  ok: boolean;
  layouts: Readonly<Record<string, StockTextLayout>>;
  issues: readonly TextSlotIssue[];
}>;
```

`src/stock/textFit/textFit.types.ts`: `toReport: () => TextFitReport;`.

`src/stock/textFit/createTextFitCollector/createTextFitCollector.ts`:

```ts
    toReport: () => {
      return {
        item,
        ok: issues.size === 0,
        layouts: Object.fromEntries(layouts),
        issues: [...issues.values()],
      };
    },
```

- [ ] **Step 2: The rendered report**

In `getRenderedTextFitReport.tsx`: delete `  revision?: string | number;` from `Options` and `  revision: string | number;` from `InvalidReportOptions`; `_getInvalidReport` takes `{ preset, issues }` and its returned object loses `    revision,`; in `getRenderedTextFitReport` the destructuring becomes `const { request, onSlot, onCollector } = options;`, the invalid branch passes `{ preset: request.preset, issues: parsed.error.issues }`, and the report is `collector.toReport()`.

- [ ] **Step 3: Test call sites**

```bash
sed -i '' -E 's/\.toReport\([^)]*\)/.toReport()/g' src/stock/textFit/createTextFitCollector/createTextFitCollector.test.tsx src/stock/textFit/measureSlotForPaint.test.ts src/stock/textFit/__tests__/ownBoxDrawingDiagnostics.integration.test.tsx src/stock/graphics-common/__tests__/MeasuredSvgText.test.tsx
sed -i '' -E '/^[[:space:]]+revision: [^,]+,$/d' src/stock/__tests__/stockTextLayout.paint.integration.test.ts src/stock/__tests__/stockTextLayout.policies.integration.test.ts
```

The second command deletes only the `revision: <value>,` property lines, all of which sit in `getReportFromSlots({ ... })` calls (lines 52, 60, 89, 128, 208 and 251 of the paint test; 59, 78, 91, 111, 116, 141, 149, 164, 177, 193 and 209 of the policies test at the start revision).

Then by hand:
- `src/stock/__tests__/stockTextLayout.fixtures.ts`: delete `    revision: string | number;` from `getReportFromSlots`'s options and return `collector.toReport();`.
- `src/stock/__tests__/stockTextLayout.paint.integration.test.ts`: delete `  assert.equal(narrow.revision, "edit-7");`, and the text-free test becomes:

  ```ts
  test("a report with no reported slots is successful and text-free", () => {
    assert.deepEqual(getReportFromSlots({ item: "text-free", slots: [] }), {
      item: "text-free",
      ok: true,
      layouts: {},
      issues: [],
    });
  });
  ```

- [ ] **Step 4: Run the focused tests**

```bash
rg -n "toReport\([^)]|revision" src/stock/textFit src/stock/contracts/stockTextLayout src/stock/__tests__/stockTextLayout.fixtures.ts src/stock/__tests__/stockTextLayout.paint.integration.test.ts src/stock/__tests__/stockTextLayout.policies.integration.test.ts src/stock/graphics-common/__tests__/MeasuredSvgText.test.tsx
node --import tsx --import ./scripts/yaml/registerYaml.ts --test src/stock/textFit/createTextFitCollector/createTextFitCollector.test.tsx src/stock/textFit/measureSlotForPaint.test.ts src/stock/textFit/__tests__/ownBoxDrawingDiagnostics.integration.test.tsx src/stock/graphics-common/__tests__/MeasuredSvgText.test.tsx src/stock/__tests__/stockTextLayout.paint.integration.test.ts src/stock/__tests__/stockTextLayout.policies.integration.test.ts src/stock/textFit/getRenderedTextFitReport/getRenderedTextFitReport.test.ts src/stock/textFit/getStockFitFromParsedRequest.test.ts 2>&1 | tee "$EVIDENCE/task10-focused.log" | tail -12
```

Expected: the `rg` prints nothing; `ℹ fail 0`.

- [ ] **Step 5: Per-task checks, then commit**

Run the ground-rule checks on every touched TypeScript file, then:

```bash
git add src/stock/contracts/stockTextLayout/stockTextLayout.types.ts src/stock/textFit src/stock/graphics-common/__tests__/MeasuredSvgText.test.tsx src/stock/__tests__/stockTextLayout.fixtures.ts src/stock/__tests__/stockTextLayout.paint.integration.test.ts src/stock/__tests__/stockTextLayout.policies.integration.test.ts
git commit -m "refactor(ava-video-producer): remove the unread text fit report revision" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 11 (optional): Conversion gate sample before the controller's full run

help-me-pick: agents-following-long-procedures L1 (hours=0.2 cause=known material=familiar stakes=none verified=yes)

High-risk: no

**Files:** none. Optional: the controller's full 170-preset run on the final head is the acceptance proof. This sample only catches a Task 10 mistake in minutes instead of 40.

- [ ] **Step 1: Run three presets against a scratch copy of the baselines**

```bash
GATE="$EVIDENCE/gate-sample"; SOURCE=/Users/pablo/jpsyx-downloads/font-paint-measured-worktree-evidence/font-paint-measured-bulk/paint-measured/task-17-evidence/baselines
rm -rf "$GATE"; mkdir -p "$GATE/records"; cp "$SOURCE"/decision-fork.baseline.json "$SOURCE"/network-graph.baseline.json "$SOURCE"/source-merge.baseline.json "$GATE/records/"
PRESETS=decision-fork,network-graph,source-merge RECORD_DIR="$GATE/records" node --import tsx --import ./scripts/yaml/registerYaml.ts scripts/textFit/comparePaintMeasured.mts > "$GATE/gate.log" 2>&1; echo "exit=$?"; tail -1 "$GATE/gate.log"
```

Expected: `exit=0` and `"failures":0` for each preset. Never write into `$SOURCE`. If a baseline file is missing, pick another listed in `$SOURCE`.

No commit.

---

### Task 12: Atlas catalog coverage in the editing specs, and the design-token run

help-me-pick: agents-following-long-procedures L2 (hours=1.5 cause=known material=familiar stakes=none verified=no)

High-risk: no

**Files:**
- Modify: `tests/e2e/design-tokens/design-tokens.helpers.ts`
- Modify: `tests/e2e/design-tokens/design-tokens.editing.spec.ts`

- [ ] **Step 1: The helper**

In `design-tokens.helpers.ts`, add to the imports:

```ts
import { execFile } from "node:child_process";
import { promisify } from "node:util";
```

(keeping `node:` imports grouped and sorted as oxlint requires), and append:

```ts
const execFileAsync = promisify(execFile);

const CATALOG_EXAMPLE_COUNT_SCRIPT = [
  'import { makeCatalogFitFixturesFromContracts } from "./src/videoThemeEditor/catalogFitReport/makeCatalogFitFixturesFromContracts.ts";',
  'import { makeVideoThemeLibraryFromDocuments } from "./src/videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments.ts";',
  'import { EMPTY_THEME_DRAFT } from "./src/videoThemeEditor/ThemeDrafts/ThemeDrafts.ts";',
  'const fixtures = makeCatalogFitFixturesFromContracts({ library: makeVideoThemeLibraryFromDocuments([]), themeId: "classic", draft: EMPTY_THEME_DRAFT, revision: "count", excludeLegacyScriptStressFixtures: true });',
  "process.stdout.write(String(fixtures.length));",
].join("\n");

/**
 * How many built-in examples the Atlas catalog checks: every stock default and
 * declared fixture it can measure. Fixtures build their checks lazily, so this
 * counts them without measuring anything.
 */
async function _countCatalogExamples(): Promise<number> {
  const { stdout } = await execFileAsync(
    process.execPath,
    [
      "--import",
      "tsx",
      "--import",
      "./scripts/yaml/registerYaml.ts",
      "--input-type=module",
      "-e",
      CATALOG_EXAMPLE_COUNT_SCRIPT,
    ],
    { cwd: process.cwd() },
  );
  return Number(stdout);
}

/**
 * Waits for the Atlas catalog summary to report a finished pass over every
 * built-in example, such as after a theme or item edit in a motion modal.
 */
export async function expectCatalogSummaryCoversEveryExample(
  page: Page,
): Promise<void> {
  const total = await _countCatalogExamples();
  expect(total).toBeGreaterThan(0);
  const summary = new RegExp(
    `^(All ${total} built-in animation examples fit|Built-in animation examples: \\d+ of ${total} fit)`,
  );
  await expect(page.getByText(summary).first()).toBeAttached({
    timeout: 30000,
  });
}
```

The pending summary ("Checking built-in animation examples: k of N checked") does not match, so this waits for a complete pass. The old revision's summary is gone once the draft that the preceding assertion waited for has rendered, because the hook returns its idle snapshot for an unmatched revision.

- [ ] **Step 2: Call it in the two editing tests**

In `design-tokens.editing.spec.ts`, add `expectCatalogSummaryCoversEveryExample,` to the helper import. In `changing the accent in Look and feel updates a motion thumbnail and the modal player`, add `  await expectCatalogSummaryCoversEveryExample(page);` as the last line. In `an item override changes only that item, and its reset clears it`, add it right after the `toHaveCount(0)` assertion on `cards.nth(1)` and before the `Reset Accent` click.

- [ ] **Step 3: Type-check and lint the e2e files**

`pnpm type-check:video-producer` (repository root) and the per-task lint and format checks on the two files.

- [ ] **Step 4: Serve the showcase on port 4183**

```bash
lsof -nP -iTCP:4183 -sTCP:LISTEN || echo "port 4183 free"
```

If 4183 is taken, stop and ask the controller. Never use 4273. Start the server in the background and wait:

```bash
pnpm showcase --port 4183 > "$EVIDENCE/showcase-4183.log" 2>&1 &
echo $! > "$EVIDENCE/showcase-4183.pid"
```

Poll `curl -sf -o /dev/null http://127.0.0.1:4183/motion.html && echo up` with a Monitor or an until-loop (not a foreground sleep) until it prints `up`. Then run `mm serve 4183` and record the Tailscale link `https://avandarmini.velociraptor-parrotfish.ts.net:4183/` for the report.

- [ ] **Step 5: Run the editing tests one at a time**

Each run is headless with the config's 45 second limit. Never pass `--timeout` above 45000. Run each line as its own command and wait for it before the next.

```bash
pnpm exec playwright test --config playwright.motion.config.ts tests/e2e/design-tokens/design-tokens.editing.spec.ts -g "changing the accent in Look and feel" --workers=1 2>&1 | tee "$EVIDENCE/e2e-1-accent.log" | tail -5
pnpm exec playwright test --config playwright.motion.config.ts tests/e2e/design-tokens/design-tokens.editing.spec.ts -g "an item override changes only that item" --workers=1 2>&1 | tee "$EVIDENCE/e2e-2-item-override.log" | tail -5
pnpm exec playwright test --config playwright.motion.config.ts tests/e2e/design-tokens/design-tokens.editing.spec.ts -g "a download waits for the player to acknowledge the theme" --workers=1 2>&1 | tee "$EVIDENCE/e2e-3-download-ack.log" | tail -5
pnpm exec playwright test --config playwright.motion.config.ts tests/e2e/design-tokens/design-tokens.editing.spec.ts -g "the captions button posts the export's theme" --workers=1 2>&1 | tee "$EVIDENCE/e2e-4-captions.log" | tail -5
```

Expected: `1 passed` each, and record each duration from the list reporter. If the accent test exceeds the 45 second budget only because of the catalog wait, remove the call from the accent test, keep it in the item-override test, and record the measured time (spec, end-to-end section). On any other failure, keep the log, use `superpowers:systematic-debugging`, and never raise the timeout.

- [ ] **Step 6: Run the fit tests and the motion content spec one at a time**

```bash
pnpm exec playwright test --config playwright.motion.config.ts tests/e2e/design-tokens/design-tokens.fit.spec.ts -g "selecting an overflowing measured face" --workers=1 2>&1 | tee "$EVIDENCE/e2e-5-overflow.log" | tail -5
pnpm exec playwright test --config playwright.motion.config.ts tests/e2e/design-tokens/design-tokens.fit.spec.ts -g "switching to JetBrains Mono in a motion modal" --workers=1 2>&1 | tee "$EVIDENCE/e2e-6-jetbrains.log" | tail -5
pnpm exec playwright test --config playwright.motion.config.ts tests/e2e/design-tokens/design-tokens.fit.spec.ts -g "changing graphic font family on the Avandar theme" --workers=1 2>&1 | tee "$EVIDENCE/e2e-7-avandar-graphic.log" | tail -5
pnpm exec playwright test --config playwright.motion.config.ts tests/e2e/design-tokens/design-tokens.fit.spec.ts -g "stored stage-only font drafts show capability error cards" --workers=1 2>&1 | tee "$EVIDENCE/e2e-8-stage-only.log" | tail -5
pnpm exec playwright test --config playwright.motion.config.ts tests/e2e/motion-content/motion-content.spec.ts --workers=1 2>&1 | tee "$EVIDENCE/e2e-9-motion-content.log" | tail -8
```

Expected: `1 passed` for each design-token test except `switching to JetBrains Mono in a motion modal`, which is known to fail only on its stale `[data-catalog-fit-report="true"]` assertion (W16, predates M4, out of scope): confirm from its log that the failing line is that assertion and report it as known. The motion content spec: `3 passed` (its helpers parse copied requests with `stockRequestSchema`). The stage-only font test exercises the reason code through the browser.

- [ ] **Step 7: Stop the server**

```bash
kill "$(cat "$EVIDENCE/showcase-4183.pid")"; mm serve stop 4183
```

- [ ] **Step 8: Commit**

```bash
git add tests/e2e/design-tokens/design-tokens.helpers.ts tests/e2e/design-tokens/design-tokens.editing.spec.ts
git commit -m "test(ava-video-producer): check the Atlas catalog summary covers every example after an edit" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 13: Checkpoint B: full suite, type check, strict lint, formatting

help-me-pick: agents-following-long-procedures L1 (hours=0.75 cause=known material=familiar stakes=none verified=yes)

High-risk: no

**Files:** none unless a check fails.

- [ ] **Step 1: Full producer suite (alone, about 15 to 18 minutes)**

```bash
pnpm test > "$EVIDENCE/final-producer-suite.log" 2>&1; echo "exit=$?"; grep -E "ℹ (tests|pass|fail|cancelled|skipped|todo) " "$EVIDENCE/final-producer-suite.log"
```

Expected: `exit=0`, `ℹ fail 0`. A timing-sensitive failure is rerun alone with the focused command; report both results.

- [ ] **Step 2: Type check and strict lint (repository root, one after the other)**

```bash
cd /Users/pablo/src/worktrees/avandar/feat/fs-m4-unreached-code && pnpm type-check:video-producer > "$EVIDENCE/final-typecheck.log" 2>&1; echo "typecheck exit=$?"
cd /Users/pablo/src/worktrees/avandar/feat/fs-m4-unreached-code && pnpm lint > "$EVIDENCE/final-lint.log" 2>&1; echo "lint exit=$?"; tail -15 "$EVIDENCE/final-lint.log"
```

Expected: both `exit=0`. The root `pnpm type-check` (`tsc -b`) is not run: M4 changes only producer files, and it runs out of memory on this host (D20).

- [ ] **Step 3: Formatting of every touched TypeScript file (repository root)**

```bash
cd /Users/pablo/src/worktrees/avandar/feat/fs-m4-unreached-code && git diff --name-only e229eb370ef5afab1b23bb7f6c26a07efa3c8f9b..HEAD --diff-filter=AMR -- '*.ts' '*.tsx' '*.mts' | xargs pnpm format:oxfmt --check
```

Expected: all formatted.

- [ ] **Step 4: If any check forced a change**

Commit the fix on its own. If it touched stock fit code, rerun Task 11 (or tell the controller before its full gate run). If it touched the editor or the catalog hook, rerun the affected Task 12 e2e tests.

---

### Task 14: Occurrence check, font gate condition and the measured line change

help-me-pick: agents-following-long-procedures L1 (hours=0.3 cause=known material=familiar stakes=none verified=yes)

High-risk: no

**Files:** none.

- [ ] **Step 1: Occurrence check**

```bash
rg -n "stockRequestStructureSchema|continuityStructureSchema|shotStructureSchema|structuralBeatSchema|makeStockShotSchemaFromRequestSchema|getFittedTextLayoutFromText|getTextEnvelopeFromStyles|catalogIncrementalHelpers|_tryIncrementalSnapshot|captionOptions|StoryboardCaptionOptions|StoryFilmCaptionOptions|VIDEO_FONT_SCHEMA_IDS|StageBaselineMode" src scripts tests
rg -n "/measured glyph widths/i|/weight/i" src/videoThemeEditor
```

Expected: no output from either.

- [ ] **Step 2: Font gates are not rerun unless a font input changed**

```bash
git -C ../.. diff --name-only "$START"..HEAD -- apps/ava-video-producer/public/fonts apps/ava-video-producer/src/textMetrics/data apps/ava-video-producer/scripts/fonts apps/ava-video-producer/tests/font-generation apps/ava-video-producer/tests/font-oracle
```

Expected: no output, so `fonts:verify`, `fonts:test` and `fonts:oracle` are not rerun. `videoFontRegistry.json` is not in the font manifest and feeds no theme hash or plan fingerprint. If anything is listed, stop and ask the controller.

- [ ] **Step 3: Measure the line change (repository root)**

```bash
cd /Users/pablo/src/worktrees/avandar/feat/fs-m4-unreached-code
S=e229eb370ef5afab1b23bb7f6c26a07efa3c8f9b
echo "all:   $(git diff --shortstat $S..HEAD)"
echo "code:  $(git diff --shortstat $S..HEAD -- ':(glob)apps/ava-video-producer/src/**' ':(glob)apps/ava-video-producer/scripts/**' ':(exclude,glob)**/__tests__/**' ':(exclude,glob)**/*.test.ts' ':(exclude,glob)**/*.test.tsx' ':(exclude,glob)**/*.md')"
echo "tests: $(git diff --shortstat $S..HEAD -- ':(glob)**/__tests__/**' ':(glob)**/*.test.ts' ':(glob)**/*.test.tsx' ':(glob)apps/ava-video-producer/tests/**')"
echo "docs:  $(git diff --shortstat $S..HEAD -- ':(glob)**/*.md')"
echo "other: $(git diff --shortstat $S..HEAD -- . ':(exclude,glob)apps/ava-video-producer/src/**' ':(exclude,glob)apps/ava-video-producer/scripts/**' ':(exclude,glob)apps/ava-video-producer/tests/**' ':(exclude,glob)**/*.md')"
```

Record all five lines and the net code-plus-tests change against the spec's estimate (about 530 lines deleted). Code and tests together must be a net deletion.

- [ ] **Step 4: Collect the report facts**

Final revision, start revision, the spec and plan paths, each command above with its result, the `$EVIDENCE` file names (including the three RED logs from Tasks 3, 4 and 5), the e2e durations and the Tailscale link from Task 12, any file changed outside the Files table with a one-sentence reason, the answer applied for O1, and every plan decision P1 to P16 that changed during implementation.

---

## Run by the controller, not a task

- **Full conversion gate on the final head.** All 170 presets against a scratch copy of the recorded baselines, from `apps/ava-video-producer`: `PRESETS=<all ids> RECORD_DIR=<scratch> node --import tsx --import ./scripts/yaml/registerYaml.ts scripts/textFit/comparePaintMeasured.mts`. Pass: `"failures":0` for every preset (Classic rows unchanged).
- **Finishing a plan.** `avandar-code-review`, then the full `review-prep`, in sequence, per `super-wrapper`.

## Final review

help-me-pick: bug-hunting-and-code-review L3 (hours=2 cause=unknown material=familiar stakes=none verified=no)

Review the branch from `e229eb370` to HEAD after Task 14.

| Check | How |
| --- | --- |
| Accept and reject sets unchanged | Test 1's two files have no diff after Task 2 (`git log --oneline e229eb370..HEAD -- <both files>` shows only the Task 2 commit); the twin test existed for exactly one commit |
| One behaviour change only | Test 2 RED log then GREEN; no other test's expected error text changed; `docs/stock-motion-library.md` describes the per-field paths |
| No branch reads message wording | `_getCapabilityKind` reads only `reason` and `path`; test 3 RED log (six or five failures) then GREEN; O1 applied as answered |
| Catalog passes are always full | Test 4 RED log (item test, one pass) then GREEN; the revision string is unchanged; the idle-callback and fallback runner branches untouched (M4-D3) |
| Nothing drawn changed | Cap-centered offset unchanged; caption band computed from the theme alone, as before; Classic gate rows zero failures (controller run) |
| No dead residue | Task 14 Step 1 prints nothing; `selectChangedStockContracts` has its own module and one importer |
| Docs travel with the code | The two inventory edits match the spec's table; no other doc claims a deleted path |
| Repository rules | Functions of 45 lines or fewer, files of 400 or fewer, `_` prefixes, block-bodied arrows, no loops, no em dashes, comments with no plan, task or history references, Conventional Commit subjects with the trailer |

## Spec coverage

| Spec item | Task |
| --- | --- |
| Live state rows 1 and design 1, ladder and envelope | 7 |
| Row 2 and design 2, catalog re-check, `selectChangedStockContracts` module (M4-D2), runner branches kept (M4-D3) | 5 |
| Row 3 and design 3, reason code (M4-D4), path rule (M4-D5), `describeRowIssue` left (M4-D6, W21) | 4 |
| Row 4 and design 4, one request schema (M4-D7, M4-D8), stock shot constant (M4-D9), `shotSchema` (M4-D10), dead re-parse, bundle export | 3 |
| Row 5 and design 5, caption overrides and `borderWidth` (M4-D11) | 8 |
| Rows 6a to 6c and design 6, font id list (picker option kept, M4-D12, W22), baseline (M4-D13), read-back test (M4-D14) | 9 |
| Row 7a and design 7, W18 (M4-D15) | 10 |
| Row 7b, W19 left | none (deferred) |
| Docs to update | 3, 4 |
| New test 1 | 2 |
| New test 2 | 3 |
| New test 3, including the three resolver weight cases and the sixth case (P7, P8, O1) | 4 |
| New test 4 | 5 |
| End-to-end assertion and the design-token, motion content specs (M4-D16, W16 known) | 12 |
| Rewritten and deleted tests | 3, 5, 7, 8, 9, 10 |
| Verification: focused tests, type check, strict lint, full suite | every task, 6, 13 |
| Verification: conversion gate | controller (optional sample, 11) |
| Verification: line change | 14 |
| Classic parity not run (M4-D17) | ground rule "Drawing" |

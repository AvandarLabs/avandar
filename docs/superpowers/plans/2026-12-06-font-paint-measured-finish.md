# Font System Paint-Measured Finish Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Convert the last seven stock presets to paint-measured text fit, check every frame of a film before it is validated or exported, and delete the declared-slot model.

**Architecture:** A stock preset checks its text where it paints it. Preflight renders the graphic to static markup and every text primitive reports what it painted. After this plan there is one model: no contract carries a slot producer, the parser is structural only, and the rendered check takes a frame coverage, `sampled` for editing and `all` for validate and export.

**Tech Stack:** TypeScript, React 19 server rendering, Remotion, Zod, Node test runner through `tsx`, oxlint, oxfmt.

---

## Where things stand

- Branch `feat/video-producer-font-system`, worktree `/Users/pablo/src/worktrees/avandar/feat/video-producer-font-system`. All work in this plan happens on that branch, in that folder. No other branch or worktree is created.
- App: `apps/ava-video-producer`. Paths below are relative to it unless they start with `docs/superpowers` or `.temp`.
- 163 of 170 presets are paint-measured (`renderTextFit: true`). Seven still use declared slots: Schema Column Evolution, Reject and Replace, Map Cluster Unfold, Work Decomposition, Document Region Drift Check, Nested Drilldown Window, Readiness Latch.
- The conversion procedure is `docs/font-system/paint-measured-conversion.md` (the runbook). Read it before Task 2.
- The gate is `scripts/textFit/comparePaintMeasured.mts`. Its recorded baselines for all 170 presets are in `.temp/paint-measured/baselines/` at the repository root, with checksums in `.temp/paint-measured/baselines.sha256`. They were recorded from the declared model and are never rewritten.
- `pnpm lint` at the repository root exits 0 with no error and no warning, and React Doctor reports no issues. It must stay that way after every task.

## Rules for every task

- Run one command at a time. Never run two checks in parallel.
- From the repository root: `pnpm type-check:video-producer`, `pnpm exec oxlint <paths>`, and at the end of a task `pnpm lint`.
- From `apps/ava-video-producer`:
  - one test file: `node --import tsx --import ./scripts/yaml/registerYaml.ts --test --test-timeout=600000 <file>`
  - format: `npx oxfmt <paths>`
  - gate for presets, with `T` set to a scratch folder for the task:

    ```sh
    T="$PWD/../../.temp/paint-measured/finish/<task-name>"
    mkdir -p "$T" && for id in <ids separated by spaces>; do cp "../../.temp/paint-measured/baselines/$id.baseline.json" "$T/"; done
    PRESETS=<ids separated by commas> RECORD_DIR="$T" node --import tsx --import ./scripts/yaml/registerYaml.ts scripts/textFit/comparePaintMeasured.mts
    ```

    It prints one JSON line. A preset passes when its entry has `"failures":0`. The command exits 1 when any preset fails.
  - full gate over all 170 presets (about 40 minutes): the same commands with every baseline copied and `PRESETS="$(ls ../../.temp/paint-measured/baselines | sed 's/\.baseline\.json$//' | paste -sd, -)"`.
- Do not run `pnpm test`, `pnpm typecheck` or `pnpm showcase` inside the app, and do not run Playwright specs. Never open, print, copy or create `.env.local` or `.env.video-producer.local`.
- Never edit anything under `.temp/paint-measured/baselines/`. Never record a baseline. Never edit the gate script.
- Never silence a diagnostic: no `oxlint-disable`, `eslint-disable`, `@ts-ignore` or `@ts-expect-error`, and no lint configuration change.
- Functions are 45 lines or fewer. Exported symbols have a docstring. No em dashes in code, comments, docs or commit messages. Comments describe the code, never a plan, a task or a ticket.
- Do not change a fixture, default copy, a schema's accepted inputs, or what Classic draws.
- Commit on `feat/video-producer-font-system` only. The owner also commits there: run `git status` before each commit and stage only your own files by path. Never `git add -A`. Never push, open a pull request, merge, rebase, reset, stash or switch branches.
- Commit titles follow Conventional Commits with scope `ava-video-producer`. End each message with the attribution line your own session gives you. No session links.
- Scratch files go under `.temp/paint-measured/finish/`. Commit nothing from `.temp`.
- If a step's expected output does not appear and the cause is not your own edit, stop and ask the coordinator. Do not widen the task.

## Rulings for the seven presets

These settle what the earlier conversion attempts left open. They apply to Tasks 2 to 8.

- **Admission parity.** The declared slot producer on this branch is the reference. Where it gives a label a box (`availableBounds`), a width or a pose, state the same box, width and pose at the drawing site. Do not substitute a tighter box that the drawing happens to have. The gate enforces this: `curatedStricter` must be 0.
- **Visible overflow the gate accepts.** If a label visibly leaves a box the preset draws while the gate passes, do not change the geometry. Record it in the task report: preset, input, theme, frame, and the two edges.
- **Classic.** Classic has no positional check (`src/stock/textFit/getTextFitInsideOwnBounds.ts`). It keeps only its reference width, width budget and line limit. An earlier attempt that failed on a Classic canvas or box check is expected to pass now.
- **Readiness Latch.** The wrap that ends at x=960.1 inside its 146 unit budget is admitted under Classic, as on `develop`. Convert with the runbook. If a curated theme rejects a baseline-accepted input because of the canvas edge, stop and ask.
- **Document Region Drift Check.** The saved-page caption is aligned to the page outline at x=52, the centre of its one unit stroke. Hold the caption to the page's outer box: pass `bounds` measured from the stroke's centre line, not a `container` with a stroke inset.
- **Schema Column Evolution.** Labels in headers and rows that expand are held to the settled header or row box, the box the declared producer used, from the first frame they are painted. This is the runbook's settled-box rule. Keep `src/stock/presets/SchemaColumnEvolution/getTextEnvelopesFromMarkup.ts`: test files of other presets import it.
- **Work Decomposition.** The parent title is held to the width budget and bounds the declared producer gave it, not to the introductory slab. The slab is narrower than that budget during the introduction, and `develop` admits it. Report the overflow as described above.
- **Nested Drilldown Window.** Record labels wrap at the stable 268 unit budget on every frame, as the declared producer does, while the slip is drawn at its animated width. Pass 268 as the wrapping width at the drawing site. Do not derive it from the slip's current width.
- **Reject and Replace.** The replacement option enters from x=1000, beyond the 960 unit canvas, and travels to x=480. Check its labels in the option group's own coordinates against the option's box, and against the canvas at the group's settled position (x=480). Text still outside the canvas during the entrance is entering, not overflowing. Say so in a comment at the site. Where a primitive takes the group's canvas position (`offset` on `MeasuredSvgText`), pass the settled offset.
- **Map Cluster Unfold.** A film's font signature identifies the set of font faces the film needs. Swapping two bindings that use the same two faces does not change that set, so the signature may stay equal across the swap, as it already does for the 163 converted presets. Change the retained assertion to state exactly that, and assert that the theme hash differs across the swap. Before changing it, search `filmFontSignature` in `src` and `scripts`, and confirm every cache or identity that uses the signature also keys on the theme. If one does not, stop and ask.

## File map

| Area | Files |
| --- | --- |
| The seven presets | `src/stock/presets/{SchemaColumnEvolution,RejectAndReplace,MapClusterUnfold,WorkDecomposition,DocumentRegionDriftCheck,NestedDrilldownWindow,ReadinessLatch}/` |
| Their slot tests | `src/stock/__tests__/{schemaColumnEvolution,rejectAndReplace,workDecomposition,documentRegionDriftCheck,nestedDrilldownWindow,readinessLatch}Slots{,Boundaries,Motion,Paint}.integration.test.ts`, the six `src/stock/__tests__/*Fixtures.ts` harness files, `geospatialClusterSlots`, `geospatialWrappedEnvelope` |
| Own-box table | `src/stock/textFit/__tests__/ownBoxStockTextFit.integration.test.tsx` and its constants file |
| Frame coverage | `src/stock/textFit/getRenderedTextFitReport/getRenderedTextFitReport.tsx`, `src/stock/textFit/getStockFitFromParsedRequest.ts`, `src/showcase/textFit/{filmTextFit.types,evaluateStockRequestTextFit,getStockRequestTextFitReport,getStoryboardTextFitReport,continuityTextFitHelpers,getFilmTextFitReport}.ts`, `scripts/video/validate.ts`, `scripts/MotionRequests/MotionRequests.ts`, `scripts/motion/renderMotionRequests.ts`, `scripts/showcase/server/handleApiRequest.ts`, `scripts/showcase/renderFilm.ts` |
| Declared model to delete | `src/stock/contracts/stockTextLayout/{createStockTextLayoutContract,getTextFitReportFromContent,StockTextLayoutContract.types}.ts`, `src/stock/primitives/{StockTextSlotsContext,useStockWrappedTextSlot,useStockRawTextSlot,StockCheckedLabel,CheckedLabels}.ts(x)`, `src/stock/presets/geospatial/`, `src/stock/graphics-charts/useChartTextSlots.ts` |
| Obstacles to delete | `src/stock/textFit/{TextFitObstacles,TextFitTranslate,TextFitVisible,getObstacleBoxesFromShape}/`, `src/stock/textFit/TextFitObstacle.tsx` |
| Docs | `docs/font-system/paint-measured-conversion.md`, `docs/font-system/spec.md`, `docs/font-system/implementation-plan.md`, `docs/shared-scene-library.md` |

---

### Task 1: Check the starting point

help-me-pick: implement L1 (hours=0.3 cause=known material=familiar stakes=none verified=yes)

**Files:** none changed.

- [ ] **Step 1: Verify the baselines**

Run from the repository root: `cd .temp/paint-measured/baselines && shasum -a 256 -c ../baselines.sha256 | grep -vc ': OK$'`
Expected: `0`.

- [ ] **Step 2: Gate the seven declared presets**

Run the gate with task name `task-01` and ids `schema-column-evolution reject-and-replace map-cluster-unfold work-decomposition document-region-drift-check nested-drilldown-window readiness-latch`.
Expected: `"failures":0` for all seven, with `"curatedLoosened":0` and `"stressChanged":0`, because they still run the declared model.

- [ ] **Step 3: Confirm lint and types**

Run `pnpm type-check:video-producer` then `pnpm lint` from the repository root.
Expected: both exit 0.

- [ ] **Step 4: Report**

Report the three outputs. Nothing is committed.

---

### Tasks 2 to 8: Convert one preset each

Each of these tasks converts one preset with the runbook's procedure, steps 2 to 11. The baseline already exists, so skip the runbook's step 1. Apply the rulings above. One preset, one commit.

| Task | Preset folder | Preset id | Harness file that names it |
| --- | --- | --- | --- |
| 2 | `ReadinessLatch` | `readiness-latch` | `ConflictLatchBlocksReportFixtures.ts` |
| 3 | `DocumentRegionDriftCheck` | `document-region-drift-check` | `OutboxCacheDriftFixtures.ts` |
| 4 | `SchemaColumnEvolution` | `schema-column-evolution` | `EvolutionReleaseFixtures.ts` |
| 5 | `WorkDecomposition` | `work-decomposition` | `SealedFoundationUncertaintyWorkFixtures.ts` |
| 6 | `NestedDrilldownWindow` | `nested-drilldown-window` | `PickerZipperDrilldownFixtures.ts` |
| 7 | `RejectAndReplace` | `reject-and-replace` | `PriorityRejectRevisionScheduleFixtures.ts` |
| 8 | `MapClusterUnfold` | `map-cluster-unfold` | none: `geospatialClusterSlots.integration.test.ts` and `geospatialWrappedEnvelope.integration.test.ts` |

help-me-pick: implement L3 (hours=5 cause=unknown material=unfamiliar stakes=none verified=yes)

**Files for each task:**
- Modify: the preset folder, `src/stock/textFit/__tests__/ownBoxStockTextFit.integration.test.tsx` and its constants file.
- Delete: the preset's slot producer folder and everything only it imports, the preset's four slot test files under `src/stock/__tests__`, and the harness file in the table once no test imports it.
- For Task 8 also: `src/stock/presets/geospatial/` once nothing imports it, and the two geospatial test files in the table. `geospatialTriageSlots.integration.test.ts` tests a converted preset through those helpers: re-point it at the preset's own drawing or delete it if every assertion in it is about the deleted helpers, and say which in the report.

- [ ] **Step 1: Read the earlier attempt**

Read the preset's row under "Rulings for the seven presets" and the runbook. Write down the width gates in the preset's `develop` schema: `git show 61095ec72:apps/ava-video-producer/src/stock/presets/<Folder>/<Folder>.schema.ts`.

- [ ] **Step 2: Write the failing table row**

Add the preset to the own-box table as the runbook's step 8 describes, with the fixture ids the curated themes reject in the baseline (the rows of `.temp/paint-measured/baselines/<id>.baseline.json` whose `themeId` is not `classic`, whose `isShipped` is true and whose `isOk` is false).

Run: `node --import tsx --import ./scripts/yaml/registerYaml.ts --test --test-timeout=600000 src/stock/textFit/__tests__/ownBoxStockTextFit.integration.test.tsx`
Expected: FAIL for the new preset's rows, because its contract is not paint-measured yet. If the rows pass before the conversion, say so in the report and continue.

- [ ] **Step 3: Convert**

Follow the runbook's steps 3 to 7 with the rulings. Keep a note of every drawing line that differs from `develop` and why.

- [ ] **Step 4: Gate**

Run the gate with the task's name and the preset's id.
Expected: `"failures":0`. Classify every `curatedLoosened` and `stressChanged` entry as a dropped neighbour-clearance rule or an own-box difference. An own-box overflow that is newly accepted is a defect: fix it.

- [ ] **Step 5: Tests**

Run, one at a time: the own-box table test, every test file in the preset folder, `src/videoTheme/builtInVideoThemes/__tests__/studioFontAdmission.integration.test.ts`, `src/__tests__/renderers-follow-a-sentinel-theme.integration.test.tsx`, `scripts/videoTheme/__tests__/renderers-draw-no-literals.integration.test.ts`, `scripts/videoTheme/__tests__/every-token-has-a-reader/every-token-has-a-reader.integration.test.tsx`, and every test file that `git grep -l "<Folder>\|<id>" -- "*.test.ts" "*.test.tsx"` lists.
Expected: `fail 0` in each.

- [ ] **Step 6: Static checks**

Run `pnpm type-check:video-producer`, `npx oxfmt` on the changed files, then `pnpm lint`.
Expected: all exit 0, lint with no error and no warning.

- [ ] **Step 7: Commit**

```bash
git add <the files you changed, by path>
git commit -m "refactor(ava-video-producer): measure <preset name> text where it draws"
```

- [ ] **Step 8: Report**

Report the gate line, the classification of each changed verdict, each test's counts, the lines that differ from `develop`, and any overflow recorded under the rulings. If the preset cannot pass the gate under the rulings, restore it with `git checkout HEAD -- <paths>`, report exactly which row fails and why, and stop.

---

### Task 9: Gate all 170 presets

help-me-pick: implement L2 (hours=1 cause=known material=familiar stakes=none verified=yes)

**Files:** none changed.

- [ ] **Step 1: Confirm no declared contract is left**

Run from `apps/ava-video-producer`: `git grep -l "createStockTextLayoutContract" -- src/stock/presets | wc -l`
Expected: `0`.

- [ ] **Step 2: Full gate**

Run the full gate with task name `task-09-full`.
Expected: exit 0 and `"failures":0` for all 170 presets.

- [ ] **Step 3: Keep the result**

Keep `.temp/paint-measured/finish/task-09-full/`. Task 17 compares against it. Report the totals of each field across the 170 presets.

---

### Task 10: Add frame coverage to the rendered check

help-me-pick: implement L2 (hours=1.5 cause=known material=familiar stakes=none verified=yes)

**Files:**
- Modify: `src/stock/textFit/getRenderedTextFitReport/getRenderedTextFitReport.tsx`
- Modify: `src/stock/textFit/getStockFitFromParsedRequest.ts`
- Modify: `src/showcase/textFit/filmTextFit.types.ts`, `evaluateStockRequestTextFit.ts`, `getStockRequestTextFitReport.ts`, `getStoryboardTextFitReport.ts`, `continuityTextFitHelpers.ts`, `getFilmTextFitReport.ts`
- Create: `src/stock/textFit/getRenderedTextFitReport/frameCoverage.test.ts`

- [ ] **Step 1: Write the failing tests**

Create `src/stock/textFit/getRenderedTextFitReport/frameCoverage.test.ts`:

```ts
import assert from "node:assert/strict";
import { test } from "node:test";
import { buildRenderedFitCacheKey } from "../getStockFitFromParsedRequest";
import {
  DEFAULT_TEXT_FIT_FRAMES,
  getRenderedTextFitReport,
  getTextFitFramesFromCoverage,
} from "./getRenderedTextFitReport";
import type { StockRequest } from "../../contracts/StockContract.types";

const REQUEST = { preset: "metric-counter", schemaVersion: 1 } as StockRequest;

function _getRenderedFrames(
  frameCoverage: "sampled" | "all" | undefined,
): number[] {
  const frames: number[] = [];
  getRenderedTextFitReport({
    request: REQUEST,
    frameCoverage,
    onCollector: (collector) => {
      const setFrame = collector.setFrame;
      collector.setFrame = (frame) => {
        frames.push(frame);
        setFrame(frame);
      };
    },
  });
  return frames;
}

test("sampled coverage is the default nineteen frames", () => {
  assert.deepEqual(
    getTextFitFramesFromCoverage({ frameCoverage: "sampled", loopFrames: 180 }),
    DEFAULT_TEXT_FIT_FRAMES,
  );
  assert.deepEqual(_getRenderedFrames(undefined), [...DEFAULT_TEXT_FIT_FRAMES]);
});

test("all coverage renders every frame of the loop once, in order", () => {
  const expected = Array.from({ length: 180 }, (_, frame) => {
    return frame;
  });
  assert.deepEqual(
    getTextFitFramesFromCoverage({ frameCoverage: "all", loopFrames: 180 }),
    expected,
  );
  assert.deepEqual(_getRenderedFrames("all"), expected);
});

test("a sampled result is never served to a request for every frame", () => {
  assert.notEqual(
    buildRenderedFitCacheKey({ request: REQUEST, frameCoverage: "sampled" }),
    buildRenderedFitCacheKey({ request: REQUEST, frameCoverage: "all" }),
  );
  assert.equal(
    buildRenderedFitCacheKey({ request: REQUEST, frameCoverage: undefined }),
    buildRenderedFitCacheKey({ request: REQUEST, frameCoverage: "sampled" }),
  );
});
```

- [ ] **Step 2: Run the tests to see them fail**

Run: `node --import tsx --import ./scripts/yaml/registerYaml.ts --test --test-timeout=600000 src/stock/textFit/getRenderedTextFitReport/frameCoverage.test.ts`
Expected: FAIL, because `getTextFitFramesFromCoverage` and `buildRenderedFitCacheKey` do not exist.

- [ ] **Step 3: Implement the coverage in the rendered check**

In `getRenderedTextFitReport.tsx`, add below `DEFAULT_TEXT_FIT_FRAMES`:

```ts
/**
 * Which frames a rendered text fit check renders. `sampled` is every tenth
 * frame and the last one, for interactive editing. `all` is every frame of
 * the loop, for validation and export.
 */
export type TextFitFrameCoverage = "sampled" | "all";

/** The frames a check renders for a coverage and a loop length. */
export function getTextFitFramesFromCoverage(
  options: Readonly<{
    frameCoverage: TextFitFrameCoverage;
    loopFrames: number;
  }>,
): readonly number[] {
  const { frameCoverage, loopFrames } = options;
  if (frameCoverage === "sampled") {
    return DEFAULT_TEXT_FIT_FRAMES;
  }
  return Array.from({ length: loopFrames }, (_, frame) => {
    return frame;
  });
}
```

Add `frameCoverage?: TextFitFrameCoverage;` to `Options`, with the docstring `/** Defaults to sampled. An explicit frames list wins. */`. In `getRenderedTextFitReport`, replace `frames: options.frames ?? DEFAULT_TEXT_FIT_FRAMES,` with:

```ts
    frames:
      options.frames ??
      getTextFitFramesFromCoverage({
        frameCoverage: options.frameCoverage ?? "sampled",
        loopFrames: contract.loopFrames,
      }),
```

- [ ] **Step 4: Put the coverage in the cache key**

In `getStockFitFromParsedRequest.ts`, add `frameCoverage?: TextFitFrameCoverage;` to `Options`, import the type, and add:

```ts
/**
 * The key of a cached rendered fit. Coverage is part of it, so a sampled
 * result is never served to a request for every frame.
 */
export function buildRenderedFitCacheKey(
  options: Readonly<{
    request: StockRequest;
    frameCoverage: TextFitFrameCoverage | undefined;
  }>,
): string {
  return JSON.stringify([
    options.request,
    options.frameCoverage ?? "sampled",
  ]);
}
```

In `_getRenderedFit`, destructure `frameCoverage`, replace `const key = JSON.stringify(request);` with `const key = buildRenderedFitCacheKey({ request, frameCoverage });`, and pass `frameCoverage` to `getRenderedTextFitReport`.

- [ ] **Step 5: Thread the option to the film reports**

Add `frameCoverage?: TextFitFrameCoverage;` with the docstring `/** Frames the stock checks render. Defaults to sampled. */` to `StockRequestTextFitOptions`, `StoryboardTextFitOptions` and `FilmTextFitOptions` in `filmTextFit.types.ts`. Pass it unchanged through every call between those entry functions and `getStockFitFromParsedRequest`: `evaluateStockRequestTextFit` and its `_evaluateParsedStockSlots`, `getStockRequestTextFitReport`, `getStoryboardTextFitReport` and its `_evaluateShot`, `evaluateContinuityShotTextFit` and `_evaluateContinuityBeat` in `continuityTextFitHelpers.ts`, and both branches of `getFilmTextFitReport`. `collectStockRequestFontDependencies` in `src/showcase/fontDependencies/filmFontDependencyHelpers.ts` passes nothing and stays sampled.

- [ ] **Step 6: Run the tests**

Run the test file from Step 2. Expected: PASS, 3 tests.
Run `pnpm type-check:video-producer`. Expected: exit 0.
Run the gate for `metric-counter,bar-race,decision-fork` with task name `task-10`. Expected: `"failures":0` for the three.

- [ ] **Step 7: Commit**

```bash
git add <the files you changed, by path>
git commit -m "feat(ava-video-producer): let a text fit check cover every frame"
```

---

### Task 11: Check every frame at validate and export

help-me-pick: implement L2 (hours=1.5 cause=known material=familiar stakes=none verified=yes)

**Files:**
- Modify: `scripts/video/validate.ts`, `scripts/MotionRequests/MotionRequests.ts`, `scripts/motion/renderMotionRequests.ts`, `scripts/showcase/server/handleApiRequest.ts`, `scripts/showcase/renderFilm.ts`
- Modify: `src/showcase/textFit/filmTextFit.types.ts` and the two functions that build a `FilmTextFitReport`
- Create: `scripts/__tests__/validate-and-export-check-every-frame.integration.test.ts`

- [ ] **Step 1: Write the failing test**

Create `scripts/__tests__/validate-and-export-check-every-frame.integration.test.ts`:

```ts
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { getStockRequestTextFitReport } from "../../src/showcase/textFit/getStockRequestTextFitReport";
import type { StockRequest } from "../../src/stock/contracts/StockContract.types";

const appRoot = path.resolve(fileURLToPath(import.meta.url), "../../..");

/** Each entry point that validates or exports, and the call it makes. */
const ENTRY_POINTS = [
  ["scripts/video/validate.ts", "getStoryboardTextFitReport"],
  ["scripts/MotionRequests/MotionRequests.ts", "getStockRequestTextFitReport"],
  ["scripts/motion/renderMotionRequests.ts", "getStockRequestTextFitReport"],
  ["scripts/showcase/server/handleApiRequest.ts", "getFilmTextFitReport"],
  ["scripts/showcase/renderFilm.ts", "getFilmTextFitReport"],
] as const;

test("a report states the frame coverage it was computed with", () => {
  const request = { preset: "metric-counter", schemaVersion: 1 } as StockRequest;
  assert.equal(
    getStockRequestTextFitReport({ request }).frameCoverage,
    "sampled",
  );
  assert.equal(
    getStockRequestTextFitReport({ request, frameCoverage: "all" })
      .frameCoverage,
    "all",
  );
});

test("every validate and export entry point asks for every frame", () => {
  ENTRY_POINTS.forEach(([file, call]) => {
    const source = readFileSync(path.join(appRoot, file), "utf8");
    const callAt = source.indexOf(`${call}({`);
    assert.notEqual(callAt, -1, `${file} calls ${call}`);
    const callEnd = source.indexOf("})", callAt);
    assert.match(
      source.slice(callAt, callEnd),
      /frameCoverage: "all"/,
      `${file} passes frameCoverage: "all" to ${call}`,
    );
  });
});
```

- [ ] **Step 2: Run it to see it fail**

Run: `node --import tsx --import ./scripts/yaml/registerYaml.ts --test --test-timeout=600000 scripts/__tests__/validate-and-export-check-every-frame.integration.test.ts`
Expected: FAIL in both tests.

- [ ] **Step 3: Record the coverage on the film report**

In `filmTextFit.types.ts`, add to `FilmTextFitReport`: `/** The frames the stock checks in this report rendered. */ frameCoverage: TextFitFrameCoverage;`. Set it to `options.frameCoverage ?? "sampled"` where `getStockRequestTextFitReport` and `getStoryboardTextFitReport` build their report. Where a test compares a whole `FilmTextFitReport` with `deepEqual`, add the field to the expected value and change nothing else.

- [ ] **Step 4: Ask for every frame at the five entry points**

Add `frameCoverage: "all",` to the options object of the call named in `ENTRY_POINTS` in each file. In `scripts/video/validate.ts` that is the `getStoryboardTextFitReport` call inside `validate`. `video render` calls `validate` first, so leave the two later checks in `scripts/video/render/render.ts` and `scripts/video/render/runPictureRender.ts` sampled. Leave `ShowcaseFilms.load` and the Remotion compositions sampled: they also serve the live player.

- [ ] **Step 5: Run the tests**

Run the test file from Step 2. Expected: PASS, 2 tests.
Run, one at a time: `scripts/MotionRequests/MotionRequests.test.ts`, `scripts/showcase/ShowcaseFilms/__tests__/ShowcaseFilms.test.ts`, `scripts/showcase/createCaptionFilesFromRequest/createCaptionFilesFromRequest.test.ts`, and every test file that `git grep -l "validate(\|renderMotionRequests\|getFilmTextFitReport\|FilmTextFitReport" -- "*.test.ts" "*.test.tsx"` lists.
Expected: `fail 0` in each. Report each file's duration before and after, because these checks now render ten times as many frames.

- [ ] **Step 6: Static checks and commit**

Run `pnpm type-check:video-producer`, `npx oxfmt` on the changed files, then `pnpm lint`. Expected: exit 0.

```bash
git add <the files you changed, by path>
git commit -m "feat(ava-video-producer): check every frame before validating or exporting a film"
```

---

### Task 12: Make paint-measured the only model

help-me-pick: implement L2 (hours=3 cause=known material=familiar stakes=none verified=yes)

**Files:**
- Modify: `src/stock/contracts/StockContract.types.ts`, `src/stock/contracts/parseStockInput/parseStockInput.ts` and its test, `src/stock/textFit/getStockFitFromParsedRequest.ts`, `src/stock/textFit/getRenderedTextFitReport/getRenderedTextFitReport.tsx`, `src/stock/registry/stockRenderers/makeStockRendererFromComponent.ts`, `src/stock/contracts/stockRequestSchema/stockRequestSchema.ts`, `src/showcase/textFit/evaluateStockRequestTextFit.ts`, `src/showcase/fontDependencies/filmFontDependencyHelpers.ts`, `src/stock/presets/legacy/makeLegacyContractFromDefinition.ts`, every `src/stock/presets/*/*.contract.ts`
- Delete: `src/stock/contracts/stockTextLayout/createStockTextLayoutContract.ts`, `getTextFitReportFromContent.ts`, `StockTextLayoutContract.types.ts`, `src/stock/graphics-charts/useChartTextSlots.ts`

- [ ] **Step 1: Remove the two contract properties**

In `StockContract.types.ts` delete the `textLayout` and `renderTextFit` properties and their docstrings. Run `pnpm type-check:video-producer`. Expected: FAIL. The errors are the worklist for Steps 2 to 5.

- [ ] **Step 2: Contracts**

Remove `renderTextFit: true` from every contract file, and `textLayout: undefined` where it is left over. A contract that only spread `makeLegacyContractFromDefinition(...)` to add the flag goes back to assigning that call's result directly. Remove the optional `textLayout` field from `makeLegacyContractFromDefinition.ts`.

- [ ] **Step 3: The parser is structural only**

In `parseStockInput.ts` delete `_assertTextFits`, `_getCachedReport`, `REPORT_CACHE`, the `StockTextLayout` and `CachedReportOptions` types, the `theme` and `canvas` options, and the block that used them. Update its docstring to say it validates structure only. Update every caller that passed `theme` or `canvas`. In `parseStockInput.test.ts` delete the tests that assert a text fit failure from the parser and keep the structural ones. If `StockTextCanvas` is still needed anywhere, move the type to `src/stock/primitives/stockTextSlots.ts`.

- [ ] **Step 4: One path in the fit functions**

- `getStockFitFromParsedRequest.ts`: delete the branch that calls `contract.textLayout?.getSlots` and `getTextFitReportFromContent`, the `fontsOnly` and `theme` options if nothing else reads them, and return `_getRenderedFit(options)` directly.
- `getRenderedTextFitReport.tsx`: the collector always receives the own-bounds function. Delete the `"renderTextFit" in contract` condition.
- `makeStockRendererFromComponent.ts`: the provider's value is `true`.
- In the four files that read `contract.textLayout?.structuralSchema ?? contract.inputSchema`, use `contract.inputSchema`.

- [ ] **Step 5: Delete the four files**

Delete the files listed under Delete. Run `git grep -n "createStockTextLayoutContract\|getTextFitReportFromContent\|StockTextLayoutContract\|useChartTextSlots\|renderTextFit\|textLayout" -- src scripts`.
Expected: matches only in test files that Task 15 handles, and in `src/scenes/layout/textLayout.ts` and its importers, which are a different module.

- [ ] **Step 6: Verify**

Run `pnpm type-check:video-producer`. Expected: exit 0, except errors inside the old-model test files Task 15 deletes or re-points. If such errors exist, do Task 15's Step 1 for those files now, in this commit.
Run the full gate with task name `task-12-full`. Expected: exit 0, `"failures":0` for all 170.
Run the own-box table test and `src/stock/contracts/parseStockInput/parseStockInput.test.ts`. Expected: `fail 0`.
Run `pnpm lint`. Expected: exit 0.

- [ ] **Step 7: Commit**

```bash
git add <the files you changed, by path>
git commit -m "refactor(ava-video-producer): make paint-measured text fit the only model"
```

---

### Task 13: Delete the slot contexts, hooks and checked labels

help-me-pick: implement L2 (hours=2 cause=known material=familiar stakes=none verified=yes)

**Files:**
- Delete: `src/stock/primitives/StockTextSlotsContext.ts`, `useStockWrappedTextSlot.ts`, `useStockRawTextSlot.ts`, `StockCheckedLabel.tsx`, `CheckedLabels.tsx`, and `src/stock/presets/geospatial/` if Task 8 left it
- Modify: `src/stock/primitives/stockTextSlots.ts`, `src/stock/primitives/LabelSlots/LabelSlots.tsx`, `src/stock/presets/legacy/`

- [ ] **Step 1: Delete the files and find what breaks**

Delete the files. Run `pnpm type-check:video-producer`. Every error must be in a file this plan deletes or in a test Task 15 handles. If production code still imports one of them, a preset was not fully converted: stop and ask.

- [ ] **Step 2: Trim `stockTextSlots.ts`**

Delete the exports nothing imports any more: `getStockLabelSlot`, `getStockTextSlot`, `getStockRawTextSlot`, `withStockTextClearance`, `StockTextNeighbors`, and any helper only they use. Confirm each with `git grep -n "<name>" -- src scripts` before deleting. Keep `STOCK_TEXT_CANVAS`, `getStockTextPaint` and `getStockRawSlot`.

- [ ] **Step 3: `LabelSlots`**

If no caller passes `slotContexts` to `LabelSlots` any more, remove the prop and its handling. Do not touch the `slotContext` prop on `Text`, `Pill`, `Caption`, `Eyebrow`, `FitText` or `LiteralDataText`: converted presets pass it as a Classic identity.

- [ ] **Step 4: Unused legacy helpers**

In `src/stock/presets/legacy/`, delete `getInterfaceCounterEnvelope.ts` and `hasVisibleInterfaceColor.ts` if `git grep` finds no importer. Delete `getChartTextSlot`, `getInterfaceTextSlot` and `getInterfaceTextSlotsWithClearance` together with the tests that are their only importers.

- [ ] **Step 5: Verify and commit**

Run `pnpm type-check:video-producer`, the test files in `src/stock/primitives/LabelSlots/`, then `pnpm lint`. Expected: exit 0 and `fail 0`.
Run the gate for `schema-column-evolution,map-cluster-unfold,readiness-latch,document-region-drift-check,data-pipeline,line-trace` with task name `task-13`. Expected: `"failures":0`.

```bash
git add <the files you changed, by path>
git commit -m "refactor(ava-video-producer): delete the stock slot contexts and checked labels"
```

---

### Task 14: Delete the obstacle machinery

help-me-pick: implement L2 (hours=2 cause=known material=familiar stakes=none verified=yes)

**Files:**
- Delete: `src/stock/textFit/TextFitObstacles/`, `TextFitTranslate/`, `TextFitVisible/`, `getObstacleBoxesFromShape/`, `src/stock/textFit/TextFitObstacle.tsx`, and their tests
- Modify: `src/stock/graphics-common/Arrive/Arrive.tsx`, `src/stock/primitives/SketchedShape.tsx`, `src/stock/primitives/StockRect.tsx`, `src/stock/textFit/textFit.types.ts`, `src/stock/textFit/createTextFitCollector/createTextFitCollector.ts`

- [ ] **Step 1: Remove the callers**

- `Arrive.tsx`: remove the `TextFitVisible` wrapper and render its children directly.
- `SketchedShape.tsx` and `StockRect.tsx`: remove the `reportObstacle` calls and the `getObstacleBoxesFromShape` import.

- [ ] **Step 2: Remove the collector's obstacle half**

In `textFit.types.ts` delete `withObstacles`, `reportObstacle` and the `clearsObstacles` option of `report`, with their docstrings. In `createTextFitCollector.ts` delete the code that implements them. Then delete `src/stock/primitives/getBoundsClearedOfObstacles.ts`, `getStrokeObstacleBoxes.ts` and `clearDualAxisObstacleBands.ts` if `git grep` finds no importer left. If one is still imported by a converted preset, keep it and report the importer.

- [ ] **Step 3: Delete the folders**

Delete the files listed under Delete.

- [ ] **Step 4: Verify and commit**

Run `pnpm type-check:video-producer`. Expected: exit 0.
Run the full gate with task name `task-14-full`. Expected: exit 0, `"failures":0` for all 170. Shapes no longer report, so this proves no verdict depended on them.
Run the test files under `src/stock/textFit/__tests__/` one at a time, then `pnpm lint`. Expected: `fail 0` and exit 0.

```bash
git add <the files you changed, by path>
git commit -m "refactor(ava-video-producer): delete the unused text obstacle checks"
```

---

### Task 15: Delete or re-point the old-model tests

help-me-pick: implement L2 (hours=2.5 cause=known material=familiar stakes=none verified=yes)

**Files:**
- `src/stock/__tests__/classicUnboundedRawText.integration.test.ts`, `stockTextLayout.paint.integration.test.ts`, `stockTextLayout.policies.integration.test.ts`, `stockTextLayout.fixtures.ts`, and any test file that still fails to type check

- [ ] **Step 1: Sort each remaining file**

For each file, list its assertions. An assertion about code that still exists (the layout engine `getStockTextLayoutFromSlot`, Classic admission, a primitive) is kept. An assertion about a deleted module is removed. A file with no assertion left is deleted.

- [ ] **Step 2: Re-point the kept assertions**

Where a kept test built its report with `getTextFitReportFromContent({ item, revision, slots })`, build it with the collector instead. Add this helper to `src/stock/__tests__/stockTextLayout.fixtures.ts`:

```ts
/** A fit report for explicit slots, measured by the collector that drawing uses. */
export function getReportFromSlots(
  options: Readonly<{
    item: string;
    revision: string | number;
    slots: readonly TextSlot[];
  }>,
): TextFitReport {
  const collector = createTextFitCollector(options.item);
  options.slots.forEach((slot) => {
    collector.report(slot);
  });
  return collector.toReport(options.revision);
}
```

Import `createTextFitCollector` from `../textFit/createTextFitCollector/createTextFitCollector` and the two types from `../contracts/stockTextLayout/stockTextLayout.types`. Before replacing any call, run the file and record its pass count. After, the kept tests must pass with unchanged assertions. If the collector gives a different report for a kept assertion, stop and ask.

- [ ] **Step 3: Verify and commit**

Run every file under `src/stock/__tests__/` one at a time. Expected: `fail 0`.
Run `pnpm type-check:video-producer` and `pnpm lint`. Expected: exit 0.
Report, per file: kept, re-pointed or deleted, and the test count before and after.

```bash
git add <the files you changed, by path>
git commit -m "test(ava-video-producer): drop the declared slot tests and keep the layout engine covered"
```

---

### Task 16: Update the documentation

help-me-pick: implement L3 (hours=1 cause=known material=familiar stakes=none verified=no)

**Files:**
- Modify: `docs/font-system/paint-measured-conversion.md`, `docs/font-system/spec.md`, `docs/font-system/implementation-plan.md`, `docs/shared-scene-library.md`

- [ ] **Step 1: Turn the runbook into a reference**

In `docs/font-system/paint-measured-conversion.md`:
- Replace the title with `# Stock text fit` and the first paragraph with: `Every stock preset checks its text where it paints it. Preflight renders the graphic to static markup, and every text primitive reports the run it painted. There is no declared slot producer. Run every command from apps/ava-video-producer unless it says otherwise.`
- Replace the section "What a converted preset looks like" with a section "What a preset looks like" holding these three bullets:
  - `Its input schema is structural: lengths, shape, enums, references. It has no width refinement.`
  - `Its drawing files state, at each text site, the box the label must stay in and the Classic reference width where develop had one.`
  - `It has one row in src/stock/textFit/__tests__/ownBoxStockTextFit.integration.test.tsx.`
- In "Checks at a drawing site", replace the bullet about translated or moving groups with: `Text inside a translated or moving group is checked where it is painted: in the group's coordinates, at that frame's pose, including authored rise or travel. One exception: a group that enters from beyond the canvas edge is checked against the canvas at its settled position, because text still outside the frame is entering, not overflowing.`
- Replace the last bullet of that section with: `Neighbouring shapes are not checked.`
- Add a bullet to that section: `Preflight renders 19 sampled frames while a film is edited and every frame of the loop when a film is validated or exported (frameCoverage in src/stock/textFit/getRenderedTextFitReport/getRenderedTextFitReport.tsx). Drawing refuses the same runs on every frame it draws.`
- Delete the sections "Procedure" and "When a preset does not fit this procedure". Keep "The gate", and replace its first sentence's opening so it reads as a description of a regression tool: start the section with `scripts/textFit/comparePaintMeasured.mts compares the current text fit with baselines recorded from the declared model that preceded this one.`

- [ ] **Step 2: The other three files**

- `docs/font-system/spec.md`: in the table row for `getTextFitReportFromContent`, replace the name with `getRenderedTextFitReport` and the description with `Stock request, resolved scoped theme, content revision, frame coverage -> layout results and issues for every text run the graphic paints on the rendered frames.`
- `docs/font-system/implementation-plan.md`: directly above the step that begins "Give each preset a pure slot producer", add the line `> Superseded: presets no longer declare slots. See [Stock text fit](paint-measured-conversion.md).`
- `docs/shared-scene-library.md`: delete the row for `StockTextSlotsContext` and the paragraph that begins with `createStockTextLayoutContract`. In the `StockContract` row delete the words `and optional paired textLayout capability`. Replace the `parseStockInput` row's description with `parseStockInput({preset, rawInput?}) returns a structurally validated complete document. Only undefined resolves the full default; supplied content remains exact. Text fit is checked by the rendered preflight, not by the parser.` Replace the `Stock text slots` row's description with `The layout engine behind every text primitive. getStockTextLayoutFromSlot measures one slot under its resolved role: wrapping, single-line and literal-data policies, Classic reference widths, and curated ink bounds.` In every other row, remove a sentence that names a file this plan deleted, and nothing else.

- [ ] **Step 3: Check and commit**

Run from `apps/ava-video-producer`: `git grep -n "createStockTextLayoutContract\|getSlots\|StockTextSlotsContext\|useStockWrappedTextSlot\|useStockRawTextSlot\|getTextFitReportFromContent\|TextFitObstacles\|TextFitTranslate\|TextFitVisible\|KNOWN_SVG_OVERLAP_PRESETS" -- docs`
Expected: matches only inside `docs/font-system/implementation-plan.md`, which is a historical plan, and the `KNOWN_SVG_OVERLAP_PRESETS` name if the reference still describes that list.
Check that every relative link in the four files resolves to an existing file.

```bash
git add <the four files>
git commit -m "docs(ava-video-producer): describe the single text fit model"
```

---

### Task 17: Measure the result

help-me-pick: implement L2 (hours=1 cause=known material=familiar stakes=none verified=yes)

**Files:** none changed.

- [ ] **Step 1: Full gate and comparison**

Run the full gate with task name `task-17-full`. Expected: exit 0, `"failures":0` for all 170.
Compare every `<id>.compare.json` in `.temp/paint-measured/finish/task-17-full/` with the same file in `task-09-full/`. Expected: identical. Report any preset that differs.

- [ ] **Step 2: Static checks**

Run `pnpm type-check:video-producer`, `pnpm exec tsc -b --noEmit` and `pnpm lint` from the repository root. Expected: exit 0, lint with no error, no warning and no React Doctor issue.

- [ ] **Step 3: Numbers**

Report: `git diff --shortstat origin/develop HEAD`; the number of files under `src/stock/__tests__`; `git grep -c "getSlots" -- src | wc -l`; and, for the default input of all 170 presets under `classic` and `figtree-studio`, the total and median time of one sampled check and one all-frames check (median of three runs per preset).

- [ ] **Step 4: Report**

Nothing is committed. Report the outputs of Steps 1 to 3 and every overflow recorded under the rulings in Tasks 2 to 8.

---

## Final review

help-me-pick: bug-hunting-and-code-review L4 (hours=4 cause=unknown material=unfamiliar stakes=none verified=no)

One reviewer reads `git diff <commit before Task 2>..HEAD` and checks:

- Every ruling was applied as written, and each of the seven presets states the declared producer's box, width and pose at its drawing sites.
- No file, export or test named in Tasks 12 to 15 survives, and nothing that the 163 earlier conversions use was deleted. `slotContext` on the primitives is intact.
- A request for every frame can never be served a sampled result: the cache key, the film report's `frameCoverage`, and the five entry points.
- No fixture, default copy, schema acceptance or Classic drawing changed. The gate and its baselines are untouched.
- The reviewer probes three of the seven presets for text that both models accept but that sits outside its box, under one theme override the gate does not use, and reports what it finds without fixing it.

Findings are Critical, Important or Minor with file and line. The reviewer edits nothing. One implementer fixes the findings in one round, and the full gate must pass again.

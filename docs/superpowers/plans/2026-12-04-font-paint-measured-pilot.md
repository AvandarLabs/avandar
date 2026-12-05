# Font System Paint-Measured Conversion: Preparation and Pilot Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Put the conversion gate, runbook and spec wording in place, then convert 15 pilot stock presets from declared slot producers to paint-measured text fit, and measure the result.

**Architecture:** A stock preset draws with its `develop` drawing code. Shared text primitives measure the text they are about to paint with the resolved font, against the budget the drawing site already authors, the box the preset draws for that label, and the canvas. Preflight renders the graphic in Node at sampled frames and collects those measurements. A converted contract carries `renderTextFit: true` and no `getSlots`.

**Tech Stack:** TypeScript, React 19 (server rendering to static SVG markup), node:test, Zod, pnpm workspace, oxlint, oxfmt.

---

## Context every worker needs

- App: `apps/ava-video-producer`. Branch: `feat/font-paint-measured-pilot`, cut from `feat/video-producer-font-system` (pull request 338). All paths below are relative to `apps/ava-video-producer` unless they start with `docs/` or `.temp/`.
- Read first: the repo root `CLAUDE.md`, `apps/ava-video-producer/AGENTS.md`, and, once Task 2 is done, `apps/ava-video-producer/docs/font-system/paint-measured-conversion.md`.
- `develop` drawing code means the tree at commit `61095ec72` (the merge-base with `develop`).
- Five presets are already converted and are the worked examples: metric-counter, network-graph, decision-fork, aid-cargo-mode-handoff, community-coordination-table. Read their commits before converting anything: `14c768342`, `34b8d25e9`, `f7fcf29a2`, `788ffd43e`, `bb4201870`, `1b706f82d`, and the fix `d53579b69`.
- Scope decided by the owner: own-box checks only. A text run must fit its own width and line budget, the box the preset draws for it, and the canvas. Collisions with neighbouring shapes are not checked. Do not use `TextFitObstacles`, `TextFitTranslate`, `TextFitVisible` or `TextFitObstacle`.

## Rules for every task

- Commit on `feat/font-paint-measured-pilot` only. Conventional Commits titles with scope `ava-video-producer`. Use your own model family's commit trailer. Never put session links or Slack links in a commit. Do not push, do not open a pull request.
- Never open, print, copy or create `.env.local` or `.env.video-producer.local`. `pnpm test`, `pnpm typecheck` and `pnpm showcase` inside the app stop at a licence guard when that file is absent. Do not work around the guard. Use instead:
  - one test file at a time, from `apps/ava-video-producer`: `node --import tsx --import ./scripts/yaml/registerYaml.ts --test <file>`
  - type check, from the repo root: `pnpm type-check:video-producer`
  - lint, from the repo root: `pnpm exec oxlint <paths>`
  - format, from `apps/ava-video-producer`: `npx oxfmt <paths>`
- Run type checks, tests and the gate serially, one command at a time. Never the full test suite.
- Functions stay at 45 lines or fewer. Exported symbols get docstrings. No em dashes anywhere. Comments describe the code as it is and never mention a plan, a pilot, a spike or a phase.
- Lint must be clean on every file you add or change. `develop` enforces rules such as `avandar(function-length)`, `avandar(collection-loops)`, `eslint(arrow-body-style)`, `react(no-multi-comp)` and `eslint(max-lines)`. Files restored from `61095ec72` predate those rules, so fix what lint reports in them without changing what they draw.
- Never shorten default copy, change a fixture, or change Classic geometry to make a font pass. Never weaken a check or the gate to make a result pass. A result that does not pass is something to report.
- Keep scratch files under `.temp/paint-measured/` at the repo root (gitignored). Do not commit analysis documents.

## File map

| File | Responsibility | Task |
| --- | --- | --- |
| `scripts/textFit/comparePaintMeasured.mts` (create) | The conversion gate: baseline and compare | 1 |
| `scripts/textFit/compareRenderDriven.mts` (delete) | Superseded comparison script | 1 |
| `docs/font-system/paint-measured-conversion.md` (create) | Runbook for converting one preset | 2 |
| `docs/font-system/render-driven-migration-runbook.md`, `-tiers.md`, `-batches.md`, `-results.md` (delete) | Superseded migration notes | 2 |
| `docs/font-system/spec.md` (modify one paragraph) | States the paint-measured rule | 3 |
| `src/stock/textFit/__tests__/ownBoxStockTextFit.integration.test.tsx` (modify) | One row per converted preset | 4, 5, 6 |
| `src/stock/textFit/__tests__/getRenderedTextFitReport.integration.test.tsx` (modify) | Drops presets that lose their declared oracle | 4 |
| `src/videoTheme/builtInVideoThemes/__tests__/studioFontAdmission.integration.test.ts` (modify) | Drops presets that stop failing from the known-overlap list | 4, 5, 6 |
| Preset folders listed in each batch task (modify, delete) | Drawing code, contract, schema | 4, 5, 6 |

---

### Task 1: Add the conversion gate

help-me-pick: implement L1 (hours=0.5 cause=known material=familiar stakes=none verified=yes)

High-risk: no

**Files:**
- Create: `apps/ava-video-producer/scripts/textFit/comparePaintMeasured.mts`
- Delete: `apps/ava-video-producer/scripts/textFit/compareRenderDriven.mts`

- [ ] **Step 1: Create the gate script**

Create `apps/ava-video-producer/scripts/textFit/comparePaintMeasured.mts` with exactly this content:

```ts
// Gate for converting stock presets to paint-measured text fit.
//
// Run from apps/ava-video-producer. First on the untouched tree:
//   PRESETS=event-bus,bar-race MODE=baseline node --import tsx \
//     --import ./scripts/yaml/registerYaml.ts \
//     scripts/textFit/comparePaintMeasured.mts
// Then after converting those presets:
//   PRESETS=event-bus,bar-race node --import tsx \
//     --import ./scripts/yaml/registerYaml.ts \
//     scripts/textFit/comparePaintMeasured.mts
//
// MODE=baseline records, for every preset, theme and input: the fit verdict
// and its issues, whether drawing throws, the markup hash of every frame
// under the classic theme, and where text sits under the curated themes.
// Inputs are the default input, every fixture, and stress mutations of the
// default input. The default mode recomputes all of that, compares it with
// the record, prints one JSON summary line, and exits 1 when a gate fails.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import type {
  StockPresetId,
  StockRequest,
} from "../../src/stock/contracts/StockContract.types";

/** What one preset, theme and input produced. */
type GateRow = {
  key: string;
  themeId: string;
  inputId: string;
  isShipped: boolean;
  isInvalid: boolean;
  isOk: boolean;
  issues: string[];
  hasDrawThrown: boolean;
  frameHashes: string[];
  textPositions: string[];
};

/** One input to evaluate: a shipped one or a stress mutation. */
type GateInput = { inputId: string; input: unknown; isShipped: boolean };

/** A string or number found in an input, with the path that reaches it. */
type InputLeaf = { path: (string | number)[]; value: string | number };

/** Rows that broke each gate, and rows that pass now but did not before. */
type GateResult = {
  classicMarkup: string[];
  classicVerdict: string[];
  curatedStricter: string[];
  curatedPositions: string[];
  drawsFailingInput: string[];
  throwsOnPassingInput: string[];
  curatedLoosened: { key: string; baselineIssues: string[] }[];
};

type DrawOptions = {
  preset: StockPresetId;
  input: unknown;
  source: unknown;
  frames: readonly number[];
};

type RowOptions = {
  preset: StockPresetId;
  themeId: string;
  snapshot: unknown;
  source: unknown;
  item: GateInput;
};

const ROOT = process.cwd();
const require = createRequire(`${ROOT}/package.json`);
const { createElement } = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
const THEME_IDS = ["classic", "figtree-studio", "inter-studio"] as const;
const ALL_FRAMES = Array.from({ length: 180 }, (_unused, index) => {
  return index;
});
const SAMPLED_FRAMES = [
  0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100, 110, 120, 130, 140, 150, 160, 170,
  179,
];
const POSITION_FRAMES = [0, 30, 60, 90, 120, 150, 179];
const STRESS_LENGTHS = [10, 20, 40, 80];
const TEXT_ELEMENT = /<(text|tspan)\b([^>]*)>([^<]*)/gu;
const GROUP_TRANSFORM = /<g\b[^>]*\btransform="([^"]*)"/gu;
const POSITION_ATTRIBUTES = [
  "x",
  "y",
  "dx",
  "dy",
  "text-anchor",
  "font-size",
  "transform",
];

function _load(path: string) {
  return import(`${ROOT}/src/${path}`);
}

const [
  { stockContracts },
  { getStockRequestTextFitReport },
  { StockGraphic },
  { VideoThemeProvider },
  { BUILT_IN_VIDEO_THEMES },
  { VideoThemeSnapshots },
] = await Promise.all([
  _load("stock/registry/stockContracts"),
  _load("showcase/textFit/getStockRequestTextFitReport"),
  _load("stock/StockGraphic/StockGraphic"),
  _load("videoTheme/VideoThemeProvider/VideoThemeProvider"),
  _load(
    "videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments",
  ),
  _load("videoTheme/VideoThemeSnapshots/VideoThemeSnapshots"),
]);

const presets = (process.env.PRESETS ?? "").split(",").filter(Boolean);
if (!presets.length) {
  throw new Error("Set PRESETS to a comma separated list of preset ids.");
}
const mode = process.env.MODE ?? "compare";
const recordDir = resolve(
  process.env.RECORD_DIR ?? `${ROOT}/../../.temp/paint-measured`,
);
mkdirSync(recordDir, { recursive: true });

function _buildHash(text: string): string {
  return createHash("sha1").update(text).digest("hex").slice(0, 12);
}

function _listLeaves(
  node: unknown,
  path: (string | number)[] = [],
): InputLeaf[] {
  if (typeof node === "string" || typeof node === "number") {
    return [{ path, value: node }];
  }
  if (Array.isArray(node)) {
    return node.flatMap((child, index) => {
      return _listLeaves(child, [...path, index]);
    });
  }
  if (node && typeof node === "object") {
    return Object.entries(node).flatMap(([key, child]) => {
      return _listLeaves(child, [...path, key]);
    });
  }
  return [];
}

function _withLeafValue(
  input: unknown,
  path: readonly (string | number)[],
  value: string | number,
): unknown {
  const copy = structuredClone(input) as Record<string | number, unknown>;
  const parent = path.slice(0, -1).reduce((cursor, key) => {
    return cursor[key] as Record<string | number, unknown>;
  }, copy);
  parent[path[path.length - 1]] = value;
  return copy;
}

/** Oversized variants of one leaf: unbroken words, short words, big numbers. */
function _getStressInputs(defaultInput: unknown, leaf: InputLeaf): GateInput[] {
  const leafId = leaf.path.join(".");
  if (typeof leaf.value === "number") {
    return [
      {
        inputId: `${leafId}=x1000`,
        input: _withLeafValue(defaultInput, leaf.path, leaf.value * 1000),
        isShipped: false,
      },
    ];
  }
  return STRESS_LENGTHS.flatMap((length) => {
    const words = "Wide words "
      .repeat(Math.ceil(length / 11))
      .slice(0, length)
      .trim();
    return [
      { inputId: `${leafId}=W*${length}`, value: "W".repeat(length) },
      { inputId: `${leafId}=words*${length}`, value: words },
    ].map(({ inputId, value }) => {
      return {
        inputId,
        input: _withLeafValue(defaultInput, leaf.path, value),
        isShipped: false,
      };
    });
  });
}

function _getGateInputs(preset: StockPresetId): GateInput[] {
  const contract = stockContracts[preset];
  const fixtures: ReadonlyArray<{ id: string; input: unknown }> =
    contract.fixtures ?? [];
  return [
    { inputId: "__default", input: contract.defaultInput, isShipped: true },
    ...fixtures.map((fixture) => {
      return { inputId: fixture.id, input: fixture.input, isShipped: true };
    }),
    ..._listLeaves(contract.defaultInput).flatMap((leaf) => {
      return _getStressInputs(contract.defaultInput, leaf);
    }),
  ];
}

/** Where every text element sits in one frame, as one comparable string. */
function _buildTextPositions(markup: string): string {
  const texts = [...markup.matchAll(TEXT_ELEMENT)].map((match) => {
    const attributes = POSITION_ATTRIBUTES.map((name) => {
      const found = match[2].match(new RegExp(`\\b${name}="([^"]*)"`, "u"));
      return found?.[1] ?? "";
    });
    return [match[1], ...attributes, match[3]].join("|");
  });
  const groups = [...markup.matchAll(GROUP_TRANSFORM)].map((match) => {
    return match[1];
  });
  return _buildHash([...texts, groups.join(";")].join("\n"));
}

/** Draws the frames in order and stops at the first one that throws. */
function _drawFrames({ preset, input, source, frames }: Readonly<DrawOptions>) {
  const markups: string[] = [];
  const hasDrawnAll = frames.every((frame) => {
    try {
      markups.push(
        renderToStaticMarkup(
          createElement(VideoThemeProvider, {
            source,
            element: "none",
            children: createElement(StockGraphic, {
              preset,
              input,
              frame,
              schemaVersion: 1,
            }),
          }),
        ),
      );
      return true;
    } catch {
      return false;
    }
  });
  return { markups, hasDrawThrown: !hasDrawnAll };
}

function _getFramesForRow(options: Readonly<RowOptions>): readonly number[] {
  if (!options.item.isShipped) {
    return SAMPLED_FRAMES;
  }
  return options.themeId === "classic" ? ALL_FRAMES : POSITION_FRAMES;
}

function _getRow(options: Readonly<RowOptions>): GateRow {
  const { preset, themeId, snapshot, source, item } = options;
  const request = { preset, schemaVersion: 1, input: item.input };
  const report = getStockRequestTextFitReport({
    request: request as StockRequest,
    theme: snapshot,
    revision: "gate",
    item: preset,
    overrideIds: [preset],
  });
  const issues: string[] = report.issues.map(
    (issue: { slotId: string; reason: string }) => {
      return `${issue.slotId.replace(/^stock:[^:]+::/u, "")}|${issue.reason}`;
    },
  );
  const drawn = _drawFrames({
    preset,
    input: item.input,
    source,
    frames: _getFramesForRow(options),
  });
  const isClassic = themeId === "classic";
  return {
    key: `${themeId}|${item.inputId}`,
    themeId,
    inputId: item.inputId,
    isShipped: item.isShipped,
    isInvalid: issues.some((issue) => {
      return issue.endsWith("|invalid-input");
    }),
    isOk: report.ok,
    issues: [...new Set(issues)].sort(),
    hasDrawThrown: drawn.hasDrawThrown,
    frameHashes:
      item.isShipped && isClassic ? drawn.markups.map(_buildHash) : [],
    textPositions:
      item.isShipped && !isClassic
        ? drawn.markups.map(_buildTextPositions)
        : [],
  };
}

function _getRows(preset: StockPresetId): GateRow[] {
  const inputs = _getGateInputs(preset);
  return THEME_IDS.flatMap((themeId) => {
    const snapshot = VideoThemeSnapshots.fromLibrary({
      library: BUILT_IN_VIDEO_THEMES,
      themeId,
    });
    const source = VideoThemeSnapshots.toSource({
      snapshot,
      overrideIds: [preset],
    });
    return inputs.map((item) => {
      return _getRow({ preset, themeId, snapshot, source, item });
    });
  });
}

function _isSameList(left: readonly string[], right: readonly string[]) {
  return left.length === right.length && left.join() === right.join();
}

/** Adds one row's broken gates to the result. */
function _checkRow(
  result: GateResult,
  before: Readonly<GateRow>,
  after: Readonly<GateRow>,
): void {
  const isClassic = after.themeId === "classic";
  const isComparable = !(before.isInvalid && after.isInvalid);
  if (isClassic && !_isSameList(before.frameHashes, after.frameHashes)) {
    result.classicMarkup.push(after.key);
  }
  if (isClassic && isComparable && before.isOk !== after.isOk) {
    result.classicVerdict.push(after.key);
  }
  if (!isClassic && isComparable && before.isOk && !after.isOk) {
    result.curatedStricter.push(after.key);
  }
  if (!isClassic && isComparable && !before.isOk && after.isOk) {
    result.curatedLoosened.push({
      key: after.key,
      baselineIssues: before.issues,
    });
  }
  const hasBothDrawn = !before.hasDrawThrown && !after.hasDrawThrown;
  if (hasBothDrawn && !_isSameList(before.textPositions, after.textPositions)) {
    result.curatedPositions.push(after.key);
  }
  if (!after.isInvalid && !after.isOk && !after.hasDrawThrown) {
    result.drawsFailingInput.push(after.key);
  }
  if (after.isOk && after.hasDrawThrown) {
    result.throwsOnPassingInput.push(after.key);
  }
}

function _compareRows(
  baseline: readonly GateRow[],
  current: readonly GateRow[],
): GateResult {
  const result: GateResult = {
    classicMarkup: [],
    classicVerdict: [],
    curatedStricter: [],
    curatedPositions: [],
    drawsFailingInput: [],
    throwsOnPassingInput: [],
    curatedLoosened: [],
  };
  const currentByKey = new Map(
    current.map((row) => {
      return [row.key, row] as const;
    }),
  );
  baseline.forEach((before) => {
    const after = currentByKey.get(before.key);
    if (!after) {
      result.classicVerdict.push(`${before.key} (missing now)`);
      return;
    }
    _checkRow(result, before, after);
  });
  return result;
}

function _countFailures(result: Readonly<GateResult>): number {
  return (
    result.classicMarkup.length +
    result.classicVerdict.length +
    result.curatedStricter.length +
    result.curatedPositions.length +
    result.drawsFailingInput.length +
    result.throwsOnPassingInput.length
  );
}

/** Records the baseline for a preset, or compares the preset against it. */
function _runPreset(preset: StockPresetId) {
  const baselineFile = `${recordDir}/${preset}.baseline.json`;
  const rows = _getRows(preset);
  if (mode === "baseline") {
    writeFileSync(baselineFile, JSON.stringify(rows));
    return { rows: rows.length, recorded: true };
  }
  if (!existsSync(baselineFile)) {
    console.log(`NO BASELINE ${preset}: run MODE=baseline first`);
    return { rows: rows.length, failures: 1 };
  }
  const baseline: GateRow[] = JSON.parse(readFileSync(baselineFile, "utf8"));
  const result = _compareRows(baseline, rows);
  writeFileSync(
    `${recordDir}/${preset}.compare.json`,
    JSON.stringify(result, undefined, 1),
  );
  return {
    rows: rows.length,
    failures: _countFailures(result),
    classicMarkup: result.classicMarkup.length,
    classicVerdict: result.classicVerdict.length,
    curatedStricter: result.curatedStricter.length,
    curatedPositions: result.curatedPositions.length,
    drawsFailingInput: result.drawsFailingInput.length,
    throwsOnPassingInput: result.throwsOnPassingInput.length,
    curatedLoosened: result.curatedLoosened.length,
  };
}

const summary = Object.fromEntries(
  presets.map((preset) => {
    if (!(preset in stockContracts)) {
      console.log(`NO PRESET ${preset}`);
      return [preset, { rows: 0, failures: 1 }];
    }
    return [preset, _runPreset(preset as StockPresetId)];
  }),
);
console.log(JSON.stringify({ mode, summary }));
const hasFailure = Object.values(summary).some((row) => {
  return "failures" in row && row.failures > 0;
});
if (hasFailure) {
  process.exitCode = 1;
}
```

- [ ] **Step 2: Record a baseline and compare the untouched tree against it**

Run from `apps/ava-video-producer`:

```bash
PRESETS=metric-counter,event-bus MODE=baseline node --import tsx --import ./scripts/yaml/registerYaml.ts scripts/textFit/comparePaintMeasured.mts
PRESETS=metric-counter,event-bus node --import tsx --import ./scripts/yaml/registerYaml.ts scripts/textFit/comparePaintMeasured.mts; echo "exit $?"
```

Expected: the first command ends with `{"mode":"baseline","summary":{"metric-counter":{"rows":99,"recorded":true},"event-bus":{"rows":180,"recorded":true}}}`. The second ends with a line where both presets show `"failures":0`, then `exit 0`.

- [ ] **Step 3: Prove the gate can fail**

Run from `apps/ava-video-producer`:

```bash
node -e 'const fs=require("fs");const f="../../.temp/paint-measured/metric-counter.baseline.json";const rows=JSON.parse(fs.readFileSync(f));const row=rows.find((r)=>r.themeId==="classic"&&r.isShipped);row.frameHashes[5]="tampered";fs.writeFileSync(f,JSON.stringify(rows));'
PRESETS=metric-counter node --import tsx --import ./scripts/yaml/registerYaml.ts scripts/textFit/comparePaintMeasured.mts; echo "exit $?"
PRESETS=metric-counter MODE=baseline node --import tsx --import ./scripts/yaml/registerYaml.ts scripts/textFit/comparePaintMeasured.mts
```

Expected: the second command reports `"failures":1,"classicMarkup":1` and `exit 1`. The third restores a clean baseline.

- [ ] **Step 4: Delete the superseded script**

```bash
git rm apps/ava-video-producer/scripts/textFit/compareRenderDriven.mts
grep -rn "compareRenderDriven" apps/ava-video-producer --include='*.ts' --include='*.tsx' --include='*.mts' --include='*.json'
```

Expected: the grep prints nothing. Documentation that names the old script is replaced in Task 2.

- [ ] **Step 5: Lint, format and type check**

```bash
cd apps/ava-video-producer && npx oxfmt scripts/textFit/comparePaintMeasured.mts && cd ../..
pnpm exec oxlint apps/ava-video-producer/scripts/textFit/comparePaintMeasured.mts
pnpm type-check:video-producer
```

Expected: oxlint reports no errors and the type check exits 0. If oxlint reports a finding, fix it without changing what the script records or compares, then repeat Step 2.

- [ ] **Step 6: Commit**

```bash
git add apps/ava-video-producer/scripts/textFit
git commit -m "chore(ava-video-producer): add the paint-measured conversion gate"
```

---

### Task 2: Replace the migration notes with the conversion runbook

help-me-pick: implement L2 (hours=0.3 cause=known material=familiar stakes=none verified=no)

High-risk: no

**Files:**
- Create: `apps/ava-video-producer/docs/font-system/paint-measured-conversion.md`
- Delete: `apps/ava-video-producer/docs/font-system/render-driven-migration-runbook.md`, `render-driven-migration-tiers.md`, `render-driven-migration-batches.md`, `render-driven-migration-results.md`

- [ ] **Step 1: Delete the superseded notes**

```bash
git rm apps/ava-video-producer/docs/font-system/render-driven-migration-runbook.md apps/ava-video-producer/docs/font-system/render-driven-migration-tiers.md apps/ava-video-producer/docs/font-system/render-driven-migration-batches.md apps/ava-video-producer/docs/font-system/render-driven-migration-results.md
```

- [ ] **Step 2: Create the runbook**

Create `apps/ava-video-producer/docs/font-system/paint-measured-conversion.md` with exactly this content:

````markdown
# Converting a stock preset to paint-measured text fit

A converted preset draws with its `develop` drawing code, checks text where it is painted, and has no declared slot producer. This is the procedure for one preset. Run every command from `apps/ava-video-producer` unless it says otherwise.

## What a converted preset looks like

- Its contract spreads `makeLegacyContractFromDefinition(...)` and adds `renderTextFit: true`. It has no `textLayout` and no `getSlots`. See `src/stock/presets/NetworkGraph/NetworkGraph.contract.ts`.
- Its input schema is structural: lengths, shape, enums, references. It has no width refinement.
- Its drawing files match `develop` except where a text site needs a hint, a Classic reference width, or a lint fix.
- It has one row in `src/stock/textFit/__tests__/ownBoxStockTextFit.integration.test.tsx` and no slot tests under `src/stock/__tests__`.

## Checks at a drawing site

- A text primitive (`Text`, `FitText`, `Pill`, `Eyebrow`, `Caption`, `CircleNode`, `StockLabel`, `MeasuredSvgText`) reports what it paints when preflight renders it, and throws while drawing when a hinted run does not fit.
- An un-hinted `Text` is one line checked against the canvas. Where `develop` already passes a width and a line count to `FitText`, that is the budget. Do not restate it.
- Add a `fit` hint (`src/stock/textFit/textFit.types.ts`) where a label sits inside a box the preset draws for it: `bounds` or `container` for the box, `slotId` and `fieldPath` so a failure names the input field.
- Every width gate `develop` had in the schema (a `createLabelSchema` call with `bounds`, or any Arial width refinement) must be restated at the drawing site as `classicReference` with the same font size and width. Classic must reject exactly where `develop` rejected.
- Animated text (counters, typed text) lists every state it can take in `envelopeTexts`.
- Neighbouring shapes are not checked. Do not use `TextFitObstacles`, `TextFitTranslate`, `TextFitVisible` or `TextFitObstacle`.

## Procedure

1. Record the baseline before any edit, on the untouched tree:
   `PRESETS=<ids> MODE=baseline node --import tsx --import ./scripts/yaml/registerYaml.ts scripts/textFit/comparePaintMeasured.mts`
   Never record a baseline after editing the preset.
2. List the width gates in the preset's `develop` schema: `git show 61095ec72:apps/ava-video-producer/src/stock/presets/<Name>/<Name>.schema.ts`. Write them down. Step 6 restates each one.
3. Restore the drawing files from `develop`: `git checkout 61095ec72 -- <paths>` for files that existed there. Keep the branch's contract, schema, fixtures, metadata and controls files.
4. Delete what the branch added for the slot model in that preset: the slot producer and everything only it imports, `*CheckedLabel.tsx` copies, slot contexts, text-geometry, obstacle, clearance and pose files.
5. Opt the contract in: remove `textLayout`, add `renderTextFit: true`, and point `inputSchema` at the structural schema.
6. Make the restored code compile and draw. Add hints and Classic reference widths as described above. Keep a note of every line that differs from `develop` and why.
7. Delete the preset's slot tests under `src/stock/__tests__` and inside the preset folder. Where a harness or fixture file there serves several presets, remove only this preset from it.
8. Add the preset to `REJECTED_FIXTURES` in `src/stock/textFit/__tests__/ownBoxStockTextFit.integration.test.tsx`, with the ids of the fixtures the curated themes must reject.
9. Run the gate: `PRESETS=<ids> node --import tsx --import ./scripts/yaml/registerYaml.ts scripts/textFit/comparePaintMeasured.mts`
10. Run the table test, the preset's own tests, and `src/videoTheme/builtInVideoThemes/__tests__/studioFontAdmission.integration.test.ts`. When that last test reports a resolved known overlap, remove the preset from `KNOWN_SVG_OVERLAP_PRESETS` as its message says.
11. Type check from the repo root with `pnpm type-check:video-producer`, and lint the files you touched with `pnpm exec oxlint <paths>`.

## The gate

`scripts/textFit/comparePaintMeasured.mts` evaluates the default input, every fixture, and stress mutations of the default input (every string set to 10, 20, 40 and 80 characters as one unbroken word and as short words, every number multiplied by 1000) under `classic`, `figtree-studio` and `inter-studio`. It writes `.temp/paint-measured/<preset>.compare.json` at the repo root and exits 1 when any of these is not empty:

| Field | Meaning |
| --- | --- |
| `classicMarkup` | Classic markup changed on some frame of a shipped input |
| `classicVerdict` | Classic accepts or rejects an input differently |
| `curatedStricter` | A curated theme rejects an input it used to accept |
| `curatedPositions` | Text moved under a curated theme |
| `drawsFailingInput` | Preflight rejects an input that drawing still paints |
| `throwsOnPassingInput` | Preflight accepts an input that drawing refuses |

`curatedLoosened` does not fail the gate. It lists inputs a curated theme used to reject and now accepts, with the slot and reason the old model named. Classify every entry: a neighbour-clearance rule (dropped on purpose), or an own-box overflow the new check should have caught, which is a defect to fix.

## When a preset does not fit this procedure

Some presets position drawing from measured text: a caret after typed text, an underline under a citation, a grid of extracted cells. They need the measured run while drawing, which `MeasuredSvgText` and `measureSlotForPaint` provide. If a preset cannot pass the gate without rebuilding a model of its own drawing, stop on that preset, leave it on its declared slots, and report what it needs.
````

- [ ] **Step 3: Check nothing else points at the deleted notes**

```bash
grep -rn "render-driven-migration" apps/ava-video-producer docs --include='*.md' --include='*.ts' --include='*.tsx' --include='*.mts'
```

Expected: no output. If a document links one of the deleted files, point the link at `paint-measured-conversion.md`.

- [ ] **Step 4: Commit**

```bash
git add apps/ava-video-producer/docs/font-system
git commit -m "docs(ava-video-producer): replace the migration notes with the paint-measured runbook"
```

---

### Task 3: Amend the spec paragraph that requires declared slots

help-me-pick: implement L1 (hours=0.2 cause=known material=familiar stakes=none verified=no)

High-risk: no

**Files:**
- Modify: `apps/ava-video-producer/docs/font-system/spec.md` (one paragraph under "Theme flow and validation")

- [ ] **Step 1: Replace the paragraph**

In `apps/ava-video-producer/docs/font-system/spec.md`, find the paragraph that begins `Separate structural validation from geometric validation.` and ends `to draw the lines that preflight returns.` Replace that whole paragraph with exactly this one. Keep the blank lines around it.

```markdown
Separate structural validation from geometric validation. Zod keeps lengths, shape, enums, newline restrictions, and content semantics. Move the 53 fixed-width schema refinements to the drawing sites that paint the text, as Classic reference widths on the text primitive. Do not leave an Arial gate before theme-aware validation, since it would wrongly reject text that fits a narrower face. Check text where it is painted: each shared text primitive measures the run it is about to draw with the resolved font, against the width and line budget the drawing site already authors, the box the preset draws for that label when it has one, and the canvas. A drawing site states that box with a local hint and gives each checked run a stable field identity. Preflight renders the graphic in Node at sampled frames, without Remotion or a browser, and collects those measurements. Drawing refuses the same input when no preflight ran. Include the 53 schema checks, the renderer-only traversal check, and fitted text beyond the legacy contracts. Collisions between a label and neighbouring shapes are not checked. Cover conditional text by input and animated text by its full reveal or formatted-state envelope. Keep all dimensions in the graphic's authored viewBox or the stage's canvas until final display scaling. Require a failing boundary fixture to name the same field in editor and CLI, and a passing fixture to draw the lines that preflight measured. While presets are being converted, a preset may still supply a declared slot producer. A contract marked `renderTextFit` has none.
```

- [ ] **Step 2: Check the old wording is gone**

```bash
grep -n "pure layout function\|without mounting React or sampling frames" apps/ava-video-producer/docs/font-system/spec.md
```

Expected: no output.

- [ ] **Step 3: Commit**

```bash
git add apps/ava-video-producer/docs/font-system/spec.md
git commit -m "docs(ava-video-producer): state the paint-measured text rule in the font spec"
```

---

### Task 4: Pilot batch A (shared-primitive presets and the first holdout)

help-me-pick: implement L3 (hours=8 cause=unknown material=unfamiliar stakes=none verified=yes)

High-risk: no

Presets: `event-bus`, `bar-race`, `code-focus`, `terminal-type`, `argument-bridge`.

Why these: the first four had Arial width gates in their `develop` schemas, which is where the earlier defect appeared. `event-bus` and `bar-race` already report through text primitives. `code-focus`, `terminal-type` and `argument-bridge` report nothing to the collector today. `terminal-type` positions a caret from typed text and is one of two presets chosen to test whether such presets convert at all. `argument-bridge` is on the known-overlap list without having obstacles.

**Files:**
- Modify or delete: `src/stock/graphics-data/EventBus/`, `src/stock/presets/EventBus/`, `src/stock/graphics-charts/BarRace/`, `src/stock/presets/BarRace/`, `src/stock/graphics-code/CodeFocus/`, `src/stock/presets/CodeFocus/`, `src/stock/graphics-code/TerminalType/`, `src/stock/presets/TerminalType/`, `src/stock/presets/ArgumentBridge/`
- Modify: `src/stock/textFit/__tests__/ownBoxStockTextFit.integration.test.tsx`, `src/stock/textFit/__tests__/getRenderedTextFitReport.integration.test.tsx`, `src/videoTheme/builtInVideoThemes/__tests__/studioFontAdmission.integration.test.ts`
- Delete: slot tests and harness entries for these five under `src/stock/__tests__/`

- [ ] **Step 1: Record the baseline on the untouched tree**

Run from `apps/ava-video-producer`:

```bash
PRESETS=event-bus,bar-race,code-focus,terminal-type,argument-bridge MODE=baseline node --import tsx --import ./scripts/yaml/registerYaml.ts scripts/textFit/comparePaintMeasured.mts
```

Expected: one summary line with `"recorded":true` for each of the five.

- [ ] **Step 2: Write the failing table rows**

In `src/stock/textFit/__tests__/ownBoxStockTextFit.integration.test.tsx`, add the five presets to `REJECTED_FIXTURES`. For each, list the fixture ids whose baseline row is not ok under `figtree-studio` or `inter-studio` for a reason other than neighbour clearance. Read them from the baseline:

```bash
node -e 'const fs=require("fs");for(const p of ["event-bus","bar-race","code-focus","terminal-type","argument-bridge"]){const rows=JSON.parse(fs.readFileSync("../../.temp/paint-measured/"+p+".baseline.json"));console.log(p,rows.filter((r)=>r.isShipped&&r.themeId!=="classic"&&!r.isOk).map((r)=>r.key+" "+r.issues.join(",")));}'
```

Start each preset with an empty list, as `"event-bus": [],`, and add a fixture id only when Step 5 shows the curated themes still reject it.

Run: `node --import tsx --import ./scripts/yaml/registerYaml.ts --test src/stock/textFit/__tests__/ownBoxStockTextFit.integration.test.tsx`
Expected: FAIL for the five new presets on `assert.equal(contract.textLayout, undefined)`.

- [ ] **Step 3: Convert each preset, simplest first**

Order: `event-bus`, `bar-race`, `code-focus`, `argument-bridge`, `terminal-type`. For each one follow the Procedure in `docs/font-system/paint-measured-conversion.md`, steps 2 to 8:

1. List the width gates in its `develop` schema with `git show 61095ec72:apps/ava-video-producer/src/stock/presets/<Name>/<Name>.schema.ts`.
2. Restore its drawing files with `git checkout 61095ec72 -- <paths>`, keeping the branch's contract, schema, fixtures, metadata and controls files.
3. Delete the slot producer, everything only it imports, and any `*CheckedLabel.tsx`, slot context, text-geometry, obstacle, clearance or pose file in the preset.
4. In the contract, remove `textLayout`, add `renderTextFit: true`, and use the structural schema as `inputSchema`, as `src/stock/presets/NetworkGraph/NetworkGraph.contract.ts` does.
5. Make it compile and draw. Add `fit` hints where a label has its own box, and restate every `develop` width gate as `classicReference` at the drawing site. `src/stock/graphics-common/CircleNode/NodeLabels.tsx` and `src/stock/graphics-charts/MetricCounter/getMetricFigureFit.ts` show both.
6. For `bar-race` and `terminal-type`, list every state the animated text can take in `envelopeTexts`.
7. Delete the preset's slot tests under `src/stock/__tests__/`, and remove only this preset from any harness or fixture file there that serves other presets too.
8. Remove `event-bus` and `bar-race` from `RENDER_DRIVEN_PRESETS` in `src/stock/textFit/__tests__/getRenderedTextFitReport.integration.test.tsx`. They no longer have a declared oracle.

`terminal-type` draws a caret after the typed prefix. It needs the measured run while drawing. Use `measureSlotForPaint` (`src/stock/textFit/measureSlotForPaint.ts`) or `MeasuredSvgText` (`src/stock/graphics-common/MeasuredSvgText.tsx`). If it cannot pass the gate without a model of its own drawing, restore it to its state at the start of this task, leave it on declared slots, and report exactly what it needs.

- [ ] **Step 4: Run the gate**

Run from `apps/ava-video-producer`:

```bash
PRESETS=event-bus,bar-race,code-focus,terminal-type,argument-bridge node --import tsx --import ./scripts/yaml/registerYaml.ts scripts/textFit/comparePaintMeasured.mts; echo "exit $?"
```

Expected: `"failures":0` for every converted preset and `exit 0`. Fix the preset until it does. Do not edit the gate or the baseline.

- [ ] **Step 5: Classify what the curated themes now accept**

```bash
node -e 'const fs=require("fs");for(const p of ["event-bus","bar-race","code-focus","terminal-type","argument-bridge"]){const r=JSON.parse(fs.readFileSync("../../.temp/paint-measured/"+p+".compare.json"));console.log(p,JSON.stringify(r.curatedLoosened));}'
```

For every entry decide: a neighbour-clearance rule (dropped on purpose), or an own-box overflow the new check should have caught. An own-box overflow is a defect: fix the hint and return to Step 4. `argument-bridge` has no obstacles, so look closely at why its default was rejected before. Then set each preset's list in `REJECTED_FIXTURES` to the fixtures the curated themes still reject.

- [ ] **Step 6: Run the tests, one command at a time**

```bash
node --import tsx --import ./scripts/yaml/registerYaml.ts --test src/stock/textFit/__tests__/ownBoxStockTextFit.integration.test.tsx
node --import tsx --import ./scripts/yaml/registerYaml.ts --test src/stock/textFit/__tests__/getRenderedTextFitReport.integration.test.tsx
node --import tsx --import ./scripts/yaml/registerYaml.ts --test src/videoTheme/builtInVideoThemes/__tests__/studioFontAdmission.integration.test.ts
grep -rlE "event-bus|bar-race|code-focus|terminal-type|argument-bridge|EventBus|BarRace|CodeFocus|TerminalType|ArgumentBridge" src scripts --include='*.test.ts' --include='*.test.tsx'
```

Run each file the grep lists the same way. Expected: every file reports `fail 0`. When the admission test fails with "resolved known overlaps", remove the named preset from `KNOWN_SVG_OVERLAP_PRESETS` in that test and run it again. A test that fails because `src/gallery/theme-colors.json` is missing fails for an environment reason on this machine: report it, do not fix it.

- [ ] **Step 7: Type check and lint**

From the repo root:

```bash
pnpm type-check:video-producer
pnpm exec oxlint apps/ava-video-producer/src/stock/graphics-data/EventBus apps/ava-video-producer/src/stock/presets/EventBus apps/ava-video-producer/src/stock/graphics-charts/BarRace apps/ava-video-producer/src/stock/presets/BarRace apps/ava-video-producer/src/stock/graphics-code/CodeFocus apps/ava-video-producer/src/stock/presets/CodeFocus apps/ava-video-producer/src/stock/graphics-code/TerminalType apps/ava-video-producer/src/stock/presets/TerminalType apps/ava-video-producer/src/stock/presets/ArgumentBridge apps/ava-video-producer/src/stock/textFit
```

Expected: exit 0 and no lint errors. After a lint fix in a drawing file, run Step 4 again.

- [ ] **Step 8: Commit, one commit per preset**

```bash
git add -A apps/ava-video-producer
git commit -m "refactor(ava-video-producer): measure event bus text where it draws"
```

Use the matching title for each preset. Commit shared test changes with the last preset of the batch.

- [ ] **Step 9: Report**

Per preset: converted or left on declared slots, files and lines against `develop` from `git diff --shortstat 61095ec72 HEAD -- <paths>`, the `develop` width gates and where each was restated, the final gate line, every `curatedLoosened` entry with its class, and the last lines of each test and type-check command.

---

### Task 5: Pilot batch B (context-lookup presets and the second holdout)

help-me-pick: implement L3 (hours=8 cause=unknown material=unfamiliar stakes=none verified=yes)

High-risk: no

Presets: `paired-contrast`, `geometry-detail-budget`, `provenance-peelback`, `contribution-weave`, `capability-matrix`.

Why these: `paired-contrast`, `contribution-weave` and `capability-matrix` read their slots from a context provider, as 133 presets do. `contribution-weave` is the smallest preset with obstacles and a pose timeline. `geometry-detail-budget` shows a counter state. `provenance-peelback` draws citation underlines from measured lines and is the second preset chosen to test whether such presets convert at all.

**Files:**
- Modify or delete: `src/stock/presets/PairedContrast/`, `src/stock/presets/GeometryDetailBudget/`, `src/stock/presets/ProvenancePeelback/`, `src/stock/presets/ContributionWeave/`, `src/stock/presets/CapabilityMatrix/`
- Modify: `src/stock/textFit/__tests__/ownBoxStockTextFit.integration.test.tsx`, `src/videoTheme/builtInVideoThemes/__tests__/studioFontAdmission.integration.test.ts`
- Delete: slot tests and harness entries for these five under `src/stock/__tests__/`

- [ ] **Step 1: Record the baseline on the untouched tree**

Run from `apps/ava-video-producer`:

```bash
PRESETS=paired-contrast,geometry-detail-budget,provenance-peelback,contribution-weave,capability-matrix MODE=baseline node --import tsx --import ./scripts/yaml/registerYaml.ts scripts/textFit/comparePaintMeasured.mts
```

Expected: one summary line with `"recorded":true` for each of the five.

- [ ] **Step 2: Write the failing table rows**

In `src/stock/textFit/__tests__/ownBoxStockTextFit.integration.test.tsx`, add the five presets to `REJECTED_FIXTURES`, each with an empty list, as `"paired-contrast": [],`.

Run: `node --import tsx --import ./scripts/yaml/registerYaml.ts --test src/stock/textFit/__tests__/ownBoxStockTextFit.integration.test.tsx`
Expected: FAIL for the five new presets on `assert.equal(contract.textLayout, undefined)`.

- [ ] **Step 3: Convert each preset, simplest first**

Order: `paired-contrast`, `geometry-detail-budget`, `capability-matrix`, `contribution-weave`, `provenance-peelback`. For each one follow the Procedure in `docs/font-system/paint-measured-conversion.md`, steps 2 to 8:

1. List the width gates in its `develop` schema with `git show 61095ec72:apps/ava-video-producer/src/stock/presets/<Name>/<Name>.schema.ts`.
2. Restore its drawing files with `git checkout 61095ec72 -- <paths>`, keeping the branch's contract, schema, fixtures, metadata and controls files.
3. Delete the slot producer, everything only it imports, and any `*CheckedLabel.tsx`, slot context, text-geometry, obstacle, clearance or pose file in the preset. The restored drawing code has no `StockTextSlotsContext.Provider`, so nothing should import these afterwards.
4. In the contract, remove `textLayout`, add `renderTextFit: true`, and use the structural schema as `inputSchema`, as `src/stock/presets/NetworkGraph/NetworkGraph.contract.ts` does.
5. Make it compile and draw. Add `fit` hints where a label has its own box, and restate every `develop` width gate as `classicReference` at the drawing site.
6. For `geometry-detail-budget`, list every state the counter can take in `envelopeTexts`.
7. Delete the preset's slot tests under `src/stock/__tests__/`, and remove only this preset from any harness or fixture file there that serves other presets too.

`provenance-peelback` draws an underline under each cited line. It needs the measured lines while drawing. Use `measureSlotForPaint` or `MeasuredSvgText`. If it cannot pass the gate without a model of its own drawing, restore it to its state at the start of this task, leave it on declared slots, and report exactly what it needs.

- [ ] **Step 4: Run the gate**

Run from `apps/ava-video-producer`:

```bash
PRESETS=paired-contrast,geometry-detail-budget,provenance-peelback,contribution-weave,capability-matrix node --import tsx --import ./scripts/yaml/registerYaml.ts scripts/textFit/comparePaintMeasured.mts; echo "exit $?"
```

Expected: `"failures":0` for every converted preset and `exit 0`. Fix the preset until it does. Do not edit the gate or the baseline.

- [ ] **Step 5: Classify what the curated themes now accept**

```bash
node -e 'const fs=require("fs");for(const p of ["paired-contrast","geometry-detail-budget","provenance-peelback","contribution-weave","capability-matrix"]){const r=JSON.parse(fs.readFileSync("../../.temp/paint-measured/"+p+".compare.json"));console.log(p,JSON.stringify(r.curatedLoosened));}'
```

For every entry decide: a neighbour-clearance rule (dropped on purpose), or an own-box overflow the new check should have caught. An own-box overflow is a defect: fix the hint and return to Step 4. Then set each preset's list in `REJECTED_FIXTURES` to the fixtures the curated themes still reject.

- [ ] **Step 6: Run the tests, one command at a time**

```bash
node --import tsx --import ./scripts/yaml/registerYaml.ts --test src/stock/textFit/__tests__/ownBoxStockTextFit.integration.test.tsx
node --import tsx --import ./scripts/yaml/registerYaml.ts --test src/videoTheme/builtInVideoThemes/__tests__/studioFontAdmission.integration.test.ts
grep -rlE "paired-contrast|geometry-detail-budget|provenance-peelback|contribution-weave|capability-matrix|PairedContrast|GeometryDetailBudget|ProvenancePeelback|ContributionWeave|CapabilityMatrix" src scripts --include='*.test.ts' --include='*.test.tsx'
```

Run each file the grep lists the same way. Expected: every file reports `fail 0`. When the admission test fails with "resolved known overlaps", remove the named preset from `KNOWN_SVG_OVERLAP_PRESETS` in that test and run it again. A test that fails because `src/gallery/theme-colors.json` is missing fails for an environment reason on this machine: report it, do not fix it.

- [ ] **Step 7: Type check and lint**

From the repo root:

```bash
pnpm type-check:video-producer
pnpm exec oxlint apps/ava-video-producer/src/stock/presets/PairedContrast apps/ava-video-producer/src/stock/presets/GeometryDetailBudget apps/ava-video-producer/src/stock/presets/ProvenancePeelback apps/ava-video-producer/src/stock/presets/ContributionWeave apps/ava-video-producer/src/stock/presets/CapabilityMatrix apps/ava-video-producer/src/stock/textFit
```

Expected: exit 0 and no lint errors. After a lint fix in a drawing file, run Step 4 again.

- [ ] **Step 8: Commit, one commit per preset**

```bash
git add -A apps/ava-video-producer
git commit -m "refactor(ava-video-producer): measure paired contrast text where it draws"
```

Use the matching title for each preset. Commit shared test changes with the last preset of the batch.

- [ ] **Step 9: Report**

Per preset: converted or left on declared slots, files and lines against `develop` from `git diff --shortstat 61095ec72 HEAD -- <paths>`, the `develop` width gates and where each was restated, the final gate line, every `curatedLoosened` entry with its class, and the last lines of each test and type-check command.

---

### Task 6: Pilot batch C (transforms, native SVG text, obstacles and timelines)

help-me-pick: implement L3 (hours=8 cause=unknown material=unfamiliar stakes=none verified=yes)

High-risk: no

Presets: `cell-normalization`, `qualify-apparent-conflict`, `contact-window-overlap`, `convoy-route-detour`, `retail-shelf-replenishment`.

Why these: all five are in the largest tier, which holds 121 of the 165 remaining presets. `cell-normalization`, `qualify-apparent-conflict` and `convoy-route-detour` paint native SVG text inside transformed groups. `convoy-route-detour` also lays text out from measured lines. `qualify-apparent-conflict` and `contact-window-overlap` are on the known-overlap list, the first without obstacles and the second with them. `retail-shelf-replenishment` has animated states and is the largest of the fifteen.

**Files:**
- Modify or delete: `src/stock/presets/CellNormalization/`, `src/stock/presets/QualifyApparentConflict/`, `src/stock/presets/ContactWindowOverlap/`, `src/stock/presets/ConvoyRouteDetour/`, `src/stock/presets/RetailShelfReplenishment/`
- Modify: `src/stock/textFit/__tests__/ownBoxStockTextFit.integration.test.tsx`, `src/videoTheme/builtInVideoThemes/__tests__/studioFontAdmission.integration.test.ts`
- Delete: slot tests and harness entries for these five under `src/stock/__tests__/`

- [ ] **Step 1: Record the baseline on the untouched tree**

Run from `apps/ava-video-producer`:

```bash
PRESETS=cell-normalization,qualify-apparent-conflict,contact-window-overlap,convoy-route-detour,retail-shelf-replenishment MODE=baseline node --import tsx --import ./scripts/yaml/registerYaml.ts scripts/textFit/comparePaintMeasured.mts
```

Expected: one summary line with `"recorded":true` for each of the five.

- [ ] **Step 2: Write the failing table rows**

In `src/stock/textFit/__tests__/ownBoxStockTextFit.integration.test.tsx`, add the five presets to `REJECTED_FIXTURES`, each with an empty list, as `"cell-normalization": [],`.

Run: `node --import tsx --import ./scripts/yaml/registerYaml.ts --test src/stock/textFit/__tests__/ownBoxStockTextFit.integration.test.tsx`
Expected: FAIL for the five new presets on `assert.equal(contract.textLayout, undefined)`.

- [ ] **Step 3: Convert each preset, simplest first**

Order: `cell-normalization`, `contact-window-overlap`, `qualify-apparent-conflict`, `convoy-route-detour`, `retail-shelf-replenishment`. For each one follow the Procedure in `docs/font-system/paint-measured-conversion.md`, steps 2 to 8:

1. List the width gates in its `develop` schema with `git show 61095ec72:apps/ava-video-producer/src/stock/presets/<Name>/<Name>.schema.ts`.
2. Restore its drawing files with `git checkout 61095ec72 -- <paths>`, keeping the branch's contract, schema, fixtures, metadata and controls files.
3. Delete the slot producer, everything only it imports, and any `*CheckedLabel.tsx`, slot context, text-geometry, obstacle, clearance or pose file in the preset.
4. In the contract, remove `textLayout`, add `renderTextFit: true`, and use the structural schema as `inputSchema`, as `src/stock/presets/NetworkGraph/NetworkGraph.contract.ts` does.
5. Make it compile and draw. Add `fit` hints where a label has its own box, and restate every `develop` width gate as `classicReference` at the drawing site.
6. Native SVG `<text>` painted directly by the preset goes through `MeasuredSvgText` (`src/stock/graphics-common/MeasuredSvgText.tsx`), which keeps the Classic element unchanged and measures the curated one. Where that text sits inside a translated group, pass the translation so the canvas check uses canvas coordinates, as `src/stock/presets/AidCargoModeHandoff/` does.
7. For `retail-shelf-replenishment`, list every state its animated text can take in `envelopeTexts`.
8. Delete the preset's slot tests under `src/stock/__tests__/`, and remove only this preset from any harness or fixture file there that serves other presets too.

If a preset cannot pass the gate without a model of its own drawing, restore it to its state at the start of this task, leave it on declared slots, and report exactly what it needs.

- [ ] **Step 4: Run the gate**

Run from `apps/ava-video-producer`:

```bash
PRESETS=cell-normalization,qualify-apparent-conflict,contact-window-overlap,convoy-route-detour,retail-shelf-replenishment node --import tsx --import ./scripts/yaml/registerYaml.ts scripts/textFit/comparePaintMeasured.mts; echo "exit $?"
```

Expected: `"failures":0` for every converted preset and `exit 0`. Fix the preset until it does. Do not edit the gate or the baseline.

- [ ] **Step 5: Classify what the curated themes now accept**

```bash
node -e 'const fs=require("fs");for(const p of ["cell-normalization","qualify-apparent-conflict","contact-window-overlap","convoy-route-detour","retail-shelf-replenishment"]){const r=JSON.parse(fs.readFileSync("../../.temp/paint-measured/"+p+".compare.json"));console.log(p,JSON.stringify(r.curatedLoosened));}'
```

For every entry decide: a neighbour-clearance rule (dropped on purpose), or an own-box overflow the new check should have caught. An own-box overflow is a defect: fix the hint and return to Step 4. `qualify-apparent-conflict` has no obstacles, so look closely at why its default was rejected before. Then set each preset's list in `REJECTED_FIXTURES` to the fixtures the curated themes still reject.

- [ ] **Step 6: Run the tests, one command at a time**

```bash
node --import tsx --import ./scripts/yaml/registerYaml.ts --test src/stock/textFit/__tests__/ownBoxStockTextFit.integration.test.tsx
node --import tsx --import ./scripts/yaml/registerYaml.ts --test src/videoTheme/builtInVideoThemes/__tests__/studioFontAdmission.integration.test.ts
grep -rlE "cell-normalization|qualify-apparent-conflict|contact-window-overlap|convoy-route-detour|retail-shelf-replenishment|CellNormalization|QualifyApparentConflict|ContactWindowOverlap|ConvoyRouteDetour|RetailShelfReplenishment" src scripts --include='*.test.ts' --include='*.test.tsx'
```

Run each file the grep lists the same way. Expected: every file reports `fail 0`. When the admission test fails with "resolved known overlaps", remove the named preset from `KNOWN_SVG_OVERLAP_PRESETS` in that test and run it again. A test that fails because `src/gallery/theme-colors.json` is missing fails for an environment reason on this machine: report it, do not fix it.

- [ ] **Step 7: Type check and lint**

From the repo root:

```bash
pnpm type-check:video-producer
pnpm exec oxlint apps/ava-video-producer/src/stock/presets/CellNormalization apps/ava-video-producer/src/stock/presets/QualifyApparentConflict apps/ava-video-producer/src/stock/presets/ContactWindowOverlap apps/ava-video-producer/src/stock/presets/ConvoyRouteDetour apps/ava-video-producer/src/stock/presets/RetailShelfReplenishment apps/ava-video-producer/src/stock/textFit
```

Expected: exit 0 and no lint errors. After a lint fix in a drawing file, run Step 4 again.

- [ ] **Step 8: Commit, one commit per preset**

```bash
git add -A apps/ava-video-producer
git commit -m "refactor(ava-video-producer): measure cell normalization text where it draws"
```

Use the matching title for each preset. Commit shared test changes with the last preset of the batch.

- [ ] **Step 9: Report**

Per preset: converted or left on declared slots, files and lines against `develop` from `git diff --shortstat 61095ec72 HEAD -- <paths>`, the `develop` width gates and where each was restated, the final gate line, every `curatedLoosened` entry with its class, and the last lines of each test and type-check command.

---

### Task 7: Measure the pilot

help-me-pick: implement L2 (hours=0.75 cause=known material=familiar stakes=none verified=no)

High-risk: no

**Files:**
- Create under `.temp/paint-measured/` only. Nothing is committed in this task.

- [ ] **Step 1: Run the gate over the fifteen pilot presets**

Run from `apps/ava-video-producer`:

```bash
PRESETS=event-bus,bar-race,code-focus,terminal-type,argument-bridge,paired-contrast,geometry-detail-budget,provenance-peelback,contribution-weave,capability-matrix,cell-normalization,qualify-apparent-conflict,contact-window-overlap,convoy-route-detour,retail-shelf-replenishment node --import tsx --import ./scripts/yaml/registerYaml.ts scripts/textFit/comparePaintMeasured.mts; echo "exit $?"
```

Expected: `"failures":0` for every preset that was converted, and `exit 0`. A preset left on declared slots also shows `"failures":0`, because nothing about it changed.

- [ ] **Step 2: Size the pilot against develop and against its start**

From the repo root, where `<start>` is the commit Task 4 started from:

```bash
git diff --shortstat 61095ec72 HEAD -- apps/ava-video-producer/src/stock/presets apps/ava-video-producer/src/stock/__tests__ apps/ava-video-producer/src/stock/graphics-data apps/ava-video-producer/src/stock/graphics-charts apps/ava-video-producer/src/stock/graphics-code apps/ava-video-producer/src/stock/graphics-networks
git diff --shortstat <start> HEAD
git diff --shortstat origin/develop HEAD
pnpm exec oxlint apps/ava-video-producer 2>&1 | tail -3
```

Record the four results.

- [ ] **Step 3: Time one rendered fit report per pilot preset**

Run from `apps/ava-video-producer`:

```bash
node --import tsx --import ./scripts/yaml/registerYaml.ts --input-type=module -e 'const root=process.cwd();const [{stockContracts},{getRenderedTextFitReport},{BUILT_IN_VIDEO_THEMES},{VideoThemeSnapshots}]=await Promise.all([import(root+"/src/stock/registry/stockContracts"),import(root+"/src/stock/textFit/getRenderedTextFitReport/getRenderedTextFitReport"),import(root+"/src/videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments"),import(root+"/src/videoTheme/VideoThemeSnapshots/VideoThemeSnapshots")]);const ids=["event-bus","bar-race","code-focus","terminal-type","argument-bridge","paired-contrast","geometry-detail-budget","provenance-peelback","contribution-weave","capability-matrix","cell-normalization","qualify-apparent-conflict","contact-window-overlap","convoy-route-detour","retail-shelf-replenishment"];for(const themeId of ["classic","figtree-studio"]){const theme=VideoThemeSnapshots.fromLibrary({library:BUILT_IN_VIDEO_THEMES,themeId});for(const preset of ids){const request={preset,schemaVersion:1,input:stockContracts[preset].defaultInput};const times=[];for(let run=0;run<12;run+=1){const started=performance.now();getRenderedTextFitReport({request,theme});times.push(performance.now()-started);}times.sort((a,b)=>a-b);console.log(themeId,preset,times[6].toFixed(1)+" ms median");}}'
```

Record the median per preset and theme. This calls the rendered report directly, so no cached report is reused. Expected: one line per preset and theme, each a positive number of milliseconds.

- [ ] **Step 4: Report**

One report with:
- the gate line for all fifteen presets;
- a table per preset: files and lines against `develop` before the pilot (from the batch reports) and after, and whether it converted;
- the four results from Step 2, and the lint error count against 166 before the pilot;
- the timing table from Step 3;
- every `curatedLoosened` entry across the pilot, grouped by class, and every preset removed from `KNOWN_SVG_OVERLAP_PRESETS`;
- what `terminal-type` and `provenance-peelback` needed, and what that implies for the other four presets that position drawing from measured text (`prose-measurement-ledger`, `utterance-to-model-draft`, `pdf-grid-reconstruction`, `node-traversal`);
- a projected file and line count for converting the remaining 150 presets, with a low and a high figure and every assumption stated;
- what could not be verified without the licence guard.

---

## Final review

help-me-pick: bug-hunting-and-code-review L3 (hours=3 cause=unknown material=unfamiliar stakes=none verified=no)

The original chat reviews the whole pilot range before anything merges into `feat/video-producer-font-system`: it reruns the gate over the fifteen presets, reads each batch's `curatedLoosened` classification, and checks the size and timing tables. The owner then reviews the fifteen presets in the showcase. The remaining 150 presets get their own plan after that review.

## Stop boundary

Stop after Task 7's report. Do not start converting other presets. Do not merge, push or open a pull request.

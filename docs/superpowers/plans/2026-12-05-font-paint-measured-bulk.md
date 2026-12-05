# Font System Paint-Measured Conversion: Remaining Presets Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Convert the 151 stock presets that still use declared slot producers to paint-measured text fit, after adding theme stress to the conversion gate and teaching the shared SVG text painter to measure animated native text.

**Architecture:** A stock preset draws with its `develop` drawing code. Shared text primitives measure the text they are about to paint with the resolved font, against the budget the drawing site already authors, the box the preset draws for that label, and the canvas. Preflight renders the graphic in Node at sampled frames and collects those measurements. A converted contract carries `renderTextFit: true` and no `getSlots`.

**Tech Stack:** TypeScript, React 19 (server rendering to static SVG markup), node:test, Zod, pnpm workspace, oxlint, oxfmt.

---

## Context every worker needs

- App: `apps/ava-video-producer`. All paths below are relative to it unless they start with `docs/` or `.temp/`.
- Integration branch: `feat/font-paint-measured-bulk`, cut from `feat/video-producer-font-system` (pull request 338). Tasks 1 to 4 and Task 17 run on it. Each batch task runs on its own branch and worktree cut from it.
- Read first: the repo root `CLAUDE.md`, `apps/ava-video-producer/AGENTS.md`, and `apps/ava-video-producer/docs/font-system/paint-measured-conversion.md`.
- `develop` drawing code means the tree at commit `61095ec72` (the merge-base with `develop`).
- Nineteen presets are already converted and are the worked examples: metric-counter, network-graph, decision-fork, aid-cargo-mode-handoff, community-coordination-table, event-bus, bar-race, code-focus, terminal-type, argument-bridge, paired-contrast, geometry-detail-budget, provenance-peelback, contribution-weave, capability-matrix, qualify-apparent-conflict, contact-window-overlap, convoy-route-detour, retail-shelf-replenishment. Read the commits of two that resemble your preset before converting it. Useful ones: `76f2fbf32` (event-bus, develop width gates), `22c33f902` (bar-race, animated values), `2d3626609` (terminal-type, caret from measured text), `8b85a6fcf` and `a7723d801` (provenance-peelback, underline from measured wrapped lines), `c431f9373` (contribution-weave, context-lookup preset), `70abbf19c` (contact-window-overlap, obstacles and timeline), `494517b34` (convoy-route-detour, native SVG text).
- Scope decided by the owner: own-box checks only. A text run must fit its own width and line budget, the box the preset draws for it, and the canvas. Collisions with neighbouring shapes are not checked. Do not use `TextFitObstacles`, `TextFitTranslate`, `TextFitVisible` or `TextFitObstacle`.

## Seven mistakes the earlier conversions made

Each of these passed the gate at the time and was found afterwards. Check your work against every one. The fixes are in commits `59f90eb36`, `e7dea91b9`, `03a9b6a2a` and `482efed4d`.

1. A hint that carries only an identity does not make drawing refuse anything. Every hinted run needs bounds, its own box or the canvas, so that drawing refuses exactly what preflight refuses.
2. A raw `Text` added for the curated path with no `fit` is checked by preflight against the canvas, but drawing skips the check and the failure has no field path. Give it a `fit` with `slotId`, `fieldPath` and bounds.
3. Text inside a group that is translated or still moving must be checked where it is painted: in the group's coordinates, at the pose of that frame, including any authored rise or travel.
4. A caption that wraps onto a second line can leave the canvas. A width and a line count are not enough: add the canvas as bounds.
5. Classic admission must not change. Native SVG text that Classic never bounded (fractions, counts, marks) stays unbounded under Classic, in preflight as well as in drawing.
6. A box with rounded corners is narrower near its top and bottom. Take the inset from the painted corner at the text's own vertical position, not from the full radius and not from zero.
7. A width gate `develop` kept in the schema must be restated at the drawing site as `classicReference`, with the same font size and width.

## Rules for every task

- Commit only on the branch your task names. Conventional Commits titles with scope `ava-video-producer`. Use your own model family's commit trailer. Never put session links or Slack links in a commit. Do not push, do not open a pull request.
- Never open, print, copy or create `.env.local` or `.env.video-producer.local`. Do not run `pnpm test`, `pnpm typecheck` or `pnpm showcase` inside the app. Use instead:
  - one test file at a time, from `apps/ava-video-producer`: `node --import tsx --import ./scripts/yaml/registerYaml.ts --test --test-timeout=600000 <file>`
  - type check, from the repo root: `pnpm type-check:video-producer`
  - lint, from the repo root: `pnpm exec oxlint <paths>`
  - format, from `apps/ava-video-producer`: `npx oxfmt <paths>`
- Run type checks, tests and the gate serially within one worktree, one command at a time. Never the full test suite. A test that times out is a failure to report with its file name.
- Functions stay at 45 lines or fewer. Exported symbols get docstrings. No em dashes anywhere. Comments describe the code as it is and never mention a plan, a pilot, a batch or a phase. A helper that returns JSX is a named component.
- Lint must be clean on every file you add or change. Files restored from `61095ec72` predate the current rules, so fix what lint reports in them without changing what they draw.
- Never shorten default copy, change a fixture, or change Classic geometry to make a font pass. Never weaken a check, the gate or a baseline to make a result pass. A result that does not pass is something to report.
- A test outside your preset folders whose assertion encodes the declared-slot behaviour of a preset that is now paint-measured may be updated: keep what it protected and re-point it to `getStockRequestTextFitReport`, to drawing, or to a preset that still has declared slots. Never delete an assertion without replacing what it protected. Compare booleans or strings in such tests, never DOM nodes.
- A batch task must not change shared code: nothing under `src/stock/textFit/` except the two shared test files named in the batch, nothing under `src/stock/graphics-common/`, `src/stock/primitives/`, `src/stock/contracts/`, `src/textMetrics/`, `src/videoTheme/` except the studio admission test, the editor, the gallery except a test covered by the rule above, or the showcase hosts. If a preset cannot pass the gate without a shared change, restore that preset to its state at the start of the task, leave it on declared slots, report exactly what it needs, and go on with the rest of the batch.
- Keep scratch files under `.temp/paint-measured/` at the root of your worktree (gitignored). Do not commit analysis documents.
- `scripts/videoTheme/themeParity/ParityTargets/ParityTargets.test.ts` can fail on a missing generated `src/gallery/theme-colors.json`. That is an environment failure: record it and move on.

## Branches and merging

- Tasks 1 to 4 run one after another on `feat/font-paint-measured-bulk` and must be finished before any batch starts, because every batch depends on the gate, on the fixes to the converted presets, on the shared painter and on the runbook.
- Each batch task has its own branch `feat/font-bulk-bNN` and worktree, created from the tip of `feat/font-paint-measured-bulk` when the batch starts. Batches are independent of each other and may run at the same time in different worktrees.
- Three shared test files collect one line per converted preset, so two batches can touch neighbouring lines: `src/stock/textFit/__tests__/ownBoxStockTextFit.integration.test.tsx`, `src/videoTheme/builtInVideoThemes/__tests__/studioFontAdmission.integration.test.ts` and `src/stock/textFit/__tests__/getRenderedTextFitReport.integration.test.tsx`. A batch resolves such conflicts in its last step, by merging the integration branch into its own branch and keeping both sides' lines.
- A batch is merged into the integration branch by fast-forward only, one batch at a time, after its reviews, its fix round and its last step have passed.

## File map

| File | Responsibility | Task |
| --- | --- | --- |
| `scripts/textFit/comparePaintMeasured.mts` (modify, may be split) | The conversion gate, now with theme stress | 1 |
| Drawing files of metric-counter, network-graph, bar-race, code-focus, event-bus and decision-fork, two literal sites, one test helper | Defects found in converted work | 2 |
| `src/stock/graphics-common/MeasuredSvgText.tsx`, `src/stock/graphics-common/GenericText.tsx` (modify) | Measure and paint animated native SVG text | 3 |
| `src/stock/graphics-common/__tests__/MeasuredSvgText.test.tsx` (create) | Tests for the above | 3 |
| `docs/font-system/paint-measured-conversion.md` (replace) | Runbook | 4 |
| `src/stock/textFit/__tests__/ownBoxStockTextFit.integration.test.tsx` (modify) | One row per converted preset | 2, 3, 5 to 16 |
| `src/videoTheme/builtInVideoThemes/__tests__/studioFontAdmission.integration.test.ts` (modify) | Drops presets that stop failing from the known-overlap list | 3, 5 to 16 |
| `src/stock/textFit/__tests__/getRenderedTextFitReport.integration.test.tsx` (delete) | Loses its last eight presets | 5 |
| Preset folders listed in each batch task (modify, delete) | Drawing code, contract, schema | 3, 5 to 16 |
| Slot tests and harness files under `src/stock/__tests__/` for each batch's presets (delete, trim) | Old per-preset tests | 3, 5 to 16 |

---

### Task 1: Add theme stress to the conversion gate

help-me-pick: implement L1 (hours=0.5 cause=known material=familiar stakes=none verified=yes)

High-risk: no

Branch: `feat/font-paint-measured-bulk`.

**Files:**
- Modify: `apps/ava-video-producer/scripts/textFit/comparePaintMeasured.mts`

The gate stressed content but never the theme. Seven defects in converted presets appeared only under a theme with larger type, taller lines or wider tracking. This version also evaluates the default input under three stressed copies of each theme.

- [ ] **Step 1: Replace the gate script**

Replace the whole content of `apps/ava-video-producer/scripts/textFit/comparePaintMeasured.mts` with exactly this:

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
// default input. The default input is also evaluated under stressed copies of
// each theme: tall lines, wide tracking and large type. The default mode
// recomputes all of that, compares it with the record, prints one JSON
// summary line, and exits 1 when a gate fails.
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
  stressId: string;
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
  stressChanged: { key: string; before: string[]; after: string[] }[];
};

/** A theme patch that makes text larger, taller or wider than authored. */
type ThemeStress = { stressId: string; patch: unknown };

type DrawOptions = {
  preset: StockPresetId;
  input: unknown;
  source: unknown;
  frames: readonly number[];
};

type RowOptions = {
  preset: StockPresetId;
  themeId: string;
  stressId: string;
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
const NO_STRESS = "";
const LARGE_TYPE_SCALE = 1.5;
const TALL_LINE_HEIGHT = 3;
const WIDE_LETTER_SPACING = 2;
const CLASSIC_THEME = require(`${ROOT}/themes/classic.theme.json`);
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

function _makeRolePatch(roleStyle: Readonly<Record<string, number>>) {
  const roles = Object.keys(CLASSIC_THEME.other.video.semantic.text.graphic);
  const graphic = Object.fromEntries(
    roles.map((role) => {
      return [role, roleStyle];
    }),
  );
  return { other: { video: { semantic: { text: { graphic } } } } };
}

/** Every font size step of the classic scale, enlarged by one factor. */
function _makeLargeTypePatch() {
  const fontSizes = Object.fromEntries(
    Object.entries(CLASSIC_THEME.fontSizes as Record<string, string>).map(
      ([step, size]) => {
        const pixels = Number.parseFloat(size) * LARGE_TYPE_SCALE;
        return [step, `${Math.round(pixels)}px`];
      },
    ),
  );
  return { fontSizes };
}

const THEME_STRESSES: readonly ThemeStress[] = [
  {
    stressId: "tall-lines",
    patch: _makeRolePatch({ lineHeight: TALL_LINE_HEIGHT }),
  },
  {
    stressId: "wide-tracking",
    patch: _makeRolePatch({ letterSpacing: WIDE_LETTER_SPACING }),
  },
  { stressId: "large-type", patch: _makeLargeTypePatch() },
];

function _getFramesForRow(options: Readonly<RowOptions>): readonly number[] {
  if (!options.item.isShipped || options.stressId !== NO_STRESS) {
    return SAMPLED_FRAMES;
  }
  return options.themeId === "classic" ? ALL_FRAMES : POSITION_FRAMES;
}

function _getRow(options: Readonly<RowOptions>): GateRow {
  const { preset, themeId, stressId, snapshot, source, item } = options;
  const isStressed = stressId !== NO_STRESS;
  const themeKey = isStressed ? `${themeId}+${stressId}` : themeId;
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
    key: `${themeKey}|${item.inputId}`,
    themeId,
    stressId,
    inputId: item.inputId,
    isShipped: item.isShipped,
    isInvalid: issues.some((issue) => {
      return issue.endsWith("|invalid-input");
    }),
    isOk: report.ok,
    issues: [...new Set(issues)].sort(),
    hasDrawThrown: drawn.hasDrawThrown,
    frameHashes:
      item.isShipped && isClassic && !isStressed
        ? drawn.markups.map(_buildHash)
        : [],
    textPositions:
      item.isShipped && !isClassic && !isStressed
        ? drawn.markups.map(_buildTextPositions)
        : [],
  };
}

type ThemeRowsOptions = {
  preset: StockPresetId;
  themeId: string;
  stress: Readonly<ThemeStress> | undefined;
  inputs: readonly GateInput[];
};

/** Rows for one theme, plain or under one stress patch. */
function _getThemeRows(options: Readonly<ThemeRowsOptions>): GateRow[] {
  const { preset, themeId, stress, inputs } = options;
  const snapshot = VideoThemeSnapshots.fromLibrary({
    library: BUILT_IN_VIDEO_THEMES,
    themeId,
    ...(stress ? { patches: [stress.patch] } : {}),
  });
  const source = VideoThemeSnapshots.toSource({
    snapshot,
    overrideIds: [preset],
  });
  return inputs.map((item) => {
    return _getRow({
      preset,
      themeId,
      stressId: stress?.stressId ?? NO_STRESS,
      snapshot,
      source,
      item,
    });
  });
}

function _getRows(preset: StockPresetId): GateRow[] {
  const inputs = _getGateInputs(preset);
  const defaultInput = inputs.slice(0, 1);
  return THEME_IDS.flatMap((themeId) => {
    return [
      ..._getThemeRows({ preset, themeId, stress: undefined, inputs }),
      ...THEME_STRESSES.flatMap((stress) => {
        return _getThemeRows({
          preset,
          themeId,
          stress,
          inputs: defaultInput,
        });
      }),
    ];
  });
}

function _isSameList(left: readonly string[], right: readonly string[]) {
  return left.length === right.length && left.join() === right.join();
}

/** Adds one row's verdict change, if any, to the list it belongs in. */
function _checkVerdict(
  result: GateResult,
  before: Readonly<GateRow>,
  after: Readonly<GateRow>,
): void {
  const isComparable = !(before.isInvalid && after.isInvalid);
  if (!isComparable || before.isOk === after.isOk) {
    return;
  }
  if (after.themeId === "classic") {
    result.classicVerdict.push(after.key);
    return;
  }
  if (after.stressId !== NO_STRESS) {
    result.stressChanged.push({
      key: after.key,
      before: before.issues,
      after: after.issues,
    });
    return;
  }
  if (before.isOk) {
    result.curatedStricter.push(after.key);
    return;
  }
  result.curatedLoosened.push({ key: after.key, baselineIssues: before.issues });
}

/** Adds one row's markup, position and drawing failures to the result. */
function _checkDrawing(
  result: GateResult,
  before: Readonly<GateRow>,
  after: Readonly<GateRow>,
): void {
  const isClassic = after.themeId === "classic";
  if (isClassic && !_isSameList(before.frameHashes, after.frameHashes)) {
    result.classicMarkup.push(after.key);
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
    stressChanged: [],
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
    _checkVerdict(result, before, after);
    _checkDrawing(result, before, after);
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
    stressChanged: result.stressChanged.length,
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
  return "failures" in row && (row.failures ?? 0) > 0;
});
if (hasFailure) {
  process.exitCode = 1;
}
```

- [ ] **Step 2: Compare the untouched tree against itself**

Run from `apps/ava-video-producer`:

```bash
RECORD_DIR=../../.temp/paint-measured/self-check PRESETS=metric-counter,event-bus MODE=baseline node --import tsx --import ./scripts/yaml/registerYaml.ts scripts/textFit/comparePaintMeasured.mts
RECORD_DIR=../../.temp/paint-measured/self-check PRESETS=metric-counter,event-bus node --import tsx --import ./scripts/yaml/registerYaml.ts scripts/textFit/comparePaintMeasured.mts; echo "exit $?"
```

Expected: the first command ends with `"metric-counter":{"rows":108,"recorded":true},"event-bus":{"rows":189,"recorded":true}`. The second shows `"failures":0` and `"stressChanged":0` for both, then `exit 0`.

- [ ] **Step 3: Reproduce the known failures against the pre-conversion baselines**

The coordinator recorded baselines for the nineteen converted presets from the commits before each was converted, with this same script. They are in `.temp/paint-measured/converted-baselines/` at the root of this worktree. Never record over them. Run from `apps/ava-video-producer`:

```bash
RECORD_DIR=../../.temp/paint-measured/converted-baselines PRESETS=metric-counter,network-graph,bar-race,code-focus,event-bus node --import tsx --import ./scripts/yaml/registerYaml.ts scripts/textFit/comparePaintMeasured.mts; echo "exit $?"
```

Expected: `metric-counter` with `"failures":4,"classicVerdict":2,"drawsFailingInput":2`, `network-graph` with `"failures":2,"classicVerdict":1,"drawsFailingInput":1`, `bar-race` and `code-focus` each with `"failures":4,"classicVerdict":2,"drawsFailingInput":2`, `event-bus` with `"failures":0` and `"stressChanged":2`, then `exit 1`. These failures are real and Task 2 fixes them. If your numbers differ, the script differs from the one above: find the difference before going on.

- [ ] **Step 4: Lint, format and type check**

```bash
cd apps/ava-video-producer && npx oxfmt scripts/textFit/comparePaintMeasured.mts && cd ../..
pnpm exec oxlint apps/ava-video-producer/scripts/textFit
pnpm type-check:video-producer
```

Expected: oxlint reports no errors and the type check exits 0. If oxlint reports the file or a function as too long, move helpers into sibling modules under `scripts/textFit/` without changing what the gate records or compares, then repeat Steps 2 and 3 and confirm the same numbers.

- [ ] **Step 5: Commit**

```bash
git add apps/ava-video-producer/scripts/textFit
git commit -m "chore(ava-video-producer): stress themes in the paint-measured gate"
```

---

### Task 2: Clear the defects found in the nineteen converted presets

help-me-pick: implement L3 (hours=6 cause=unknown material=unfamiliar stakes=none verified=yes)

High-risk: no

Branch: `feat/font-paint-measured-bulk`.

The extended gate and the first full run of the producer test suite found five defects in work already merged. Each has a failing check today. Fix each one at its cause, test first where the check is not already a test.

**Files:**
- Modify: `src/stock/graphics-charts/MetricCounter/`, `src/stock/graphics-networks/NetworkGraph/`, `src/stock/graphics-common/CircleNode/NodeLabels.tsx`, `src/stock/graphics-charts/BarRace/`, `src/stock/graphics-code/CodeFocus/`, `src/stock/graphics-data/EventBus/`, `src/stock/presets/DecisionFork/`, `src/stock/presets/ProvenancePeelback/CitationUnderline.tsx`
- Modify: `src/videoThemeEditor/FitReportPanel/ProposedFitFixesList/ProposedFitFixesList.module.css`
- Modify: `scripts/showcase/ShowcaseFilms/__tests__/ShowcaseFilms.test.ts`
- Modify, only if a defect's cause is there: files under `src/stock/textFit/` and `src/stock/graphics-common/`
- Test: `src/stock/textFit/__tests__/ownBoxStockTextFit.integration.test.tsx`

- [ ] **Step 1: See the red checks**

Run from `apps/ava-video-producer`, one command at a time:

```bash
RECORD_DIR=../../.temp/paint-measured/converted-baselines PRESETS=metric-counter,network-graph,decision-fork,aid-cargo-mode-handoff,community-coordination-table,event-bus,bar-race,code-focus,terminal-type,argument-bridge,paired-contrast,geometry-detail-budget,provenance-peelback,contribution-weave,capability-matrix,qualify-apparent-conflict,contact-window-overlap,convoy-route-detour,retail-shelf-replenishment node --import tsx --import ./scripts/yaml/registerYaml.ts scripts/textFit/comparePaintMeasured.mts; echo "exit $?"
node --import tsx --import ./scripts/yaml/registerYaml.ts --test --test-timeout=600000 src/__tests__/scene-films-follow-a-sentinel-theme.integration.test.tsx
node --import tsx --import ./scripts/yaml/registerYaml.ts --test --test-timeout=600000 scripts/videoTheme/__tests__/renderers-draw-no-literals.integration.test.ts
node --import tsx --import ./scripts/yaml/registerYaml.ts --test --test-timeout=600000 scripts/showcase/ShowcaseFilms/__tests__/ShowcaseFilms.test.ts
```

Expected today:
- Gate: `exit 1`. Failures in `metric-counter` (4), `network-graph` (2), `bar-race` (4) and `code-focus` (4). The other fifteen show `"failures":0`.
- Sentinel theme test: 2 of 2 fail with `stock-graphic/branches.2.condition: word-overflow`.
- Literal test: 1 of 2 fails, naming `src/stock/presets/ProvenancePeelback/CitationUnderline.tsx: type 1` and `src/videoThemeEditor/FitReportPanel/ProposedFitFixesList/ProposedFitFixesList.module.css: css 4`.
- Showcase films test: 2 of 10 fail with `React is not defined`.

- [ ] **Step 2: Classic admission under a stressed Classic theme (four presets)**

In `.temp/paint-measured/converted-baselines/<preset>.compare.json` the failing rows are `classic+tall-lines|__default` and `classic+large-type|__default` (for `network-graph` only the first). Under a Classic theme with line height 3, or with every font size step enlarged by 1.5, the declared model accepted the default input. The converted preset now rejects it in preflight, and drawing still paints it. Both are wrong: Classic admission must match the declared model, and drawing must refuse exactly what preflight refuses. These four presets restate `develop` width gates with `classicReference`. Find why a stressed theme changes a verdict that the frozen reference width should decide, fix it where the cause is, and add one regression row per preset to `ownBoxStockTextFit.integration.test.tsx` that fails before your fix.

- [ ] **Step 3: Event Bus under large type**

`event-bus.compare.json` lists two `stressChanged` entries: under `figtree-studio+large-type` and `inter-studio+large-type` the declared model reported `producers.N|word-overflow` for the default input and the converted preset accepts it. Decide which is right by measuring: at that type size, is the producer label wider than the inside of its card? If it is, the own-box check is missing a bound, which is a defect: fix it and add a regression row. If the label fits its card and the old rule was a neighbour-clearance rule, record that in your report with the numbers.

- [ ] **Step 4: Decision Fork under the sentinel theme**

`src/__tests__/scene-films-follow-a-sentinel-theme.integration.test.tsx` draws the sample films under a sentinel theme and fails on `stock-graphic/branches.2.condition: word-overflow`. Before Decision Fork was converted this drew. Find which rule now rejects the condition label under that theme and why the declared model accepted it. If the sentinel theme resolves to the Classic profile, Classic admission must match the declared model: fix the hint. If the label really leaves its own box under that theme, do not loosen the check: stop on this item and report the measured width and the box.

- [ ] **Step 5: Theme literals**

`src/stock/presets/ProvenancePeelback/CitationUnderline.tsx` sets a font size with a number. Every such value comes from the video theme (read `apps/ava-video-producer/docs/video-theme.md`): take it from the resolved role the excerpt already uses. `src/videoThemeEditor/FitReportPanel/ProposedFitFixesList/ProposedFitFixesList.module.css` holds four CSS literals: replace each with the token the neighbouring editor stylesheets use for the same purpose. The literal test names what it found, so rerun it until it passes.

- [ ] **Step 6: The showcase films test helper**

In `scripts/showcase/ShowcaseFilms/__tests__/ShowcaseFilms.test.ts`, `_withCatalogCopy` copies the catalog sources into a temporary folder that has no `tsconfig.json`. Fit preflight renders React there now, so JSX compiles with the classic runtime and fails with `React is not defined`. Give the temporary folder a `tsconfig.json` with the same `compilerOptions.jsx` value as `apps/ava-video-producer/tsconfig.json`. Change only the helper.

- [ ] **Step 7: All checks green**

Run the four commands of Step 1 again, then:

```bash
node --import tsx --import ./scripts/yaml/registerYaml.ts --test --test-timeout=600000 src/stock/textFit/__tests__/ownBoxStockTextFit.integration.test.tsx
```

Expected: the gate prints `"failures":0` for all nineteen and `exit 0`. The sentinel test passes 2 of 2, the literal test 2 of 2, the showcase films test 10 of 10, and the table test reports `fail 0`. Then, from the repo root, `pnpm type-check:video-producer` exits 0 and `pnpm exec oxlint` on every file you changed reports no errors.

- [ ] **Step 8: Commit, one commit per defect**

```bash
git add -A apps/ava-video-producer
git commit -m "fix(ava-video-producer): keep classic admission under stressed themes"
```

Use a matching title for each of the five.

- [ ] **Step 9: Report**

Per defect: the cause in one or two sentences, the files changed, the red output before and the green output after. For Step 3 and Step 4, the measured widths and boxes. List any shared file under `src/stock/textFit/` or `src/stock/graphics-common/` you changed and why.

---

### Task 3: Measure animated native SVG text in the shared painter, and convert the four presets that need it

help-me-pick: implement L3 (hours=10 cause=unknown material=unfamiliar stakes=none verified=yes)

High-risk: no

Branch: `feat/font-paint-measured-bulk`.

Presets: `cell-normalization`, `chart-focus-edit`, `expiring-lease`, `pipeline-step-splice`.

An earlier attempt to convert `cell-normalization` moved curated text in ten shipped inputs, because the shared native-text painter cannot yet measure what that preset paints. The painter must be able to: take a letter spacing in pixels that changes from frame to frame and return the run measured with exactly that spacing; keep whitespace when the element sets `xmlSpace="preserve"`; carry an accessible label that differs from the painted run; pass animated opacity through to the painted element; and take the translation of an enclosing group so the canvas check uses canvas coordinates.

**Files:**
- Modify: `src/stock/graphics-common/MeasuredSvgText.tsx`, `src/stock/graphics-common/GenericText.tsx`
- Create: `src/stock/graphics-common/__tests__/MeasuredSvgText.test.tsx`
- Modify or delete: `src/stock/presets/CellNormalization/`, `src/stock/presets/ChartFocusEdit/`, `src/stock/presets/ExpiringLease/`, `src/stock/presets/PipelineStepSplice/`
- Modify: `src/stock/textFit/__tests__/ownBoxStockTextFit.integration.test.tsx`, `src/videoTheme/builtInVideoThemes/__tests__/studioFontAdmission.integration.test.ts`
- Delete: slot tests and harness entries for these four under `src/stock/__tests__/`

- [ ] **Step 1: Record the baselines on the untouched tree**

Run from `apps/ava-video-producer`. The first command records the four presets. The second records the nineteen converted presets as they are now, in a separate folder, so the shared change can be proved harmless to them.

```bash
PRESETS=cell-normalization,chart-focus-edit,expiring-lease,pipeline-step-splice MODE=baseline node --import tsx --import ./scripts/yaml/registerYaml.ts scripts/textFit/comparePaintMeasured.mts
RECORD_DIR=../../.temp/paint-measured/before-shared-change PRESETS=metric-counter,network-graph,decision-fork,aid-cargo-mode-handoff,community-coordination-table,event-bus,bar-race,code-focus,terminal-type,argument-bridge,paired-contrast,geometry-detail-budget,provenance-peelback,contribution-weave,capability-matrix,qualify-apparent-conflict,contact-window-overlap,convoy-route-detour,retail-shelf-replenishment MODE=baseline node --import tsx --import ./scripts/yaml/registerYaml.ts scripts/textFit/comparePaintMeasured.mts
```

Expected: `"recorded":true` for every preset in both commands.

- [ ] **Step 2: Write the failing painter tests**

Create `src/stock/graphics-common/__tests__/MeasuredSvgText.test.tsx` with one test per capability named above. Render the painter with `renderToStaticMarkup` under a `VideoThemeProvider` for `figtree-studio`, as `src/stock/textFit/__tests__/textFitTestHelpers.tsx` does. Each test states the behaviour in its title: the measured advance grows by the letter spacing times the number of gaps, at two different spacings; leading, trailing and doubled spaces survive when whitespace is preserved; the painted element carries the accessible label while its text content is the painted run; an opacity passed in appears on the painted element; and a run that fits its local box but lies outside the canvas once translated is rejected with the field identity it was given. Assert also that the Classic element is returned unchanged for each case.

Run: `node --import tsx --import ./scripts/yaml/registerYaml.ts --test --test-timeout=600000 src/stock/graphics-common/__tests__/MeasuredSvgText.test.tsx`
Expected: FAIL for each capability the painter lacks today.

- [ ] **Step 3: Extend the painter**

Add the capabilities to `MeasuredSvgText` and, where painting needs it, to `GenericText`. Every new input is optional and its absence leaves today's behaviour and markup unchanged. Keep each function at 45 lines or fewer by moving measurement into named helpers in the same folder.

Run the test of Step 2. Expected: PASS.

- [ ] **Step 4: Prove the nineteen converted presets did not change**

```bash
RECORD_DIR=../../.temp/paint-measured/before-shared-change PRESETS=metric-counter,network-graph,decision-fork,aid-cargo-mode-handoff,community-coordination-table,event-bus,bar-race,code-focus,terminal-type,argument-bridge,paired-contrast,geometry-detail-budget,provenance-peelback,contribution-weave,capability-matrix,qualify-apparent-conflict,contact-window-overlap,convoy-route-detour,retail-shelf-replenishment node --import tsx --import ./scripts/yaml/registerYaml.ts scripts/textFit/comparePaintMeasured.mts; echo "exit $?"
```

Expected: `"failures":0`, `"curatedLoosened":0` and `"stressChanged":0` for all nineteen, and `exit 0`. Any other number means the shared change altered a converted preset: fix the painter, not the preset.

- [ ] **Step 5: Commit the painter**

```bash
git add apps/ava-video-producer/src/stock/graphics-common
git commit -m "feat(ava-video-producer): measure animated native svg text where it draws"
```

- [ ] **Step 6: Write the failing table rows**

In `src/stock/textFit/__tests__/ownBoxStockTextFit.integration.test.tsx`, add the four presets to `REJECTED_FIXTURES`, each with an empty list, as `"cell-normalization": [],`.

Run that test file. Expected: FAIL for the four new presets on `assert.equal(contract.textLayout, undefined)`.

- [ ] **Step 7: Convert each preset**

Order: `cell-normalization`, `expiring-lease`, `pipeline-step-splice`, `chart-focus-edit`. For each one follow the Procedure in `docs/font-system/paint-measured-conversion.md`, and check the result against "Seven mistakes the earlier conversions made" above:

1. List the width gates in its `develop` schema with `git show 61095ec72:apps/ava-video-producer/src/stock/presets/<Name>/<Name>.schema.ts`.
2. Restore its drawing files with `git checkout 61095ec72 -- <paths>`, keeping the branch's contract, schema, fixtures, metadata and controls files.
3. Delete the slot producer, everything only it imports, and any `*CheckedLabel.tsx`, slot context, text-geometry, obstacle, clearance or pose file in the preset.
4. In the contract, remove `textLayout` and add `renderTextFit: true`, with the structural schema as `inputSchema`.
5. Make it compile and draw. Native SVG `<text>` goes through `MeasuredSvgText` with the capabilities it needs. Add `fit` hints with identity and bounds, and restate every `develop` width gate as `classicReference`.
6. Delete the preset's slot tests under `src/stock/__tests__/`, and remove only this preset from any harness or fixture file there that serves other presets too.

- [ ] **Step 8: Run the gate**

```bash
PRESETS=cell-normalization,chart-focus-edit,expiring-lease,pipeline-step-splice node --import tsx --import ./scripts/yaml/registerYaml.ts scripts/textFit/comparePaintMeasured.mts; echo "exit $?"
```

Expected: `"failures":0` for every converted preset and `exit 0`. Fix the preset until it does. Do not edit the gate or a baseline.

- [ ] **Step 9: Classify what changed under the curated themes**

Read `curatedLoosened` and `stressChanged` in `.temp/paint-measured/<preset>.compare.json` for the four. For every entry decide: a neighbour-clearance rule (dropped on purpose), or an own-box overflow the new check should have caught, which is a defect to fix before going on. Then set each preset's list in `REJECTED_FIXTURES` to the fixtures the curated themes still reject.

- [ ] **Step 10: Run the tests, one command at a time**

```bash
node --import tsx --import ./scripts/yaml/registerYaml.ts --test --test-timeout=600000 src/stock/textFit/__tests__/ownBoxStockTextFit.integration.test.tsx
node --import tsx --import ./scripts/yaml/registerYaml.ts --test --test-timeout=600000 src/videoTheme/builtInVideoThemes/__tests__/studioFontAdmission.integration.test.ts
node --import tsx --import ./scripts/yaml/registerYaml.ts --test --test-timeout=600000 src/stock/graphics-common/__tests__/MeasuredSvgText.test.tsx
grep -rlE "cell-normalization|chart-focus-edit|expiring-lease|pipeline-step-splice|CellNormalization|ChartFocusEdit|ExpiringLease|PipelineStepSplice" src scripts --include='*.test.ts' --include='*.test.tsx'
```

Run each file the grep lists the same way. Expected: every file reports `fail 0`. When the admission test fails with "resolved known overlaps", remove the named preset from `KNOWN_SVG_OVERLAP_PRESETS` and run it again.

- [ ] **Step 11: Type check, lint and commit**

From the repo root, `pnpm type-check:video-producer` exits 0 and `pnpm exec oxlint` on the four preset folders, `apps/ava-video-producer/src/stock/graphics-common` and `apps/ava-video-producer/src/stock/textFit` reports no errors. Then one commit per preset:

```bash
git add -A apps/ava-video-producer
git commit -m "refactor(ava-video-producer): measure cell normalization text where it draws"
```

- [ ] **Step 12: Report**

The painter capabilities added and their tests. Step 4's gate line for the nineteen. Per preset: converted or left on declared slots with what it needs, files and lines against `develop` from `git diff --shortstat 61095ec72 HEAD -- <paths>`, the gate line, and every `curatedLoosened` and `stressChanged` entry with its class.

---

### Task 4: Replace the runbook with what the conversions taught

help-me-pick: implement L2 (hours=0.3 cause=known material=familiar stakes=none verified=no)

High-risk: no

Branch: `feat/font-paint-measured-bulk`.

**Files:**
- Modify: `apps/ava-video-producer/docs/font-system/paint-measured-conversion.md`

- [ ] **Step 1: Replace the runbook**

Replace the whole content of `apps/ava-video-producer/docs/font-system/paint-measured-conversion.md` with exactly this:

````markdown
# Converting a stock preset to paint-measured text fit

A converted preset draws with its `develop` drawing code, checks text where it is painted, and has no declared slot producer. This is the procedure for one preset. Run every command from `apps/ava-video-producer` unless it says otherwise.

## What a converted preset looks like

- Its contract has `renderTextFit: true`, no `textLayout` and no `getSlots`. A contract built with `makeLegacyContractFromDefinition` spreads that call and adds the flag, as `src/stock/presets/NetworkGraph/NetworkGraph.contract.ts` does. A hand-authored contract sets the flag directly.
- Its input schema is structural: lengths, shape, enums, references. It has no width refinement.
- Its drawing files match `develop` except where a text site needs a hint, a Classic reference width, or a lint fix.
- It has one row in `src/stock/textFit/__tests__/ownBoxStockTextFit.integration.test.tsx` and no slot tests under `src/stock/__tests__`.

## Checks at a drawing site

- A text primitive (`Text`, `FitText`, `Pill`, `Eyebrow`, `Caption`, `CircleNode`, `StockLabel`, `MeasuredSvgText`) reports what it paints when preflight renders it. While drawing, a run is refused only when its hint carries bounds.
- Preflight checks an un-hinted `Text` against the canvas. Drawing does not. Give every run a `fit` hint (`src/stock/textFit/textFit.types.ts`) with `slotId`, `fieldPath` and bounds: `bounds` or `container` for a box the preset draws for the label, or the canvas when there is no box.
- Where `develop` already passes a width and a line count to `FitText`, that is the wrapping budget. Do not restate it. A wrapped run still needs the canvas as bounds, because its second line can leave the frame.
- Text inside a translated or moving group is checked where it is painted: in the group's coordinates, at that frame's pose, including authored rise or travel.
- A box with rounded corners is narrower near its top and bottom. Take the inset from the painted corner at the text's vertical position.
- Every width gate `develop` had in the schema (a `createLabelSchema` call with `bounds`, or any Arial or Courier width refinement) is restated at the drawing site as `classicReference` with the same font size and width. Classic rejects exactly where `develop` rejected, under any theme.
- Native SVG text that Classic never bounded (fractions, counts, marks) stays unbounded under Classic, in preflight as well as in drawing.
- Animated text (counters, typed text) lists every state it can take in `envelopeTexts`.
- A drawing site that needs the measured run (a caret, an underline, a grid of cells) gets it from `measureSlotForPaint` (`src/stock/textFit/measureSlotForPaint.ts`), which takes single-line and wrapped slots, or paints through `MeasuredSvgText` (`src/stock/graphics-common/MeasuredSvgText.tsx`).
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

`scripts/textFit/comparePaintMeasured.mts` evaluates the default input, every fixture, and stress mutations of the default input (every string set to 10, 20, 40 and 80 characters as one unbroken word and as short words, every number multiplied by 1000) under `classic`, `figtree-studio` and `inter-studio`. It also evaluates the default input under three stressed copies of each theme: `tall-lines`, `wide-tracking` and `large-type`. It writes `.temp/paint-measured/<preset>.compare.json` at the root of the worktree and exits 1 when any of these is not empty:

| Field | Meaning |
| --- | --- |
| `classicMarkup` | Classic markup changed on some frame of a shipped input |
| `classicVerdict` | Classic accepts or rejects an input differently, under the plain theme or a stressed one |
| `curatedStricter` | A curated theme rejects an input it used to accept |
| `curatedPositions` | Text moved under a curated theme |
| `drawsFailingInput` | Preflight rejects an input that drawing still paints |
| `throwsOnPassingInput` | Preflight accepts an input that drawing refuses |

Two lists do not fail the gate and must be classified entry by entry. `curatedLoosened` holds inputs a curated theme used to reject and now accepts, with the slot and reason the old model named. `stressChanged` holds default inputs whose verdict under a stressed curated theme changed in either direction. Each entry is either a neighbour-clearance rule, dropped on purpose, or an own-box difference. An own-box overflow that is now accepted is a defect to fix.

The gate cannot see text that both models accept but that sits outside its own box, for example a label that fits the width it was given while its box is narrower. Read the drawing against the list above as well.

## When a preset does not fit this procedure

If a preset cannot pass the gate without a change to shared code, or without rebuilding a model of its own drawing, restore it, leave it on its declared slots, and report what it needs.
````

- [ ] **Step 2: Commit**

```bash
git add apps/ava-video-producer/docs/font-system/paint-measured-conversion.md
git commit -m "docs(ava-video-producer): record conversion lessons in the paint-measured runbook"
```

---

### Task 5: Batch 01 (14 presets)

help-me-pick: implement L3 (hours=12 cause=unknown material=unfamiliar stakes=none verified=yes)

High-risk: no

Branch: `feat/font-bulk-b01`, in its own worktree, cut from the tip of `feat/font-paint-measured-bulk`.

Presets: `data-pipeline`, `dot-matrix`, `line-trace`, `node-traversal`, `orbital-system`, `packet-stream`, `plexus-field`, `radial-network`, `scan-lines`, `schema-mapping`, `source-merge`, `stagger-cards`, `status-cycle`, `word-reveal`.

Presets that share a slot-test harness file, and so must be converted together: data-pipeline, dot-matrix, line-trace, node-traversal, orbital-system, packet-stream, plexus-field, radial-network, scan-lines, schema-mapping, source-merge, stagger-cards, status-cycle, word-reveal.

- Lay text out from measured lines: `node-traversal`. Their drawing needs the measured run, from `measureSlotForPaint` or `MeasuredSvgText`.
- Listed in `RENDER_DRIVEN_PRESETS` today: `data-pipeline`, `line-trace`, `node-traversal`, `orbital-system`, `packet-stream`, `radial-network`, `schema-mapping`, `source-merge`. These already pass hints through `getFitFromSlot`, so their drawing files are close to done.

**Files:**
- Modify or delete: `src/stock/graphics-data/DataPipeline/`, `src/stock/presets/DataPipeline/`, `src/stock/graphics-interface/DotMatrix/`, `src/stock/presets/DotMatrix/`, `src/stock/graphics-charts/LineTrace/`, `src/stock/presets/LineTrace/`, `src/stock/graphics-networks/NodeTraversal/`, `src/stock/presets/NodeTraversal/`, `src/stock/graphics-networks/OrbitalSystem/`, `src/stock/presets/OrbitalSystem/`, `src/stock/graphics-data/PacketStream/`, `src/stock/presets/PacketStream/`, `src/stock/graphics-networks/PlexusField/`, `src/stock/presets/PlexusField/`, `src/stock/graphics-networks/RadialNetwork/`, `src/stock/presets/RadialNetwork/`, `src/stock/graphics-code/ScanLines/`, `src/stock/presets/ScanLines/`, `src/stock/graphics-data/SchemaMapping/`, `src/stock/presets/SchemaMapping/`, `src/stock/graphics-data/SourceMerge/`, `src/stock/presets/SourceMerge/`, `src/stock/graphics-interface/StaggerCards/`, `src/stock/presets/StaggerCards/`, `src/stock/graphics-interface/StatusCycle/`, `src/stock/presets/StatusCycle/`, `src/stock/graphics-interface/WordReveal/`, `src/stock/presets/WordReveal/`
- Modify: `src/stock/textFit/__tests__/ownBoxStockTextFit.integration.test.tsx`, `src/videoTheme/builtInVideoThemes/__tests__/studioFontAdmission.integration.test.ts`, `src/stock/textFit/__tests__/getRenderedTextFitReport.integration.test.tsx`
- Delete: slot tests and harness entries for these presets under `src/stock/__tests__/`

- [ ] **Step 1: Record the baseline on the untouched tree**

Run from `apps/ava-video-producer`:

```bash
PRESETS=data-pipeline,dot-matrix,line-trace,node-traversal,orbital-system,packet-stream,plexus-field,radial-network,scan-lines,schema-mapping,source-merge,stagger-cards,status-cycle,word-reveal MODE=baseline node --import tsx --import ./scripts/yaml/registerYaml.ts scripts/textFit/comparePaintMeasured.mts
```

Expected: one summary line with `"recorded":true` for each of the 14.

- [ ] **Step 2: Write the failing table rows**

In `src/stock/textFit/__tests__/ownBoxStockTextFit.integration.test.tsx`, add the 14 presets to `REJECTED_FIXTURES`, each with an empty list, as `"data-pipeline": [],`.

Run: `node --import tsx --import ./scripts/yaml/registerYaml.ts --test --test-timeout=600000 src/stock/textFit/__tests__/ownBoxStockTextFit.integration.test.tsx`
Expected: FAIL for the new presets on `assert.equal(contract.textLayout, undefined)`.

- [ ] **Step 3: Convert each preset, simplest first**

For each preset follow the Procedure in `docs/font-system/paint-measured-conversion.md`, and check the result against "Seven mistakes the earlier conversions made" in this plan:

1. List the width gates in its `develop` schema with `git show 61095ec72:apps/ava-video-producer/src/stock/presets/<Name>/<Name>.schema.ts`.
2. Restore its drawing files with `git checkout 61095ec72 -- <paths>`, keeping the branch's contract, schema, fixtures, metadata and controls files.
3. Delete the slot producer, everything only it imports, and any `*CheckedLabel.tsx`, slot context, text-geometry, obstacle, clearance or pose file in the preset.
4. In the contract, remove `textLayout` and add `renderTextFit: true`, with the structural schema as `inputSchema`.
5. Make it compile and draw. Give every run a `fit` hint with `slotId`, `fieldPath` and bounds, and restate every `develop` width gate as `classicReference` at the drawing site.
6. List every state animated text can take in `envelopeTexts`.
7. Delete the preset's slot tests under `src/stock/__tests__/`, and remove only this preset from any harness or fixture file there that serves other presets too.
8. This batch converts the last eight presets in `RENDER_DRIVEN_PRESETS`. That test compares against the declared oracle, which none of them will have. Delete `src/stock/textFit/__tests__/getRenderedTextFitReport.integration.test.tsx` once its list is empty. Leave `src/stock/textFit/getFitFromSlot.ts` in place even if nothing imports it afterwards.

If a preset cannot pass the gate without a change to shared code, or without rebuilding a model of its own drawing, restore it to its state at the start of this task, leave it on declared slots, report exactly what it needs, and go on with the rest.

- [ ] **Step 4: Run the gate**

Run from `apps/ava-video-producer`:

```bash
PRESETS=data-pipeline,dot-matrix,line-trace,node-traversal,orbital-system,packet-stream,plexus-field,radial-network,scan-lines,schema-mapping,source-merge,stagger-cards,status-cycle,word-reveal node --import tsx --import ./scripts/yaml/registerYaml.ts scripts/textFit/comparePaintMeasured.mts; echo "exit $?"
```

Expected: `"failures":0` for every converted preset and `exit 0`. Fix the preset until it does. Do not edit the gate or a baseline.

- [ ] **Step 5: Classify what changed under the curated themes**

```bash
node -e 'const fs=require("fs");for(const p of ["data-pipeline","dot-matrix","line-trace","node-traversal","orbital-system","packet-stream","plexus-field","radial-network","scan-lines","schema-mapping","source-merge","stagger-cards","status-cycle","word-reveal"]){const r=JSON.parse(fs.readFileSync("../../.temp/paint-measured/"+p+".compare.json"));console.log(p,JSON.stringify({loosened:r.curatedLoosened,stress:r.stressChanged}));}'
```

For every entry decide: a neighbour-clearance rule (dropped on purpose), or an own-box difference. An own-box overflow that is now accepted is a defect: fix the hint and return to Step 4. Then set each preset's list in `REJECTED_FIXTURES` to the fixtures the curated themes still reject.

- [ ] **Step 6: Run the tests, one command at a time**

```bash
node --import tsx --import ./scripts/yaml/registerYaml.ts --test --test-timeout=600000 src/stock/textFit/__tests__/ownBoxStockTextFit.integration.test.tsx
node --import tsx --import ./scripts/yaml/registerYaml.ts --test --test-timeout=600000 src/videoTheme/builtInVideoThemes/__tests__/studioFontAdmission.integration.test.ts
node --import tsx --import ./scripts/yaml/registerYaml.ts --test --test-timeout=600000 src/__tests__/scene-films-follow-a-sentinel-theme.integration.test.tsx
node --import tsx --import ./scripts/yaml/registerYaml.ts --test --test-timeout=600000 scripts/videoTheme/__tests__/renderers-draw-no-literals.integration.test.ts
grep -rlE "data-pipeline|dot-matrix|line-trace|node-traversal|orbital-system|packet-stream|plexus-field|radial-network|scan-lines|schema-mapping|source-merge|stagger-cards|status-cycle|word-reveal|DataPipeline|DotMatrix|LineTrace|NodeTraversal|OrbitalSystem|PacketStream|PlexusField|RadialNetwork|ScanLines|SchemaMapping|SourceMerge|StaggerCards|StatusCycle|WordReveal" src scripts --include='*.test.ts' --include='*.test.tsx'
```

Run each file the grep lists the same way. Expected: every file reports `fail 0`. When the admission test fails with "resolved known overlaps", remove the named preset from `KNOWN_SVG_OVERLAP_PRESETS` in that test and run it again.

- [ ] **Step 7: Type check and lint**

From the repo root:

```bash
pnpm type-check:video-producer
pnpm exec oxlint apps/ava-video-producer/src/stock/graphics-data/DataPipeline apps/ava-video-producer/src/stock/presets/DataPipeline apps/ava-video-producer/src/stock/graphics-interface/DotMatrix apps/ava-video-producer/src/stock/presets/DotMatrix apps/ava-video-producer/src/stock/graphics-charts/LineTrace apps/ava-video-producer/src/stock/presets/LineTrace apps/ava-video-producer/src/stock/graphics-networks/NodeTraversal apps/ava-video-producer/src/stock/presets/NodeTraversal apps/ava-video-producer/src/stock/graphics-networks/OrbitalSystem apps/ava-video-producer/src/stock/presets/OrbitalSystem apps/ava-video-producer/src/stock/graphics-data/PacketStream apps/ava-video-producer/src/stock/presets/PacketStream apps/ava-video-producer/src/stock/graphics-networks/PlexusField apps/ava-video-producer/src/stock/presets/PlexusField apps/ava-video-producer/src/stock/graphics-networks/RadialNetwork apps/ava-video-producer/src/stock/presets/RadialNetwork apps/ava-video-producer/src/stock/graphics-code/ScanLines apps/ava-video-producer/src/stock/presets/ScanLines apps/ava-video-producer/src/stock/graphics-data/SchemaMapping apps/ava-video-producer/src/stock/presets/SchemaMapping apps/ava-video-producer/src/stock/graphics-data/SourceMerge apps/ava-video-producer/src/stock/presets/SourceMerge apps/ava-video-producer/src/stock/graphics-interface/StaggerCards apps/ava-video-producer/src/stock/presets/StaggerCards apps/ava-video-producer/src/stock/graphics-interface/StatusCycle apps/ava-video-producer/src/stock/presets/StatusCycle apps/ava-video-producer/src/stock/graphics-interface/WordReveal apps/ava-video-producer/src/stock/presets/WordReveal
```

Expected: exit 0 and no lint errors. After a lint fix in a drawing file, run Step 4 again.

- [ ] **Step 8: Commit, one commit per preset**

```bash
git add -A apps/ava-video-producer
git commit -m "refactor(ava-video-producer): measure data pipeline text where it draws"
```

Use the matching title for each preset. Commit shared test changes with the last preset of the batch.

- [ ] **Step 9: Report for review**

Per preset: converted or left on declared slots with what it needs, files and lines against `develop` from `git diff --shortstat 61095ec72 HEAD -- <paths>`, the `develop` width gates and where each was restated, the gate line, every `curatedLoosened` and `stressChanged` entry with its class, and the last lines of each test and type-check command.

- [ ] **Step 10: After the reviews and the fix round, take in the integration branch**

When the controller says the reviews are settled, run from the worktree root:

```bash
git merge feat/font-paint-measured-bulk
```

Resolve conflicts in the shared test files by keeping both sides' lines. Then repeat Steps 4, 6 and 7 and report their final lines. Do not merge into `feat/font-paint-measured-bulk` yourself.

---

### Task 6: Batch 02 (13 presets)

help-me-pick: implement L3 (hours=12 cause=unknown material=unfamiliar stakes=none verified=yes)

High-risk: no

Branch: `feat/font-bulk-b02`, in its own worktree, cut from the tip of `feat/font-paint-measured-bulk`.

Presets: `charge-reference-alignment`, `expectation-overlay-check`, `gis-layer-intersection-tally`, `invalid-table-quarantine`, `late-type-evidence`, `person-led-support-calendar`, `pooled-donor-allocation`, `release-repair-obligations`, `resumable-byte-transfer`, `schema-column-evolution`, `aquifer-allocation-balance`, `battery-dispatch-balance`, `benefit-shortfall-correction`.

Presets that share a slot-test harness file, and so must be converted together: charge-reference-alignment, expectation-overlay-check, gis-layer-intersection-tally, invalid-table-quarantine, late-type-evidence, person-led-support-calendar, pooled-donor-allocation, release-repair-obligations, resumable-byte-transfer, schema-column-evolution | aquifer-allocation-balance, battery-dispatch-balance, benefit-shortfall-correction.

- On the known-overlap list today: `gis-layer-intersection-tally`, `person-led-support-calendar`, `pooled-donor-allocation`. Expect the admission test to ask for some of them to be removed.
- Lay text out from measured lines: `gis-layer-intersection-tally`. Their drawing needs the measured run, from `measureSlotForPaint` or `MeasuredSvgText`.

**Files:**
- Modify or delete: `src/stock/presets/ChargeReferenceAlignment/`, `src/stock/presets/ExpectationOverlayCheck/`, `src/stock/presets/GisLayerIntersectionTally/`, `src/stock/presets/InvalidTableQuarantine/`, `src/stock/presets/LateTypeEvidence/`, `src/stock/presets/PersonLedSupportCalendar/`, `src/stock/presets/PooledDonorAllocation/`, `src/stock/presets/ReleaseRepairObligations/`, `src/stock/presets/ResumableByteTransfer/`, `src/stock/presets/SchemaColumnEvolution/`, `src/stock/presets/AquiferAllocationBalance/`, `src/stock/presets/BatteryDispatchBalance/`, `src/stock/presets/BenefitShortfallCorrection/`
- Modify: `src/stock/textFit/__tests__/ownBoxStockTextFit.integration.test.tsx`, `src/videoTheme/builtInVideoThemes/__tests__/studioFontAdmission.integration.test.ts`
- Delete: slot tests and harness entries for these presets under `src/stock/__tests__/`

- [ ] **Step 1: Record the baseline on the untouched tree**

Run from `apps/ava-video-producer`:

```bash
PRESETS=charge-reference-alignment,expectation-overlay-check,gis-layer-intersection-tally,invalid-table-quarantine,late-type-evidence,person-led-support-calendar,pooled-donor-allocation,release-repair-obligations,resumable-byte-transfer,schema-column-evolution,aquifer-allocation-balance,battery-dispatch-balance,benefit-shortfall-correction MODE=baseline node --import tsx --import ./scripts/yaml/registerYaml.ts scripts/textFit/comparePaintMeasured.mts
```

Expected: one summary line with `"recorded":true` for each of the 13.

- [ ] **Step 2: Write the failing table rows**

In `src/stock/textFit/__tests__/ownBoxStockTextFit.integration.test.tsx`, add the 13 presets to `REJECTED_FIXTURES`, each with an empty list, as `"charge-reference-alignment": [],`.

Run: `node --import tsx --import ./scripts/yaml/registerYaml.ts --test --test-timeout=600000 src/stock/textFit/__tests__/ownBoxStockTextFit.integration.test.tsx`
Expected: FAIL for the new presets on `assert.equal(contract.textLayout, undefined)`.

- [ ] **Step 3: Convert each preset, simplest first**

For each preset follow the Procedure in `docs/font-system/paint-measured-conversion.md`, and check the result against "Seven mistakes the earlier conversions made" in this plan:

1. List the width gates in its `develop` schema with `git show 61095ec72:apps/ava-video-producer/src/stock/presets/<Name>/<Name>.schema.ts`.
2. Restore its drawing files with `git checkout 61095ec72 -- <paths>`, keeping the branch's contract, schema, fixtures, metadata and controls files.
3. Delete the slot producer, everything only it imports, and any `*CheckedLabel.tsx`, slot context, text-geometry, obstacle, clearance or pose file in the preset.
4. In the contract, remove `textLayout` and add `renderTextFit: true`, with the structural schema as `inputSchema`.
5. Make it compile and draw. Give every run a `fit` hint with `slotId`, `fieldPath` and bounds, and restate every `develop` width gate as `classicReference` at the drawing site.
6. List every state animated text can take in `envelopeTexts`.
7. Delete the preset's slot tests under `src/stock/__tests__/`, and remove only this preset from any harness or fixture file there that serves other presets too.

If a preset cannot pass the gate without a change to shared code, or without rebuilding a model of its own drawing, restore it to its state at the start of this task, leave it on declared slots, report exactly what it needs, and go on with the rest.

- [ ] **Step 4: Run the gate**

Run from `apps/ava-video-producer`:

```bash
PRESETS=charge-reference-alignment,expectation-overlay-check,gis-layer-intersection-tally,invalid-table-quarantine,late-type-evidence,person-led-support-calendar,pooled-donor-allocation,release-repair-obligations,resumable-byte-transfer,schema-column-evolution,aquifer-allocation-balance,battery-dispatch-balance,benefit-shortfall-correction node --import tsx --import ./scripts/yaml/registerYaml.ts scripts/textFit/comparePaintMeasured.mts; echo "exit $?"
```

Expected: `"failures":0` for every converted preset and `exit 0`. Fix the preset until it does. Do not edit the gate or a baseline.

- [ ] **Step 5: Classify what changed under the curated themes**

```bash
node -e 'const fs=require("fs");for(const p of ["charge-reference-alignment","expectation-overlay-check","gis-layer-intersection-tally","invalid-table-quarantine","late-type-evidence","person-led-support-calendar","pooled-donor-allocation","release-repair-obligations","resumable-byte-transfer","schema-column-evolution","aquifer-allocation-balance","battery-dispatch-balance","benefit-shortfall-correction"]){const r=JSON.parse(fs.readFileSync("../../.temp/paint-measured/"+p+".compare.json"));console.log(p,JSON.stringify({loosened:r.curatedLoosened,stress:r.stressChanged}));}'
```

For every entry decide: a neighbour-clearance rule (dropped on purpose), or an own-box difference. An own-box overflow that is now accepted is a defect: fix the hint and return to Step 4. Then set each preset's list in `REJECTED_FIXTURES` to the fixtures the curated themes still reject.

- [ ] **Step 6: Run the tests, one command at a time**

```bash
node --import tsx --import ./scripts/yaml/registerYaml.ts --test --test-timeout=600000 src/stock/textFit/__tests__/ownBoxStockTextFit.integration.test.tsx
node --import tsx --import ./scripts/yaml/registerYaml.ts --test --test-timeout=600000 src/videoTheme/builtInVideoThemes/__tests__/studioFontAdmission.integration.test.ts
node --import tsx --import ./scripts/yaml/registerYaml.ts --test --test-timeout=600000 src/__tests__/scene-films-follow-a-sentinel-theme.integration.test.tsx
node --import tsx --import ./scripts/yaml/registerYaml.ts --test --test-timeout=600000 scripts/videoTheme/__tests__/renderers-draw-no-literals.integration.test.ts
grep -rlE "charge-reference-alignment|expectation-overlay-check|gis-layer-intersection-tally|invalid-table-quarantine|late-type-evidence|person-led-support-calendar|pooled-donor-allocation|release-repair-obligations|resumable-byte-transfer|schema-column-evolution|aquifer-allocation-balance|battery-dispatch-balance|benefit-shortfall-correction|ChargeReferenceAlignment|ExpectationOverlayCheck|GisLayerIntersectionTally|InvalidTableQuarantine|LateTypeEvidence|PersonLedSupportCalendar|PooledDonorAllocation|ReleaseRepairObligations|ResumableByteTransfer|SchemaColumnEvolution|AquiferAllocationBalance|BatteryDispatchBalance|BenefitShortfallCorrection" src scripts --include='*.test.ts' --include='*.test.tsx'
```

Run each file the grep lists the same way. Expected: every file reports `fail 0`. When the admission test fails with "resolved known overlaps", remove the named preset from `KNOWN_SVG_OVERLAP_PRESETS` in that test and run it again.

- [ ] **Step 7: Type check and lint**

From the repo root:

```bash
pnpm type-check:video-producer
pnpm exec oxlint apps/ava-video-producer/src/stock/presets/ChargeReferenceAlignment apps/ava-video-producer/src/stock/presets/ExpectationOverlayCheck apps/ava-video-producer/src/stock/presets/GisLayerIntersectionTally apps/ava-video-producer/src/stock/presets/InvalidTableQuarantine apps/ava-video-producer/src/stock/presets/LateTypeEvidence apps/ava-video-producer/src/stock/presets/PersonLedSupportCalendar apps/ava-video-producer/src/stock/presets/PooledDonorAllocation apps/ava-video-producer/src/stock/presets/ReleaseRepairObligations apps/ava-video-producer/src/stock/presets/ResumableByteTransfer apps/ava-video-producer/src/stock/presets/SchemaColumnEvolution apps/ava-video-producer/src/stock/presets/AquiferAllocationBalance apps/ava-video-producer/src/stock/presets/BatteryDispatchBalance apps/ava-video-producer/src/stock/presets/BenefitShortfallCorrection
```

Expected: exit 0 and no lint errors. After a lint fix in a drawing file, run Step 4 again.

- [ ] **Step 8: Commit, one commit per preset**

```bash
git add -A apps/ava-video-producer
git commit -m "refactor(ava-video-producer): measure charge reference alignment text where it draws"
```

Use the matching title for each preset. Commit shared test changes with the last preset of the batch.

- [ ] **Step 9: Report for review**

Per preset: converted or left on declared slots with what it needs, files and lines against `develop` from `git diff --shortstat 61095ec72 HEAD -- <paths>`, the `develop` width gates and where each was restated, the gate line, every `curatedLoosened` and `stressChanged` entry with its class, and the last lines of each test and type-check command.

- [ ] **Step 10: After the reviews and the fix round, take in the integration branch**

When the controller says the reviews are settled, run from the worktree root:

```bash
git merge feat/font-paint-measured-bulk
```

Resolve conflicts in the shared test files by keeping both sides' lines. Then repeat Steps 4, 6 and 7 and report their final lines. Do not merge into `feat/font-paint-measured-bulk` yourself.

---

### Task 7: Batch 03 (13 presets)

help-me-pick: implement L3 (hours=12 cause=unknown material=unfamiliar stakes=none verified=yes)

High-risk: no

Branch: `feat/font-bulk-b03`, in its own worktree, cut from the tip of `feat/font-paint-measured-bulk`.

Presets: `boundary-regrouping-effect`, `bounded-location-displacement`, `carbon-storage-accounting`, `catchment-union-gaps`, `chosen-service-access`, `classroom-day-presence`, `cluster-epicurve-link`, `cold-chain-custody`, `classroom-access-rearrangement`, `household-market-choice`, `school-lunch-tray-composition`, `shared-experiment-predictions`, `actor-attribution-split`.

Presets that share a slot-test harness file, and so must be converted together: boundary-regrouping-effect, bounded-location-displacement, carbon-storage-accounting, catchment-union-gaps | chosen-service-access, classroom-day-presence, cluster-epicurve-link, cold-chain-custody | classroom-access-rearrangement, household-market-choice, school-lunch-tray-composition, shared-experiment-predictions | actor-attribution-split.

- Lay text out from measured lines: `classroom-access-rearrangement`, `household-market-choice`, `school-lunch-tray-composition`, `shared-experiment-predictions`. Their drawing needs the measured run, from `measureSlotForPaint` or `MeasuredSvgText`.

**Files:**
- Modify or delete: `src/stock/presets/BoundaryRegroupingEffect/`, `src/stock/presets/BoundedLocationDisplacement/`, `src/stock/presets/CarbonStorageAccounting/`, `src/stock/presets/CatchmentUnionGaps/`, `src/stock/presets/ChosenServiceAccess/`, `src/stock/presets/ClassroomDayPresence/`, `src/stock/presets/ClusterEpicurveLink/`, `src/stock/presets/ColdChainCustody/`, `src/stock/presets/ClassroomAccessRearrangement/`, `src/stock/presets/HouseholdMarketChoice/`, `src/stock/presets/SchoolLunchTrayComposition/`, `src/stock/presets/SharedExperimentPredictions/`, `src/stock/presets/ActorAttributionSplit/`
- Modify: `src/stock/textFit/__tests__/ownBoxStockTextFit.integration.test.tsx`, `src/videoTheme/builtInVideoThemes/__tests__/studioFontAdmission.integration.test.ts`
- Delete: slot tests and harness entries for these presets under `src/stock/__tests__/`

- [ ] **Step 1: Record the baseline on the untouched tree**

Run from `apps/ava-video-producer`:

```bash
PRESETS=boundary-regrouping-effect,bounded-location-displacement,carbon-storage-accounting,catchment-union-gaps,chosen-service-access,classroom-day-presence,cluster-epicurve-link,cold-chain-custody,classroom-access-rearrangement,household-market-choice,school-lunch-tray-composition,shared-experiment-predictions,actor-attribution-split MODE=baseline node --import tsx --import ./scripts/yaml/registerYaml.ts scripts/textFit/comparePaintMeasured.mts
```

Expected: one summary line with `"recorded":true` for each of the 13.

- [ ] **Step 2: Write the failing table rows**

In `src/stock/textFit/__tests__/ownBoxStockTextFit.integration.test.tsx`, add the 13 presets to `REJECTED_FIXTURES`, each with an empty list, as `"boundary-regrouping-effect": [],`.

Run: `node --import tsx --import ./scripts/yaml/registerYaml.ts --test --test-timeout=600000 src/stock/textFit/__tests__/ownBoxStockTextFit.integration.test.tsx`
Expected: FAIL for the new presets on `assert.equal(contract.textLayout, undefined)`.

- [ ] **Step 3: Convert each preset, simplest first**

For each preset follow the Procedure in `docs/font-system/paint-measured-conversion.md`, and check the result against "Seven mistakes the earlier conversions made" in this plan:

1. List the width gates in its `develop` schema with `git show 61095ec72:apps/ava-video-producer/src/stock/presets/<Name>/<Name>.schema.ts`.
2. Restore its drawing files with `git checkout 61095ec72 -- <paths>`, keeping the branch's contract, schema, fixtures, metadata and controls files.
3. Delete the slot producer, everything only it imports, and any `*CheckedLabel.tsx`, slot context, text-geometry, obstacle, clearance or pose file in the preset.
4. In the contract, remove `textLayout` and add `renderTextFit: true`, with the structural schema as `inputSchema`.
5. Make it compile and draw. Give every run a `fit` hint with `slotId`, `fieldPath` and bounds, and restate every `develop` width gate as `classicReference` at the drawing site.
6. List every state animated text can take in `envelopeTexts`.
7. Delete the preset's slot tests under `src/stock/__tests__/`, and remove only this preset from any harness or fixture file there that serves other presets too.

If a preset cannot pass the gate without a change to shared code, or without rebuilding a model of its own drawing, restore it to its state at the start of this task, leave it on declared slots, report exactly what it needs, and go on with the rest.

- [ ] **Step 4: Run the gate**

Run from `apps/ava-video-producer`:

```bash
PRESETS=boundary-regrouping-effect,bounded-location-displacement,carbon-storage-accounting,catchment-union-gaps,chosen-service-access,classroom-day-presence,cluster-epicurve-link,cold-chain-custody,classroom-access-rearrangement,household-market-choice,school-lunch-tray-composition,shared-experiment-predictions,actor-attribution-split node --import tsx --import ./scripts/yaml/registerYaml.ts scripts/textFit/comparePaintMeasured.mts; echo "exit $?"
```

Expected: `"failures":0` for every converted preset and `exit 0`. Fix the preset until it does. Do not edit the gate or a baseline.

- [ ] **Step 5: Classify what changed under the curated themes**

```bash
node -e 'const fs=require("fs");for(const p of ["boundary-regrouping-effect","bounded-location-displacement","carbon-storage-accounting","catchment-union-gaps","chosen-service-access","classroom-day-presence","cluster-epicurve-link","cold-chain-custody","classroom-access-rearrangement","household-market-choice","school-lunch-tray-composition","shared-experiment-predictions","actor-attribution-split"]){const r=JSON.parse(fs.readFileSync("../../.temp/paint-measured/"+p+".compare.json"));console.log(p,JSON.stringify({loosened:r.curatedLoosened,stress:r.stressChanged}));}'
```

For every entry decide: a neighbour-clearance rule (dropped on purpose), or an own-box difference. An own-box overflow that is now accepted is a defect: fix the hint and return to Step 4. Then set each preset's list in `REJECTED_FIXTURES` to the fixtures the curated themes still reject.

- [ ] **Step 6: Run the tests, one command at a time**

```bash
node --import tsx --import ./scripts/yaml/registerYaml.ts --test --test-timeout=600000 src/stock/textFit/__tests__/ownBoxStockTextFit.integration.test.tsx
node --import tsx --import ./scripts/yaml/registerYaml.ts --test --test-timeout=600000 src/videoTheme/builtInVideoThemes/__tests__/studioFontAdmission.integration.test.ts
node --import tsx --import ./scripts/yaml/registerYaml.ts --test --test-timeout=600000 src/__tests__/scene-films-follow-a-sentinel-theme.integration.test.tsx
node --import tsx --import ./scripts/yaml/registerYaml.ts --test --test-timeout=600000 scripts/videoTheme/__tests__/renderers-draw-no-literals.integration.test.ts
grep -rlE "boundary-regrouping-effect|bounded-location-displacement|carbon-storage-accounting|catchment-union-gaps|chosen-service-access|classroom-day-presence|cluster-epicurve-link|cold-chain-custody|classroom-access-rearrangement|household-market-choice|school-lunch-tray-composition|shared-experiment-predictions|actor-attribution-split|BoundaryRegroupingEffect|BoundedLocationDisplacement|CarbonStorageAccounting|CatchmentUnionGaps|ChosenServiceAccess|ClassroomDayPresence|ClusterEpicurveLink|ColdChainCustody|ClassroomAccessRearrangement|HouseholdMarketChoice|SchoolLunchTrayComposition|SharedExperimentPredictions|ActorAttributionSplit" src scripts --include='*.test.ts' --include='*.test.tsx'
```

Run each file the grep lists the same way. Expected: every file reports `fail 0`. When the admission test fails with "resolved known overlaps", remove the named preset from `KNOWN_SVG_OVERLAP_PRESETS` in that test and run it again.

- [ ] **Step 7: Type check and lint**

From the repo root:

```bash
pnpm type-check:video-producer
pnpm exec oxlint apps/ava-video-producer/src/stock/presets/BoundaryRegroupingEffect apps/ava-video-producer/src/stock/presets/BoundedLocationDisplacement apps/ava-video-producer/src/stock/presets/CarbonStorageAccounting apps/ava-video-producer/src/stock/presets/CatchmentUnionGaps apps/ava-video-producer/src/stock/presets/ChosenServiceAccess apps/ava-video-producer/src/stock/presets/ClassroomDayPresence apps/ava-video-producer/src/stock/presets/ClusterEpicurveLink apps/ava-video-producer/src/stock/presets/ColdChainCustody apps/ava-video-producer/src/stock/presets/ClassroomAccessRearrangement apps/ava-video-producer/src/stock/presets/HouseholdMarketChoice apps/ava-video-producer/src/stock/presets/SchoolLunchTrayComposition apps/ava-video-producer/src/stock/presets/SharedExperimentPredictions apps/ava-video-producer/src/stock/presets/ActorAttributionSplit
```

Expected: exit 0 and no lint errors. After a lint fix in a drawing file, run Step 4 again.

- [ ] **Step 8: Commit, one commit per preset**

```bash
git add -A apps/ava-video-producer
git commit -m "refactor(ava-video-producer): measure boundary regrouping effect text where it draws"
```

Use the matching title for each preset. Commit shared test changes with the last preset of the batch.

- [ ] **Step 9: Report for review**

Per preset: converted or left on declared slots with what it needs, files and lines against `develop` from `git diff --shortstat 61095ec72 HEAD -- <paths>`, the `develop` width gates and where each was restated, the gate line, every `curatedLoosened` and `stressChanged` entry with its class, and the last lines of each test and type-check command.

- [ ] **Step 10: After the reviews and the fix round, take in the integration branch**

When the controller says the reviews are settled, run from the worktree root:

```bash
git merge feat/font-paint-measured-bulk
```

Resolve conflicts in the shared test files by keeping both sides' lines. Then repeat Steps 4, 6 and 7 and report their final lines. Do not merge into `feat/font-paint-measured-bulk` yourself.

---

### Task 8: Batch 04 (13 presets)

help-me-pick: implement L3 (hours=12 cause=unknown material=unfamiliar stakes=none verified=yes)

High-risk: no

Branch: `feat/font-bulk-b04`, in its own worktree, cut from the tip of `feat/font-paint-measured-bulk`.

Presets: `contour-sediment-retention`, `dose-cohort-return-paths`, `environmental-observation-gaps`, `fictional-conflict-globe`, `custody-transfer`, `dashboard-slot-assembly`, `disclosure-aperture`, `exception-detour`, `effective-permission-grants`, `equal-count-unequal-volume`, `expertise-role-exchange`, `peer-contribution-recognition`, `choropleth-class-breaks`.

Presets that share a slot-test harness file, and so must be converted together: contour-sediment-retention, dose-cohort-return-paths, environmental-observation-gaps, fictional-conflict-globe | custody-transfer, dashboard-slot-assembly, disclosure-aperture, exception-detour | effective-permission-grants, equal-count-unequal-volume, expertise-role-exchange, peer-contribution-recognition | choropleth-class-breaks.

- On the known-overlap list today: `environmental-observation-gaps`, `disclosure-aperture`. Expect the admission test to ask for some of them to be removed.

**Files:**
- Modify or delete: `src/stock/presets/ContourSedimentRetention/`, `src/stock/presets/DoseCohortReturnPaths/`, `src/stock/presets/EnvironmentalObservationGaps/`, `src/stock/presets/FictionalConflictGlobe/`, `src/stock/presets/CustodyTransfer/`, `src/stock/presets/DashboardSlotAssembly/`, `src/stock/presets/DisclosureAperture/`, `src/stock/presets/ExceptionDetour/`, `src/stock/presets/EffectivePermissionGrants/`, `src/stock/presets/EqualCountUnequalVolume/`, `src/stock/presets/ExpertiseRoleExchange/`, `src/stock/presets/PeerContributionRecognition/`, `src/stock/presets/ChoroplethClassBreaks/`
- Modify: `src/stock/textFit/__tests__/ownBoxStockTextFit.integration.test.tsx`, `src/videoTheme/builtInVideoThemes/__tests__/studioFontAdmission.integration.test.ts`
- Delete: slot tests and harness entries for these presets under `src/stock/__tests__/`

- [ ] **Step 1: Record the baseline on the untouched tree**

Run from `apps/ava-video-producer`:

```bash
PRESETS=contour-sediment-retention,dose-cohort-return-paths,environmental-observation-gaps,fictional-conflict-globe,custody-transfer,dashboard-slot-assembly,disclosure-aperture,exception-detour,effective-permission-grants,equal-count-unequal-volume,expertise-role-exchange,peer-contribution-recognition,choropleth-class-breaks MODE=baseline node --import tsx --import ./scripts/yaml/registerYaml.ts scripts/textFit/comparePaintMeasured.mts
```

Expected: one summary line with `"recorded":true` for each of the 13.

- [ ] **Step 2: Write the failing table rows**

In `src/stock/textFit/__tests__/ownBoxStockTextFit.integration.test.tsx`, add the 13 presets to `REJECTED_FIXTURES`, each with an empty list, as `"contour-sediment-retention": [],`.

Run: `node --import tsx --import ./scripts/yaml/registerYaml.ts --test --test-timeout=600000 src/stock/textFit/__tests__/ownBoxStockTextFit.integration.test.tsx`
Expected: FAIL for the new presets on `assert.equal(contract.textLayout, undefined)`.

- [ ] **Step 3: Convert each preset, simplest first**

For each preset follow the Procedure in `docs/font-system/paint-measured-conversion.md`, and check the result against "Seven mistakes the earlier conversions made" in this plan:

1. List the width gates in its `develop` schema with `git show 61095ec72:apps/ava-video-producer/src/stock/presets/<Name>/<Name>.schema.ts`.
2. Restore its drawing files with `git checkout 61095ec72 -- <paths>`, keeping the branch's contract, schema, fixtures, metadata and controls files.
3. Delete the slot producer, everything only it imports, and any `*CheckedLabel.tsx`, slot context, text-geometry, obstacle, clearance or pose file in the preset.
4. In the contract, remove `textLayout` and add `renderTextFit: true`, with the structural schema as `inputSchema`.
5. Make it compile and draw. Give every run a `fit` hint with `slotId`, `fieldPath` and bounds, and restate every `develop` width gate as `classicReference` at the drawing site.
6. List every state animated text can take in `envelopeTexts`.
7. Delete the preset's slot tests under `src/stock/__tests__/`, and remove only this preset from any harness or fixture file there that serves other presets too.

If a preset cannot pass the gate without a change to shared code, or without rebuilding a model of its own drawing, restore it to its state at the start of this task, leave it on declared slots, report exactly what it needs, and go on with the rest.

- [ ] **Step 4: Run the gate**

Run from `apps/ava-video-producer`:

```bash
PRESETS=contour-sediment-retention,dose-cohort-return-paths,environmental-observation-gaps,fictional-conflict-globe,custody-transfer,dashboard-slot-assembly,disclosure-aperture,exception-detour,effective-permission-grants,equal-count-unequal-volume,expertise-role-exchange,peer-contribution-recognition,choropleth-class-breaks node --import tsx --import ./scripts/yaml/registerYaml.ts scripts/textFit/comparePaintMeasured.mts; echo "exit $?"
```

Expected: `"failures":0` for every converted preset and `exit 0`. Fix the preset until it does. Do not edit the gate or a baseline.

- [ ] **Step 5: Classify what changed under the curated themes**

```bash
node -e 'const fs=require("fs");for(const p of ["contour-sediment-retention","dose-cohort-return-paths","environmental-observation-gaps","fictional-conflict-globe","custody-transfer","dashboard-slot-assembly","disclosure-aperture","exception-detour","effective-permission-grants","equal-count-unequal-volume","expertise-role-exchange","peer-contribution-recognition","choropleth-class-breaks"]){const r=JSON.parse(fs.readFileSync("../../.temp/paint-measured/"+p+".compare.json"));console.log(p,JSON.stringify({loosened:r.curatedLoosened,stress:r.stressChanged}));}'
```

For every entry decide: a neighbour-clearance rule (dropped on purpose), or an own-box difference. An own-box overflow that is now accepted is a defect: fix the hint and return to Step 4. Then set each preset's list in `REJECTED_FIXTURES` to the fixtures the curated themes still reject.

- [ ] **Step 6: Run the tests, one command at a time**

```bash
node --import tsx --import ./scripts/yaml/registerYaml.ts --test --test-timeout=600000 src/stock/textFit/__tests__/ownBoxStockTextFit.integration.test.tsx
node --import tsx --import ./scripts/yaml/registerYaml.ts --test --test-timeout=600000 src/videoTheme/builtInVideoThemes/__tests__/studioFontAdmission.integration.test.ts
node --import tsx --import ./scripts/yaml/registerYaml.ts --test --test-timeout=600000 src/__tests__/scene-films-follow-a-sentinel-theme.integration.test.tsx
node --import tsx --import ./scripts/yaml/registerYaml.ts --test --test-timeout=600000 scripts/videoTheme/__tests__/renderers-draw-no-literals.integration.test.ts
grep -rlE "contour-sediment-retention|dose-cohort-return-paths|environmental-observation-gaps|fictional-conflict-globe|custody-transfer|dashboard-slot-assembly|disclosure-aperture|exception-detour|effective-permission-grants|equal-count-unequal-volume|expertise-role-exchange|peer-contribution-recognition|choropleth-class-breaks|ContourSedimentRetention|DoseCohortReturnPaths|EnvironmentalObservationGaps|FictionalConflictGlobe|CustodyTransfer|DashboardSlotAssembly|DisclosureAperture|ExceptionDetour|EffectivePermissionGrants|EqualCountUnequalVolume|ExpertiseRoleExchange|PeerContributionRecognition|ChoroplethClassBreaks" src scripts --include='*.test.ts' --include='*.test.tsx'
```

Run each file the grep lists the same way. Expected: every file reports `fail 0`. When the admission test fails with "resolved known overlaps", remove the named preset from `KNOWN_SVG_OVERLAP_PRESETS` in that test and run it again.

- [ ] **Step 7: Type check and lint**

From the repo root:

```bash
pnpm type-check:video-producer
pnpm exec oxlint apps/ava-video-producer/src/stock/presets/ContourSedimentRetention apps/ava-video-producer/src/stock/presets/DoseCohortReturnPaths apps/ava-video-producer/src/stock/presets/EnvironmentalObservationGaps apps/ava-video-producer/src/stock/presets/FictionalConflictGlobe apps/ava-video-producer/src/stock/presets/CustodyTransfer apps/ava-video-producer/src/stock/presets/DashboardSlotAssembly apps/ava-video-producer/src/stock/presets/DisclosureAperture apps/ava-video-producer/src/stock/presets/ExceptionDetour apps/ava-video-producer/src/stock/presets/EffectivePermissionGrants apps/ava-video-producer/src/stock/presets/EqualCountUnequalVolume apps/ava-video-producer/src/stock/presets/ExpertiseRoleExchange apps/ava-video-producer/src/stock/presets/PeerContributionRecognition apps/ava-video-producer/src/stock/presets/ChoroplethClassBreaks
```

Expected: exit 0 and no lint errors. After a lint fix in a drawing file, run Step 4 again.

- [ ] **Step 8: Commit, one commit per preset**

```bash
git add -A apps/ava-video-producer
git commit -m "refactor(ava-video-producer): measure contour sediment retention text where it draws"
```

Use the matching title for each preset. Commit shared test changes with the last preset of the batch.

- [ ] **Step 9: Report for review**

Per preset: converted or left on declared slots with what it needs, files and lines against `develop` from `git diff --shortstat 61095ec72 HEAD -- <paths>`, the `develop` width gates and where each was restated, the gate line, every `curatedLoosened` and `stressChanged` entry with its class, and the last lines of each test and type-check command.

- [ ] **Step 10: After the reviews and the fix round, take in the integration branch**

When the controller says the reviews are settled, run from the worktree root:

```bash
git merge feat/font-paint-measured-bulk
```

Resolve conflicts in the shared test files by keeping both sides' lines. Then repeat Steps 4, 6 and 7 and report their final lines. Do not merge into `feat/font-paint-measured-bulk` yourself.

---

### Task 9: Batch 05 (13 presets)

help-me-pick: implement L3 (hours=12 cause=unknown material=unfamiliar stakes=none verified=yes)

High-risk: no

Branch: `feat/font-bulk-b05`, in its own worktree, cut from the tip of `feat/font-paint-measured-bulk`.

Presets: `fraction-material-translation`, `returning-learner-worktable`, `shared-reading-circles`, `teacher-learning-cover`, `grievance-remedy-retest`, `habitat-corridor-reconnection`, `interpreted-case-dialogue`, `location-uncertainty-boundary`, `journal-receipts`, `linked-parameter-rehearsal`, `offline-ledger`, `pocket-inference`, `coordinate-frame-registration`.

Presets that share a slot-test harness file, and so must be converted together: fraction-material-translation, returning-learner-worktable, shared-reading-circles, teacher-learning-cover | grievance-remedy-retest, habitat-corridor-reconnection, interpreted-case-dialogue, location-uncertainty-boundary | journal-receipts, linked-parameter-rehearsal, offline-ledger, pocket-inference | coordinate-frame-registration.

- On the known-overlap list today: `journal-receipts`, `linked-parameter-rehearsal`. Expect the admission test to ask for some of them to be removed.
- Lay text out from measured lines: `fraction-material-translation`, `returning-learner-worktable`, `shared-reading-circles`, `teacher-learning-cover`. Their drawing needs the measured run, from `measureSlotForPaint` or `MeasuredSvgText`.

**Files:**
- Modify or delete: `src/stock/presets/FractionMaterialTranslation/`, `src/stock/presets/ReturningLearnerWorktable/`, `src/stock/presets/SharedReadingCircles/`, `src/stock/presets/TeacherLearningCover/`, `src/stock/presets/GrievanceRemedyRetest/`, `src/stock/presets/HabitatCorridorReconnection/`, `src/stock/presets/InterpretedCaseDialogue/`, `src/stock/presets/LocationUncertaintyBoundary/`, `src/stock/presets/JournalReceipts/`, `src/stock/presets/LinkedParameterRehearsal/`, `src/stock/presets/OfflineLedger/`, `src/stock/presets/PocketInference/`, `src/stock/presets/CoordinateFrameRegistration/`
- Modify: `src/stock/textFit/__tests__/ownBoxStockTextFit.integration.test.tsx`, `src/videoTheme/builtInVideoThemes/__tests__/studioFontAdmission.integration.test.ts`
- Delete: slot tests and harness entries for these presets under `src/stock/__tests__/`

- [ ] **Step 1: Record the baseline on the untouched tree**

Run from `apps/ava-video-producer`:

```bash
PRESETS=fraction-material-translation,returning-learner-worktable,shared-reading-circles,teacher-learning-cover,grievance-remedy-retest,habitat-corridor-reconnection,interpreted-case-dialogue,location-uncertainty-boundary,journal-receipts,linked-parameter-rehearsal,offline-ledger,pocket-inference,coordinate-frame-registration MODE=baseline node --import tsx --import ./scripts/yaml/registerYaml.ts scripts/textFit/comparePaintMeasured.mts
```

Expected: one summary line with `"recorded":true` for each of the 13.

- [ ] **Step 2: Write the failing table rows**

In `src/stock/textFit/__tests__/ownBoxStockTextFit.integration.test.tsx`, add the 13 presets to `REJECTED_FIXTURES`, each with an empty list, as `"fraction-material-translation": [],`.

Run: `node --import tsx --import ./scripts/yaml/registerYaml.ts --test --test-timeout=600000 src/stock/textFit/__tests__/ownBoxStockTextFit.integration.test.tsx`
Expected: FAIL for the new presets on `assert.equal(contract.textLayout, undefined)`.

- [ ] **Step 3: Convert each preset, simplest first**

For each preset follow the Procedure in `docs/font-system/paint-measured-conversion.md`, and check the result against "Seven mistakes the earlier conversions made" in this plan:

1. List the width gates in its `develop` schema with `git show 61095ec72:apps/ava-video-producer/src/stock/presets/<Name>/<Name>.schema.ts`.
2. Restore its drawing files with `git checkout 61095ec72 -- <paths>`, keeping the branch's contract, schema, fixtures, metadata and controls files.
3. Delete the slot producer, everything only it imports, and any `*CheckedLabel.tsx`, slot context, text-geometry, obstacle, clearance or pose file in the preset.
4. In the contract, remove `textLayout` and add `renderTextFit: true`, with the structural schema as `inputSchema`.
5. Make it compile and draw. Give every run a `fit` hint with `slotId`, `fieldPath` and bounds, and restate every `develop` width gate as `classicReference` at the drawing site.
6. List every state animated text can take in `envelopeTexts`.
7. Delete the preset's slot tests under `src/stock/__tests__/`, and remove only this preset from any harness or fixture file there that serves other presets too.

If a preset cannot pass the gate without a change to shared code, or without rebuilding a model of its own drawing, restore it to its state at the start of this task, leave it on declared slots, report exactly what it needs, and go on with the rest.

- [ ] **Step 4: Run the gate**

Run from `apps/ava-video-producer`:

```bash
PRESETS=fraction-material-translation,returning-learner-worktable,shared-reading-circles,teacher-learning-cover,grievance-remedy-retest,habitat-corridor-reconnection,interpreted-case-dialogue,location-uncertainty-boundary,journal-receipts,linked-parameter-rehearsal,offline-ledger,pocket-inference,coordinate-frame-registration node --import tsx --import ./scripts/yaml/registerYaml.ts scripts/textFit/comparePaintMeasured.mts; echo "exit $?"
```

Expected: `"failures":0` for every converted preset and `exit 0`. Fix the preset until it does. Do not edit the gate or a baseline.

- [ ] **Step 5: Classify what changed under the curated themes**

```bash
node -e 'const fs=require("fs");for(const p of ["fraction-material-translation","returning-learner-worktable","shared-reading-circles","teacher-learning-cover","grievance-remedy-retest","habitat-corridor-reconnection","interpreted-case-dialogue","location-uncertainty-boundary","journal-receipts","linked-parameter-rehearsal","offline-ledger","pocket-inference","coordinate-frame-registration"]){const r=JSON.parse(fs.readFileSync("../../.temp/paint-measured/"+p+".compare.json"));console.log(p,JSON.stringify({loosened:r.curatedLoosened,stress:r.stressChanged}));}'
```

For every entry decide: a neighbour-clearance rule (dropped on purpose), or an own-box difference. An own-box overflow that is now accepted is a defect: fix the hint and return to Step 4. Then set each preset's list in `REJECTED_FIXTURES` to the fixtures the curated themes still reject.

- [ ] **Step 6: Run the tests, one command at a time**

```bash
node --import tsx --import ./scripts/yaml/registerYaml.ts --test --test-timeout=600000 src/stock/textFit/__tests__/ownBoxStockTextFit.integration.test.tsx
node --import tsx --import ./scripts/yaml/registerYaml.ts --test --test-timeout=600000 src/videoTheme/builtInVideoThemes/__tests__/studioFontAdmission.integration.test.ts
node --import tsx --import ./scripts/yaml/registerYaml.ts --test --test-timeout=600000 src/__tests__/scene-films-follow-a-sentinel-theme.integration.test.tsx
node --import tsx --import ./scripts/yaml/registerYaml.ts --test --test-timeout=600000 scripts/videoTheme/__tests__/renderers-draw-no-literals.integration.test.ts
grep -rlE "fraction-material-translation|returning-learner-worktable|shared-reading-circles|teacher-learning-cover|grievance-remedy-retest|habitat-corridor-reconnection|interpreted-case-dialogue|location-uncertainty-boundary|journal-receipts|linked-parameter-rehearsal|offline-ledger|pocket-inference|coordinate-frame-registration|FractionMaterialTranslation|ReturningLearnerWorktable|SharedReadingCircles|TeacherLearningCover|GrievanceRemedyRetest|HabitatCorridorReconnection|InterpretedCaseDialogue|LocationUncertaintyBoundary|JournalReceipts|LinkedParameterRehearsal|OfflineLedger|PocketInference|CoordinateFrameRegistration" src scripts --include='*.test.ts' --include='*.test.tsx'
```

Run each file the grep lists the same way. Expected: every file reports `fail 0`. When the admission test fails with "resolved known overlaps", remove the named preset from `KNOWN_SVG_OVERLAP_PRESETS` in that test and run it again.

- [ ] **Step 7: Type check and lint**

From the repo root:

```bash
pnpm type-check:video-producer
pnpm exec oxlint apps/ava-video-producer/src/stock/presets/FractionMaterialTranslation apps/ava-video-producer/src/stock/presets/ReturningLearnerWorktable apps/ava-video-producer/src/stock/presets/SharedReadingCircles apps/ava-video-producer/src/stock/presets/TeacherLearningCover apps/ava-video-producer/src/stock/presets/GrievanceRemedyRetest apps/ava-video-producer/src/stock/presets/HabitatCorridorReconnection apps/ava-video-producer/src/stock/presets/InterpretedCaseDialogue apps/ava-video-producer/src/stock/presets/LocationUncertaintyBoundary apps/ava-video-producer/src/stock/presets/JournalReceipts apps/ava-video-producer/src/stock/presets/LinkedParameterRehearsal apps/ava-video-producer/src/stock/presets/OfflineLedger apps/ava-video-producer/src/stock/presets/PocketInference apps/ava-video-producer/src/stock/presets/CoordinateFrameRegistration
```

Expected: exit 0 and no lint errors. After a lint fix in a drawing file, run Step 4 again.

- [ ] **Step 8: Commit, one commit per preset**

```bash
git add -A apps/ava-video-producer
git commit -m "refactor(ava-video-producer): measure fraction material translation text where it draws"
```

Use the matching title for each preset. Commit shared test changes with the last preset of the batch.

- [ ] **Step 9: Report for review**

Per preset: converted or left on declared slots with what it needs, files and lines against `develop` from `git diff --shortstat 61095ec72 HEAD -- <paths>`, the `develop` width gates and where each was restated, the gate line, every `curatedLoosened` and `stressChanged` entry with its class, and the last lines of each test and type-check command.

- [ ] **Step 10: After the reviews and the fix round, take in the integration branch**

When the controller says the reviews are settled, run from the worktree root:

```bash
git merge feat/font-paint-measured-bulk
```

Resolve conflicts in the shared test files by keeping both sides' lines. Then repeat Steps 4, 6 and 7 and report their final lines. Do not merge into `feat/font-paint-measured-bulk` yourself.

---

### Task 10: Batch 06 (13 presets)

help-me-pick: implement L3 (hours=12 cause=unknown material=unfamiliar stakes=none verified=yes)

High-risk: no

Branch: `feat/font-bulk-b06`, in its own worktree, cut from the tip of `feat/font-paint-measured-bulk`.

Presets: `minimum-count-map-suppression`, `missed-visit-reconnect`, `mobile-clinic-relocation`, `outreach-household-revisits`, `parcel-setback-inset`, `population-normalized-map`, `private-case-conversation`, `public-works-measurement-check`, `pdf-nearest-label-review`, `predicate-pushdown-boundary`, `query-column-cache-growth`, `schema-plan-local-execution`, `coordinate-quality-triage`.

Presets that share a slot-test harness file, and so must be converted together: minimum-count-map-suppression, missed-visit-reconnect, mobile-clinic-relocation, outreach-household-revisits | parcel-setback-inset, population-normalized-map, private-case-conversation, public-works-measurement-check | pdf-nearest-label-review, predicate-pushdown-boundary, query-column-cache-growth, schema-plan-local-execution | coordinate-quality-triage.

- On the known-overlap list today: `outreach-household-revisits`, `private-case-conversation`, `public-works-measurement-check`. Expect the admission test to ask for some of them to be removed.

**Files:**
- Modify or delete: `src/stock/presets/MinimumCountMapSuppression/`, `src/stock/presets/MissedVisitReconnect/`, `src/stock/presets/MobileClinicRelocation/`, `src/stock/presets/OutreachHouseholdRevisits/`, `src/stock/presets/ParcelSetbackInset/`, `src/stock/presets/PopulationNormalizedMap/`, `src/stock/presets/PrivateCaseConversation/`, `src/stock/presets/PublicWorksMeasurementCheck/`, `src/stock/presets/PdfNearestLabelReview/`, `src/stock/presets/PredicatePushdownBoundary/`, `src/stock/presets/QueryColumnCacheGrowth/`, `src/stock/presets/SchemaPlanLocalExecution/`, `src/stock/presets/CoordinateQualityTriage/`
- Modify: `src/stock/textFit/__tests__/ownBoxStockTextFit.integration.test.tsx`, `src/videoTheme/builtInVideoThemes/__tests__/studioFontAdmission.integration.test.ts`
- Delete: slot tests and harness entries for these presets under `src/stock/__tests__/`

- [ ] **Step 1: Record the baseline on the untouched tree**

Run from `apps/ava-video-producer`:

```bash
PRESETS=minimum-count-map-suppression,missed-visit-reconnect,mobile-clinic-relocation,outreach-household-revisits,parcel-setback-inset,population-normalized-map,private-case-conversation,public-works-measurement-check,pdf-nearest-label-review,predicate-pushdown-boundary,query-column-cache-growth,schema-plan-local-execution,coordinate-quality-triage MODE=baseline node --import tsx --import ./scripts/yaml/registerYaml.ts scripts/textFit/comparePaintMeasured.mts
```

Expected: one summary line with `"recorded":true` for each of the 13.

- [ ] **Step 2: Write the failing table rows**

In `src/stock/textFit/__tests__/ownBoxStockTextFit.integration.test.tsx`, add the 13 presets to `REJECTED_FIXTURES`, each with an empty list, as `"minimum-count-map-suppression": [],`.

Run: `node --import tsx --import ./scripts/yaml/registerYaml.ts --test --test-timeout=600000 src/stock/textFit/__tests__/ownBoxStockTextFit.integration.test.tsx`
Expected: FAIL for the new presets on `assert.equal(contract.textLayout, undefined)`.

- [ ] **Step 3: Convert each preset, simplest first**

For each preset follow the Procedure in `docs/font-system/paint-measured-conversion.md`, and check the result against "Seven mistakes the earlier conversions made" in this plan:

1. List the width gates in its `develop` schema with `git show 61095ec72:apps/ava-video-producer/src/stock/presets/<Name>/<Name>.schema.ts`.
2. Restore its drawing files with `git checkout 61095ec72 -- <paths>`, keeping the branch's contract, schema, fixtures, metadata and controls files.
3. Delete the slot producer, everything only it imports, and any `*CheckedLabel.tsx`, slot context, text-geometry, obstacle, clearance or pose file in the preset.
4. In the contract, remove `textLayout` and add `renderTextFit: true`, with the structural schema as `inputSchema`.
5. Make it compile and draw. Give every run a `fit` hint with `slotId`, `fieldPath` and bounds, and restate every `develop` width gate as `classicReference` at the drawing site.
6. List every state animated text can take in `envelopeTexts`.
7. Delete the preset's slot tests under `src/stock/__tests__/`, and remove only this preset from any harness or fixture file there that serves other presets too.

If a preset cannot pass the gate without a change to shared code, or without rebuilding a model of its own drawing, restore it to its state at the start of this task, leave it on declared slots, report exactly what it needs, and go on with the rest.

- [ ] **Step 4: Run the gate**

Run from `apps/ava-video-producer`:

```bash
PRESETS=minimum-count-map-suppression,missed-visit-reconnect,mobile-clinic-relocation,outreach-household-revisits,parcel-setback-inset,population-normalized-map,private-case-conversation,public-works-measurement-check,pdf-nearest-label-review,predicate-pushdown-boundary,query-column-cache-growth,schema-plan-local-execution,coordinate-quality-triage node --import tsx --import ./scripts/yaml/registerYaml.ts scripts/textFit/comparePaintMeasured.mts; echo "exit $?"
```

Expected: `"failures":0` for every converted preset and `exit 0`. Fix the preset until it does. Do not edit the gate or a baseline.

- [ ] **Step 5: Classify what changed under the curated themes**

```bash
node -e 'const fs=require("fs");for(const p of ["minimum-count-map-suppression","missed-visit-reconnect","mobile-clinic-relocation","outreach-household-revisits","parcel-setback-inset","population-normalized-map","private-case-conversation","public-works-measurement-check","pdf-nearest-label-review","predicate-pushdown-boundary","query-column-cache-growth","schema-plan-local-execution","coordinate-quality-triage"]){const r=JSON.parse(fs.readFileSync("../../.temp/paint-measured/"+p+".compare.json"));console.log(p,JSON.stringify({loosened:r.curatedLoosened,stress:r.stressChanged}));}'
```

For every entry decide: a neighbour-clearance rule (dropped on purpose), or an own-box difference. An own-box overflow that is now accepted is a defect: fix the hint and return to Step 4. Then set each preset's list in `REJECTED_FIXTURES` to the fixtures the curated themes still reject.

- [ ] **Step 6: Run the tests, one command at a time**

```bash
node --import tsx --import ./scripts/yaml/registerYaml.ts --test --test-timeout=600000 src/stock/textFit/__tests__/ownBoxStockTextFit.integration.test.tsx
node --import tsx --import ./scripts/yaml/registerYaml.ts --test --test-timeout=600000 src/videoTheme/builtInVideoThemes/__tests__/studioFontAdmission.integration.test.ts
node --import tsx --import ./scripts/yaml/registerYaml.ts --test --test-timeout=600000 src/__tests__/scene-films-follow-a-sentinel-theme.integration.test.tsx
node --import tsx --import ./scripts/yaml/registerYaml.ts --test --test-timeout=600000 scripts/videoTheme/__tests__/renderers-draw-no-literals.integration.test.ts
grep -rlE "minimum-count-map-suppression|missed-visit-reconnect|mobile-clinic-relocation|outreach-household-revisits|parcel-setback-inset|population-normalized-map|private-case-conversation|public-works-measurement-check|pdf-nearest-label-review|predicate-pushdown-boundary|query-column-cache-growth|schema-plan-local-execution|coordinate-quality-triage|MinimumCountMapSuppression|MissedVisitReconnect|MobileClinicRelocation|OutreachHouseholdRevisits|ParcelSetbackInset|PopulationNormalizedMap|PrivateCaseConversation|PublicWorksMeasurementCheck|PdfNearestLabelReview|PredicatePushdownBoundary|QueryColumnCacheGrowth|SchemaPlanLocalExecution|CoordinateQualityTriage" src scripts --include='*.test.ts' --include='*.test.tsx'
```

Run each file the grep lists the same way. Expected: every file reports `fail 0`. When the admission test fails with "resolved known overlaps", remove the named preset from `KNOWN_SVG_OVERLAP_PRESETS` in that test and run it again.

- [ ] **Step 7: Type check and lint**

From the repo root:

```bash
pnpm type-check:video-producer
pnpm exec oxlint apps/ava-video-producer/src/stock/presets/MinimumCountMapSuppression apps/ava-video-producer/src/stock/presets/MissedVisitReconnect apps/ava-video-producer/src/stock/presets/MobileClinicRelocation apps/ava-video-producer/src/stock/presets/OutreachHouseholdRevisits apps/ava-video-producer/src/stock/presets/ParcelSetbackInset apps/ava-video-producer/src/stock/presets/PopulationNormalizedMap apps/ava-video-producer/src/stock/presets/PrivateCaseConversation apps/ava-video-producer/src/stock/presets/PublicWorksMeasurementCheck apps/ava-video-producer/src/stock/presets/PdfNearestLabelReview apps/ava-video-producer/src/stock/presets/PredicatePushdownBoundary apps/ava-video-producer/src/stock/presets/QueryColumnCacheGrowth apps/ava-video-producer/src/stock/presets/SchemaPlanLocalExecution apps/ava-video-producer/src/stock/presets/CoordinateQualityTriage
```

Expected: exit 0 and no lint errors. After a lint fix in a drawing file, run Step 4 again.

- [ ] **Step 8: Commit, one commit per preset**

```bash
git add -A apps/ava-video-producer
git commit -m "refactor(ava-video-producer): measure minimum count map suppression text where it draws"
```

Use the matching title for each preset. Commit shared test changes with the last preset of the batch.

- [ ] **Step 9: Report for review**

Per preset: converted or left on declared slots with what it needs, files and lines against `develop` from `git diff --shortstat 61095ec72 HEAD -- <paths>`, the `develop` width gates and where each was restated, the gate line, every `curatedLoosened` and `stressChanged` entry with its class, and the last lines of each test and type-check command.

- [ ] **Step 10: After the reviews and the fix round, take in the integration branch**

When the controller says the reviews are settled, run from the worktree root:

```bash
git merge feat/font-paint-measured-bulk
```

Resolve conflicts in the shared test files by keeping both sides' lines. Then repeat Steps 4, 6 and 7 and report their final lines. Do not merge into `feat/font-paint-measured-bulk` yourself.

---

### Task 11: Batch 07 (13 presets)

help-me-pick: implement L3 (hours=12 cause=unknown material=unfamiliar stakes=none verified=yes)

High-risk: no

Branch: `feat/font-bulk-b07`, in its own worktree, cut from the tip of `feat/font-paint-measured-bulk`.

Presets: `plugin-capability-install`, `portable-work-transfer`, `publication-snapshot-slice`, `recurring-leak-prevention`, `priority-insertion`, `reject-and-replace`, `revision-restore`, `schedule-buffer`, `protected-work-boundary`, `scope-aperture`, `support-request-response`, `term-limited-revenue-share`, `kernel-density-spread`.

Presets that share a slot-test harness file, and so must be converted together: plugin-capability-install, portable-work-transfer, publication-snapshot-slice, recurring-leak-prevention | priority-insertion, reject-and-replace, revision-restore, schedule-buffer | protected-work-boundary, scope-aperture, support-request-response, term-limited-revenue-share | kernel-density-spread.

- On the known-overlap list today: `portable-work-transfer`, `term-limited-revenue-share`. Expect the admission test to ask for some of them to be removed.

**Files:**
- Modify or delete: `src/stock/presets/PluginCapabilityInstall/`, `src/stock/presets/PortableWorkTransfer/`, `src/stock/presets/PublicationSnapshotSlice/`, `src/stock/presets/RecurringLeakPrevention/`, `src/stock/presets/PriorityInsertion/`, `src/stock/presets/RejectAndReplace/`, `src/stock/presets/RevisionRestore/`, `src/stock/presets/ScheduleBuffer/`, `src/stock/presets/ProtectedWorkBoundary/`, `src/stock/presets/ScopeAperture/`, `src/stock/presets/SupportRequestResponse/`, `src/stock/presets/TermLimitedRevenueShare/`, `src/stock/presets/KernelDensitySpread/`
- Modify: `src/stock/textFit/__tests__/ownBoxStockTextFit.integration.test.tsx`, `src/videoTheme/builtInVideoThemes/__tests__/studioFontAdmission.integration.test.ts`
- Delete: slot tests and harness entries for these presets under `src/stock/__tests__/`

- [ ] **Step 1: Record the baseline on the untouched tree**

Run from `apps/ava-video-producer`:

```bash
PRESETS=plugin-capability-install,portable-work-transfer,publication-snapshot-slice,recurring-leak-prevention,priority-insertion,reject-and-replace,revision-restore,schedule-buffer,protected-work-boundary,scope-aperture,support-request-response,term-limited-revenue-share,kernel-density-spread MODE=baseline node --import tsx --import ./scripts/yaml/registerYaml.ts scripts/textFit/comparePaintMeasured.mts
```

Expected: one summary line with `"recorded":true` for each of the 13.

- [ ] **Step 2: Write the failing table rows**

In `src/stock/textFit/__tests__/ownBoxStockTextFit.integration.test.tsx`, add the 13 presets to `REJECTED_FIXTURES`, each with an empty list, as `"plugin-capability-install": [],`.

Run: `node --import tsx --import ./scripts/yaml/registerYaml.ts --test --test-timeout=600000 src/stock/textFit/__tests__/ownBoxStockTextFit.integration.test.tsx`
Expected: FAIL for the new presets on `assert.equal(contract.textLayout, undefined)`.

- [ ] **Step 3: Convert each preset, simplest first**

For each preset follow the Procedure in `docs/font-system/paint-measured-conversion.md`, and check the result against "Seven mistakes the earlier conversions made" in this plan:

1. List the width gates in its `develop` schema with `git show 61095ec72:apps/ava-video-producer/src/stock/presets/<Name>/<Name>.schema.ts`.
2. Restore its drawing files with `git checkout 61095ec72 -- <paths>`, keeping the branch's contract, schema, fixtures, metadata and controls files.
3. Delete the slot producer, everything only it imports, and any `*CheckedLabel.tsx`, slot context, text-geometry, obstacle, clearance or pose file in the preset.
4. In the contract, remove `textLayout` and add `renderTextFit: true`, with the structural schema as `inputSchema`.
5. Make it compile and draw. Give every run a `fit` hint with `slotId`, `fieldPath` and bounds, and restate every `develop` width gate as `classicReference` at the drawing site.
6. List every state animated text can take in `envelopeTexts`.
7. Delete the preset's slot tests under `src/stock/__tests__/`, and remove only this preset from any harness or fixture file there that serves other presets too.

If a preset cannot pass the gate without a change to shared code, or without rebuilding a model of its own drawing, restore it to its state at the start of this task, leave it on declared slots, report exactly what it needs, and go on with the rest.

- [ ] **Step 4: Run the gate**

Run from `apps/ava-video-producer`:

```bash
PRESETS=plugin-capability-install,portable-work-transfer,publication-snapshot-slice,recurring-leak-prevention,priority-insertion,reject-and-replace,revision-restore,schedule-buffer,protected-work-boundary,scope-aperture,support-request-response,term-limited-revenue-share,kernel-density-spread node --import tsx --import ./scripts/yaml/registerYaml.ts scripts/textFit/comparePaintMeasured.mts; echo "exit $?"
```

Expected: `"failures":0` for every converted preset and `exit 0`. Fix the preset until it does. Do not edit the gate or a baseline.

- [ ] **Step 5: Classify what changed under the curated themes**

```bash
node -e 'const fs=require("fs");for(const p of ["plugin-capability-install","portable-work-transfer","publication-snapshot-slice","recurring-leak-prevention","priority-insertion","reject-and-replace","revision-restore","schedule-buffer","protected-work-boundary","scope-aperture","support-request-response","term-limited-revenue-share","kernel-density-spread"]){const r=JSON.parse(fs.readFileSync("../../.temp/paint-measured/"+p+".compare.json"));console.log(p,JSON.stringify({loosened:r.curatedLoosened,stress:r.stressChanged}));}'
```

For every entry decide: a neighbour-clearance rule (dropped on purpose), or an own-box difference. An own-box overflow that is now accepted is a defect: fix the hint and return to Step 4. Then set each preset's list in `REJECTED_FIXTURES` to the fixtures the curated themes still reject.

- [ ] **Step 6: Run the tests, one command at a time**

```bash
node --import tsx --import ./scripts/yaml/registerYaml.ts --test --test-timeout=600000 src/stock/textFit/__tests__/ownBoxStockTextFit.integration.test.tsx
node --import tsx --import ./scripts/yaml/registerYaml.ts --test --test-timeout=600000 src/videoTheme/builtInVideoThemes/__tests__/studioFontAdmission.integration.test.ts
node --import tsx --import ./scripts/yaml/registerYaml.ts --test --test-timeout=600000 src/__tests__/scene-films-follow-a-sentinel-theme.integration.test.tsx
node --import tsx --import ./scripts/yaml/registerYaml.ts --test --test-timeout=600000 scripts/videoTheme/__tests__/renderers-draw-no-literals.integration.test.ts
grep -rlE "plugin-capability-install|portable-work-transfer|publication-snapshot-slice|recurring-leak-prevention|priority-insertion|reject-and-replace|revision-restore|schedule-buffer|protected-work-boundary|scope-aperture|support-request-response|term-limited-revenue-share|kernel-density-spread|PluginCapabilityInstall|PortableWorkTransfer|PublicationSnapshotSlice|RecurringLeakPrevention|PriorityInsertion|RejectAndReplace|RevisionRestore|ScheduleBuffer|ProtectedWorkBoundary|ScopeAperture|SupportRequestResponse|TermLimitedRevenueShare|KernelDensitySpread" src scripts --include='*.test.ts' --include='*.test.tsx'
```

Run each file the grep lists the same way. Expected: every file reports `fail 0`. When the admission test fails with "resolved known overlaps", remove the named preset from `KNOWN_SVG_OVERLAP_PRESETS` in that test and run it again.

- [ ] **Step 7: Type check and lint**

From the repo root:

```bash
pnpm type-check:video-producer
pnpm exec oxlint apps/ava-video-producer/src/stock/presets/PluginCapabilityInstall apps/ava-video-producer/src/stock/presets/PortableWorkTransfer apps/ava-video-producer/src/stock/presets/PublicationSnapshotSlice apps/ava-video-producer/src/stock/presets/RecurringLeakPrevention apps/ava-video-producer/src/stock/presets/PriorityInsertion apps/ava-video-producer/src/stock/presets/RejectAndReplace apps/ava-video-producer/src/stock/presets/RevisionRestore apps/ava-video-producer/src/stock/presets/ScheduleBuffer apps/ava-video-producer/src/stock/presets/ProtectedWorkBoundary apps/ava-video-producer/src/stock/presets/ScopeAperture apps/ava-video-producer/src/stock/presets/SupportRequestResponse apps/ava-video-producer/src/stock/presets/TermLimitedRevenueShare apps/ava-video-producer/src/stock/presets/KernelDensitySpread
```

Expected: exit 0 and no lint errors. After a lint fix in a drawing file, run Step 4 again.

- [ ] **Step 8: Commit, one commit per preset**

```bash
git add -A apps/ava-video-producer
git commit -m "refactor(ava-video-producer): measure plugin capability install text where it draws"
```

Use the matching title for each preset. Commit shared test changes with the last preset of the batch.

- [ ] **Step 9: Report for review**

Per preset: converted or left on declared slots with what it needs, files and lines against `develop` from `git diff --shortstat 61095ec72 HEAD -- <paths>`, the `develop` width gates and where each was restated, the gate line, every `curatedLoosened` and `stressChanged` entry with its class, and the last lines of each test and type-check command.

- [ ] **Step 10: After the reviews and the fix round, take in the integration branch**

When the controller says the reviews are settled, run from the worktree root:

```bash
git merge feat/font-paint-measured-bulk
```

Resolve conflicts in the shared test files by keeping both sides' lines. Then repeat Steps 4, 6 and 7 and report their final lines. Do not merge into `feat/font-paint-measured-bulk` yourself.

---

### Task 12: Batch 08 (13 presets)

help-me-pick: implement L3 (hours=12 cause=unknown material=unfamiliar stakes=none verified=yes)

High-risk: no

Branch: `feat/font-bulk-b08`, in its own worktree, cut from the tip of `feat/font-paint-measured-bulk`.

Presets: `saved-seed-season-return`, `school-transition-rehearsal`, `shared-workshop-booking`, `shelter-usable-area-capacity`, `sealed-handoff`, `shared-foundation`, `uncertainty-unfold`, `work-decomposition`, `specimen-aliquot-balance`, `stormwater-storage-spill`, `stratified-spatial-sample`, `street-shade-installation`, `map-cluster-unfold`.

Presets that share a slot-test harness file, and so must be converted together: saved-seed-season-return, school-transition-rehearsal, shared-workshop-booking, shelter-usable-area-capacity | sealed-handoff, shared-foundation, uncertainty-unfold, work-decomposition | specimen-aliquot-balance, stormwater-storage-spill, stratified-spatial-sample, street-shade-installation | map-cluster-unfold.

- On the known-overlap list today: `school-transition-rehearsal`, `shared-workshop-booking`. Expect the admission test to ask for some of them to be removed.

**Files:**
- Modify or delete: `src/stock/presets/SavedSeedSeasonReturn/`, `src/stock/presets/SchoolTransitionRehearsal/`, `src/stock/presets/SharedWorkshopBooking/`, `src/stock/presets/ShelterUsableAreaCapacity/`, `src/stock/presets/SealedHandoff/`, `src/stock/presets/SharedFoundation/`, `src/stock/presets/UncertaintyUnfold/`, `src/stock/presets/WorkDecomposition/`, `src/stock/presets/SpecimenAliquotBalance/`, `src/stock/presets/StormwaterStorageSpill/`, `src/stock/presets/StratifiedSpatialSample/`, `src/stock/presets/StreetShadeInstallation/`, `src/stock/presets/MapClusterUnfold/`
- Modify: `src/stock/textFit/__tests__/ownBoxStockTextFit.integration.test.tsx`, `src/videoTheme/builtInVideoThemes/__tests__/studioFontAdmission.integration.test.ts`
- Delete: slot tests and harness entries for these presets under `src/stock/__tests__/`

- [ ] **Step 1: Record the baseline on the untouched tree**

Run from `apps/ava-video-producer`:

```bash
PRESETS=saved-seed-season-return,school-transition-rehearsal,shared-workshop-booking,shelter-usable-area-capacity,sealed-handoff,shared-foundation,uncertainty-unfold,work-decomposition,specimen-aliquot-balance,stormwater-storage-spill,stratified-spatial-sample,street-shade-installation,map-cluster-unfold MODE=baseline node --import tsx --import ./scripts/yaml/registerYaml.ts scripts/textFit/comparePaintMeasured.mts
```

Expected: one summary line with `"recorded":true` for each of the 13.

- [ ] **Step 2: Write the failing table rows**

In `src/stock/textFit/__tests__/ownBoxStockTextFit.integration.test.tsx`, add the 13 presets to `REJECTED_FIXTURES`, each with an empty list, as `"saved-seed-season-return": [],`.

Run: `node --import tsx --import ./scripts/yaml/registerYaml.ts --test --test-timeout=600000 src/stock/textFit/__tests__/ownBoxStockTextFit.integration.test.tsx`
Expected: FAIL for the new presets on `assert.equal(contract.textLayout, undefined)`.

- [ ] **Step 3: Convert each preset, simplest first**

For each preset follow the Procedure in `docs/font-system/paint-measured-conversion.md`, and check the result against "Seven mistakes the earlier conversions made" in this plan:

1. List the width gates in its `develop` schema with `git show 61095ec72:apps/ava-video-producer/src/stock/presets/<Name>/<Name>.schema.ts`.
2. Restore its drawing files with `git checkout 61095ec72 -- <paths>`, keeping the branch's contract, schema, fixtures, metadata and controls files.
3. Delete the slot producer, everything only it imports, and any `*CheckedLabel.tsx`, slot context, text-geometry, obstacle, clearance or pose file in the preset.
4. In the contract, remove `textLayout` and add `renderTextFit: true`, with the structural schema as `inputSchema`.
5. Make it compile and draw. Give every run a `fit` hint with `slotId`, `fieldPath` and bounds, and restate every `develop` width gate as `classicReference` at the drawing site.
6. List every state animated text can take in `envelopeTexts`.
7. Delete the preset's slot tests under `src/stock/__tests__/`, and remove only this preset from any harness or fixture file there that serves other presets too.

If a preset cannot pass the gate without a change to shared code, or without rebuilding a model of its own drawing, restore it to its state at the start of this task, leave it on declared slots, report exactly what it needs, and go on with the rest.

- [ ] **Step 4: Run the gate**

Run from `apps/ava-video-producer`:

```bash
PRESETS=saved-seed-season-return,school-transition-rehearsal,shared-workshop-booking,shelter-usable-area-capacity,sealed-handoff,shared-foundation,uncertainty-unfold,work-decomposition,specimen-aliquot-balance,stormwater-storage-spill,stratified-spatial-sample,street-shade-installation,map-cluster-unfold node --import tsx --import ./scripts/yaml/registerYaml.ts scripts/textFit/comparePaintMeasured.mts; echo "exit $?"
```

Expected: `"failures":0` for every converted preset and `exit 0`. Fix the preset until it does. Do not edit the gate or a baseline.

- [ ] **Step 5: Classify what changed under the curated themes**

```bash
node -e 'const fs=require("fs");for(const p of ["saved-seed-season-return","school-transition-rehearsal","shared-workshop-booking","shelter-usable-area-capacity","sealed-handoff","shared-foundation","uncertainty-unfold","work-decomposition","specimen-aliquot-balance","stormwater-storage-spill","stratified-spatial-sample","street-shade-installation","map-cluster-unfold"]){const r=JSON.parse(fs.readFileSync("../../.temp/paint-measured/"+p+".compare.json"));console.log(p,JSON.stringify({loosened:r.curatedLoosened,stress:r.stressChanged}));}'
```

For every entry decide: a neighbour-clearance rule (dropped on purpose), or an own-box difference. An own-box overflow that is now accepted is a defect: fix the hint and return to Step 4. Then set each preset's list in `REJECTED_FIXTURES` to the fixtures the curated themes still reject.

- [ ] **Step 6: Run the tests, one command at a time**

```bash
node --import tsx --import ./scripts/yaml/registerYaml.ts --test --test-timeout=600000 src/stock/textFit/__tests__/ownBoxStockTextFit.integration.test.tsx
node --import tsx --import ./scripts/yaml/registerYaml.ts --test --test-timeout=600000 src/videoTheme/builtInVideoThemes/__tests__/studioFontAdmission.integration.test.ts
node --import tsx --import ./scripts/yaml/registerYaml.ts --test --test-timeout=600000 src/__tests__/scene-films-follow-a-sentinel-theme.integration.test.tsx
node --import tsx --import ./scripts/yaml/registerYaml.ts --test --test-timeout=600000 scripts/videoTheme/__tests__/renderers-draw-no-literals.integration.test.ts
grep -rlE "saved-seed-season-return|school-transition-rehearsal|shared-workshop-booking|shelter-usable-area-capacity|sealed-handoff|shared-foundation|uncertainty-unfold|work-decomposition|specimen-aliquot-balance|stormwater-storage-spill|stratified-spatial-sample|street-shade-installation|map-cluster-unfold|SavedSeedSeasonReturn|SchoolTransitionRehearsal|SharedWorkshopBooking|ShelterUsableAreaCapacity|SealedHandoff|SharedFoundation|UncertaintyUnfold|WorkDecomposition|SpecimenAliquotBalance|StormwaterStorageSpill|StratifiedSpatialSample|StreetShadeInstallation|MapClusterUnfold" src scripts --include='*.test.ts' --include='*.test.tsx'
```

Run each file the grep lists the same way. Expected: every file reports `fail 0`. When the admission test fails with "resolved known overlaps", remove the named preset from `KNOWN_SVG_OVERLAP_PRESETS` in that test and run it again.

- [ ] **Step 7: Type check and lint**

From the repo root:

```bash
pnpm type-check:video-producer
pnpm exec oxlint apps/ava-video-producer/src/stock/presets/SavedSeedSeasonReturn apps/ava-video-producer/src/stock/presets/SchoolTransitionRehearsal apps/ava-video-producer/src/stock/presets/SharedWorkshopBooking apps/ava-video-producer/src/stock/presets/ShelterUsableAreaCapacity apps/ava-video-producer/src/stock/presets/SealedHandoff apps/ava-video-producer/src/stock/presets/SharedFoundation apps/ava-video-producer/src/stock/presets/UncertaintyUnfold apps/ava-video-producer/src/stock/presets/WorkDecomposition apps/ava-video-producer/src/stock/presets/SpecimenAliquotBalance apps/ava-video-producer/src/stock/presets/StormwaterStorageSpill apps/ava-video-producer/src/stock/presets/StratifiedSpatialSample apps/ava-video-producer/src/stock/presets/StreetShadeInstallation apps/ava-video-producer/src/stock/presets/MapClusterUnfold
```

Expected: exit 0 and no lint errors. After a lint fix in a drawing file, run Step 4 again.

- [ ] **Step 8: Commit, one commit per preset**

```bash
git add -A apps/ava-video-producer
git commit -m "refactor(ava-video-producer): measure saved seed season return text where it draws"
```

Use the matching title for each preset. Commit shared test changes with the last preset of the batch.

- [ ] **Step 9: Report for review**

Per preset: converted or left on declared slots with what it needs, files and lines against `develop` from `git diff --shortstat 61095ec72 HEAD -- <paths>`, the `develop` width gates and where each was restated, the gate line, every `curatedLoosened` and `stressChanged` entry with its class, and the last lines of each test and type-check command.

- [ ] **Step 10: After the reviews and the fix round, take in the integration branch**

When the controller says the reviews are settled, run from the worktree root:

```bash
git merge feat/font-paint-measured-bulk
```

Resolve conflicts in the shared test files by keeping both sides' lines. Then repeat Steps 4, 6 and 7 and report their final lines. Do not merge into `feat/font-paint-measured-bulk` yourself.

---

### Task 13: Batch 09 (13 presets)

help-me-pick: implement L3 (hours=12 cause=unknown material=unfamiliar stakes=none verified=yes)

High-risk: no

Branch: `feat/font-bulk-b09`, in its own worktree, cut from the tip of `feat/font-paint-measured-bulk`.

Presets: `surveillance-reporting-backfill`, `travel-time-network-frontier`, `vaccination-session-balance`, `voluntary-family-reunion`, `atomic-outbox-commit`, `cache-reuse`, `document-region-drift-check`, `batch-release`, `feedback-refinement`, `workspace-capacity-extension`, `duplicate-review-stack`, `entity-spine-assembly`, `filter-subscription-scope`.

Presets that share a slot-test harness file, and so must be converted together: surveillance-reporting-backfill, travel-time-network-frontier, vaccination-session-balance, voluntary-family-reunion | atomic-outbox-commit, cache-reuse, document-region-drift-check | batch-release, feedback-refinement, workspace-capacity-extension | duplicate-review-stack, entity-spine-assembly, filter-subscription-scope.

- No preset in this batch is on the known-overlap list or lays text out from measured lines.

**Files:**
- Modify or delete: `src/stock/presets/SurveillanceReportingBackfill/`, `src/stock/presets/TravelTimeNetworkFrontier/`, `src/stock/presets/VaccinationSessionBalance/`, `src/stock/presets/VoluntaryFamilyReunion/`, `src/stock/presets/AtomicOutboxCommit/`, `src/stock/presets/CacheReuse/`, `src/stock/presets/DocumentRegionDriftCheck/`, `src/stock/presets/BatchRelease/`, `src/stock/presets/FeedbackRefinement/`, `src/stock/presets/WorkspaceCapacityExtension/`, `src/stock/presets/DuplicateReviewStack/`, `src/stock/presets/EntitySpineAssembly/`, `src/stock/presets/FilterSubscriptionScope/`
- Modify: `src/stock/textFit/__tests__/ownBoxStockTextFit.integration.test.tsx`, `src/videoTheme/builtInVideoThemes/__tests__/studioFontAdmission.integration.test.ts`
- Delete: slot tests and harness entries for these presets under `src/stock/__tests__/`

- [ ] **Step 1: Record the baseline on the untouched tree**

Run from `apps/ava-video-producer`:

```bash
PRESETS=surveillance-reporting-backfill,travel-time-network-frontier,vaccination-session-balance,voluntary-family-reunion,atomic-outbox-commit,cache-reuse,document-region-drift-check,batch-release,feedback-refinement,workspace-capacity-extension,duplicate-review-stack,entity-spine-assembly,filter-subscription-scope MODE=baseline node --import tsx --import ./scripts/yaml/registerYaml.ts scripts/textFit/comparePaintMeasured.mts
```

Expected: one summary line with `"recorded":true` for each of the 13.

- [ ] **Step 2: Write the failing table rows**

In `src/stock/textFit/__tests__/ownBoxStockTextFit.integration.test.tsx`, add the 13 presets to `REJECTED_FIXTURES`, each with an empty list, as `"surveillance-reporting-backfill": [],`.

Run: `node --import tsx --import ./scripts/yaml/registerYaml.ts --test --test-timeout=600000 src/stock/textFit/__tests__/ownBoxStockTextFit.integration.test.tsx`
Expected: FAIL for the new presets on `assert.equal(contract.textLayout, undefined)`.

- [ ] **Step 3: Convert each preset, simplest first**

For each preset follow the Procedure in `docs/font-system/paint-measured-conversion.md`, and check the result against "Seven mistakes the earlier conversions made" in this plan:

1. List the width gates in its `develop` schema with `git show 61095ec72:apps/ava-video-producer/src/stock/presets/<Name>/<Name>.schema.ts`.
2. Restore its drawing files with `git checkout 61095ec72 -- <paths>`, keeping the branch's contract, schema, fixtures, metadata and controls files.
3. Delete the slot producer, everything only it imports, and any `*CheckedLabel.tsx`, slot context, text-geometry, obstacle, clearance or pose file in the preset.
4. In the contract, remove `textLayout` and add `renderTextFit: true`, with the structural schema as `inputSchema`.
5. Make it compile and draw. Give every run a `fit` hint with `slotId`, `fieldPath` and bounds, and restate every `develop` width gate as `classicReference` at the drawing site.
6. List every state animated text can take in `envelopeTexts`.
7. Delete the preset's slot tests under `src/stock/__tests__/`, and remove only this preset from any harness or fixture file there that serves other presets too.

If a preset cannot pass the gate without a change to shared code, or without rebuilding a model of its own drawing, restore it to its state at the start of this task, leave it on declared slots, report exactly what it needs, and go on with the rest.

- [ ] **Step 4: Run the gate**

Run from `apps/ava-video-producer`:

```bash
PRESETS=surveillance-reporting-backfill,travel-time-network-frontier,vaccination-session-balance,voluntary-family-reunion,atomic-outbox-commit,cache-reuse,document-region-drift-check,batch-release,feedback-refinement,workspace-capacity-extension,duplicate-review-stack,entity-spine-assembly,filter-subscription-scope node --import tsx --import ./scripts/yaml/registerYaml.ts scripts/textFit/comparePaintMeasured.mts; echo "exit $?"
```

Expected: `"failures":0` for every converted preset and `exit 0`. Fix the preset until it does. Do not edit the gate or a baseline.

- [ ] **Step 5: Classify what changed under the curated themes**

```bash
node -e 'const fs=require("fs");for(const p of ["surveillance-reporting-backfill","travel-time-network-frontier","vaccination-session-balance","voluntary-family-reunion","atomic-outbox-commit","cache-reuse","document-region-drift-check","batch-release","feedback-refinement","workspace-capacity-extension","duplicate-review-stack","entity-spine-assembly","filter-subscription-scope"]){const r=JSON.parse(fs.readFileSync("../../.temp/paint-measured/"+p+".compare.json"));console.log(p,JSON.stringify({loosened:r.curatedLoosened,stress:r.stressChanged}));}'
```

For every entry decide: a neighbour-clearance rule (dropped on purpose), or an own-box difference. An own-box overflow that is now accepted is a defect: fix the hint and return to Step 4. Then set each preset's list in `REJECTED_FIXTURES` to the fixtures the curated themes still reject.

- [ ] **Step 6: Run the tests, one command at a time**

```bash
node --import tsx --import ./scripts/yaml/registerYaml.ts --test --test-timeout=600000 src/stock/textFit/__tests__/ownBoxStockTextFit.integration.test.tsx
node --import tsx --import ./scripts/yaml/registerYaml.ts --test --test-timeout=600000 src/videoTheme/builtInVideoThemes/__tests__/studioFontAdmission.integration.test.ts
node --import tsx --import ./scripts/yaml/registerYaml.ts --test --test-timeout=600000 src/__tests__/scene-films-follow-a-sentinel-theme.integration.test.tsx
node --import tsx --import ./scripts/yaml/registerYaml.ts --test --test-timeout=600000 scripts/videoTheme/__tests__/renderers-draw-no-literals.integration.test.ts
grep -rlE "surveillance-reporting-backfill|travel-time-network-frontier|vaccination-session-balance|voluntary-family-reunion|atomic-outbox-commit|cache-reuse|document-region-drift-check|batch-release|feedback-refinement|workspace-capacity-extension|duplicate-review-stack|entity-spine-assembly|filter-subscription-scope|SurveillanceReportingBackfill|TravelTimeNetworkFrontier|VaccinationSessionBalance|VoluntaryFamilyReunion|AtomicOutboxCommit|CacheReuse|DocumentRegionDriftCheck|BatchRelease|FeedbackRefinement|WorkspaceCapacityExtension|DuplicateReviewStack|EntitySpineAssembly|FilterSubscriptionScope" src scripts --include='*.test.ts' --include='*.test.tsx'
```

Run each file the grep lists the same way. Expected: every file reports `fail 0`. When the admission test fails with "resolved known overlaps", remove the named preset from `KNOWN_SVG_OVERLAP_PRESETS` in that test and run it again.

- [ ] **Step 7: Type check and lint**

From the repo root:

```bash
pnpm type-check:video-producer
pnpm exec oxlint apps/ava-video-producer/src/stock/presets/SurveillanceReportingBackfill apps/ava-video-producer/src/stock/presets/TravelTimeNetworkFrontier apps/ava-video-producer/src/stock/presets/VaccinationSessionBalance apps/ava-video-producer/src/stock/presets/VoluntaryFamilyReunion apps/ava-video-producer/src/stock/presets/AtomicOutboxCommit apps/ava-video-producer/src/stock/presets/CacheReuse apps/ava-video-producer/src/stock/presets/DocumentRegionDriftCheck apps/ava-video-producer/src/stock/presets/BatchRelease apps/ava-video-producer/src/stock/presets/FeedbackRefinement apps/ava-video-producer/src/stock/presets/WorkspaceCapacityExtension apps/ava-video-producer/src/stock/presets/DuplicateReviewStack apps/ava-video-producer/src/stock/presets/EntitySpineAssembly apps/ava-video-producer/src/stock/presets/FilterSubscriptionScope
```

Expected: exit 0 and no lint errors. After a lint fix in a drawing file, run Step 4 again.

- [ ] **Step 8: Commit, one commit per preset**

```bash
git add -A apps/ava-video-producer
git commit -m "refactor(ava-video-producer): measure surveillance reporting backfill text where it draws"
```

Use the matching title for each preset. Commit shared test changes with the last preset of the batch.

- [ ] **Step 9: Report for review**

Per preset: converted or left on declared slots with what it needs, files and lines against `develop` from `git diff --shortstat 61095ec72 HEAD -- <paths>`, the `develop` width gates and where each was restated, the gate line, every `curatedLoosened` and `stressChanged` entry with its class, and the last lines of each test and type-check command.

- [ ] **Step 10: After the reviews and the fix round, take in the integration branch**

When the controller says the reviews are settled, run from the worktree root:

```bash
git merge feat/font-paint-measured-bulk
```

Resolve conflicts in the shared test files by keeping both sides' lines. Then repeat Steps 4, 6 and 7 and report their final lines. Do not merge into `feat/font-paint-measured-bulk` yourself.

---

### Task 14: Batch 10 (13 presets)

help-me-pick: implement L3 (hours=12 cause=unknown material=unfamiliar stakes=none verified=yes)

High-risk: no

Branch: `feat/font-bulk-b10`, in its own worktree, cut from the tip of `feat/font-paint-measured-bulk`.

Presets: `field-conflict-choice`, `ordered-lock-acquisition`, `state-preserving-source-refresh`, `grouped-value-picker`, `keyed-row-zipper`, `nested-drilldown-window`, `practice-to-work-sample`, `recipient-confirmed-handover`, `school-cost-satchel`, `queue-relief`, `retry-backoff`, `tradeoff-pivot`, `pdf-grid-reconstruction`.

Presets that share a slot-test harness file, and so must be converted together: field-conflict-choice, ordered-lock-acquisition, state-preserving-source-refresh | grouped-value-picker, keyed-row-zipper, nested-drilldown-window | practice-to-work-sample, recipient-confirmed-handover, school-cost-satchel | queue-relief, retry-backoff, tradeoff-pivot | pdf-grid-reconstruction.

- On the known-overlap list today: `practice-to-work-sample`, `school-cost-satchel`. Expect the admission test to ask for some of them to be removed.
- Lay text out from measured lines: `practice-to-work-sample`, `recipient-confirmed-handover`, `school-cost-satchel`, `pdf-grid-reconstruction`. Their drawing needs the measured run, from `measureSlotForPaint` or `MeasuredSvgText`.

**Files:**
- Modify or delete: `src/stock/presets/FieldConflictChoice/`, `src/stock/presets/OrderedLockAcquisition/`, `src/stock/presets/StatePreservingSourceRefresh/`, `src/stock/presets/GroupedValuePicker/`, `src/stock/presets/KeyedRowZipper/`, `src/stock/presets/NestedDrilldownWindow/`, `src/stock/presets/PracticeToWorkSample/`, `src/stock/presets/RecipientConfirmedHandover/`, `src/stock/presets/SchoolCostSatchel/`, `src/stock/presets/QueueRelief/`, `src/stock/presets/RetryBackoff/`, `src/stock/presets/TradeoffPivot/`, `src/stock/presets/PdfGridReconstruction/`
- Modify: `src/stock/textFit/__tests__/ownBoxStockTextFit.integration.test.tsx`, `src/videoTheme/builtInVideoThemes/__tests__/studioFontAdmission.integration.test.ts`
- Delete: slot tests and harness entries for these presets under `src/stock/__tests__/`

- [ ] **Step 1: Record the baseline on the untouched tree**

Run from `apps/ava-video-producer`:

```bash
PRESETS=field-conflict-choice,ordered-lock-acquisition,state-preserving-source-refresh,grouped-value-picker,keyed-row-zipper,nested-drilldown-window,practice-to-work-sample,recipient-confirmed-handover,school-cost-satchel,queue-relief,retry-backoff,tradeoff-pivot,pdf-grid-reconstruction MODE=baseline node --import tsx --import ./scripts/yaml/registerYaml.ts scripts/textFit/comparePaintMeasured.mts
```

Expected: one summary line with `"recorded":true` for each of the 13.

- [ ] **Step 2: Write the failing table rows**

In `src/stock/textFit/__tests__/ownBoxStockTextFit.integration.test.tsx`, add the 13 presets to `REJECTED_FIXTURES`, each with an empty list, as `"field-conflict-choice": [],`.

Run: `node --import tsx --import ./scripts/yaml/registerYaml.ts --test --test-timeout=600000 src/stock/textFit/__tests__/ownBoxStockTextFit.integration.test.tsx`
Expected: FAIL for the new presets on `assert.equal(contract.textLayout, undefined)`.

- [ ] **Step 3: Convert each preset, simplest first**

For each preset follow the Procedure in `docs/font-system/paint-measured-conversion.md`, and check the result against "Seven mistakes the earlier conversions made" in this plan:

1. List the width gates in its `develop` schema with `git show 61095ec72:apps/ava-video-producer/src/stock/presets/<Name>/<Name>.schema.ts`.
2. Restore its drawing files with `git checkout 61095ec72 -- <paths>`, keeping the branch's contract, schema, fixtures, metadata and controls files.
3. Delete the slot producer, everything only it imports, and any `*CheckedLabel.tsx`, slot context, text-geometry, obstacle, clearance or pose file in the preset.
4. In the contract, remove `textLayout` and add `renderTextFit: true`, with the structural schema as `inputSchema`.
5. Make it compile and draw. Give every run a `fit` hint with `slotId`, `fieldPath` and bounds, and restate every `develop` width gate as `classicReference` at the drawing site.
6. List every state animated text can take in `envelopeTexts`.
7. Delete the preset's slot tests under `src/stock/__tests__/`, and remove only this preset from any harness or fixture file there that serves other presets too.

If a preset cannot pass the gate without a change to shared code, or without rebuilding a model of its own drawing, restore it to its state at the start of this task, leave it on declared slots, report exactly what it needs, and go on with the rest.

- [ ] **Step 4: Run the gate**

Run from `apps/ava-video-producer`:

```bash
PRESETS=field-conflict-choice,ordered-lock-acquisition,state-preserving-source-refresh,grouped-value-picker,keyed-row-zipper,nested-drilldown-window,practice-to-work-sample,recipient-confirmed-handover,school-cost-satchel,queue-relief,retry-backoff,tradeoff-pivot,pdf-grid-reconstruction node --import tsx --import ./scripts/yaml/registerYaml.ts scripts/textFit/comparePaintMeasured.mts; echo "exit $?"
```

Expected: `"failures":0` for every converted preset and `exit 0`. Fix the preset until it does. Do not edit the gate or a baseline.

- [ ] **Step 5: Classify what changed under the curated themes**

```bash
node -e 'const fs=require("fs");for(const p of ["field-conflict-choice","ordered-lock-acquisition","state-preserving-source-refresh","grouped-value-picker","keyed-row-zipper","nested-drilldown-window","practice-to-work-sample","recipient-confirmed-handover","school-cost-satchel","queue-relief","retry-backoff","tradeoff-pivot","pdf-grid-reconstruction"]){const r=JSON.parse(fs.readFileSync("../../.temp/paint-measured/"+p+".compare.json"));console.log(p,JSON.stringify({loosened:r.curatedLoosened,stress:r.stressChanged}));}'
```

For every entry decide: a neighbour-clearance rule (dropped on purpose), or an own-box difference. An own-box overflow that is now accepted is a defect: fix the hint and return to Step 4. Then set each preset's list in `REJECTED_FIXTURES` to the fixtures the curated themes still reject.

- [ ] **Step 6: Run the tests, one command at a time**

```bash
node --import tsx --import ./scripts/yaml/registerYaml.ts --test --test-timeout=600000 src/stock/textFit/__tests__/ownBoxStockTextFit.integration.test.tsx
node --import tsx --import ./scripts/yaml/registerYaml.ts --test --test-timeout=600000 src/videoTheme/builtInVideoThemes/__tests__/studioFontAdmission.integration.test.ts
node --import tsx --import ./scripts/yaml/registerYaml.ts --test --test-timeout=600000 src/__tests__/scene-films-follow-a-sentinel-theme.integration.test.tsx
node --import tsx --import ./scripts/yaml/registerYaml.ts --test --test-timeout=600000 scripts/videoTheme/__tests__/renderers-draw-no-literals.integration.test.ts
grep -rlE "field-conflict-choice|ordered-lock-acquisition|state-preserving-source-refresh|grouped-value-picker|keyed-row-zipper|nested-drilldown-window|practice-to-work-sample|recipient-confirmed-handover|school-cost-satchel|queue-relief|retry-backoff|tradeoff-pivot|pdf-grid-reconstruction|FieldConflictChoice|OrderedLockAcquisition|StatePreservingSourceRefresh|GroupedValuePicker|KeyedRowZipper|NestedDrilldownWindow|PracticeToWorkSample|RecipientConfirmedHandover|SchoolCostSatchel|QueueRelief|RetryBackoff|TradeoffPivot|PdfGridReconstruction" src scripts --include='*.test.ts' --include='*.test.tsx'
```

Run each file the grep lists the same way. Expected: every file reports `fail 0`. When the admission test fails with "resolved known overlaps", remove the named preset from `KNOWN_SVG_OVERLAP_PRESETS` in that test and run it again.

- [ ] **Step 7: Type check and lint**

From the repo root:

```bash
pnpm type-check:video-producer
pnpm exec oxlint apps/ava-video-producer/src/stock/presets/FieldConflictChoice apps/ava-video-producer/src/stock/presets/OrderedLockAcquisition apps/ava-video-producer/src/stock/presets/StatePreservingSourceRefresh apps/ava-video-producer/src/stock/presets/GroupedValuePicker apps/ava-video-producer/src/stock/presets/KeyedRowZipper apps/ava-video-producer/src/stock/presets/NestedDrilldownWindow apps/ava-video-producer/src/stock/presets/PracticeToWorkSample apps/ava-video-producer/src/stock/presets/RecipientConfirmedHandover apps/ava-video-producer/src/stock/presets/SchoolCostSatchel apps/ava-video-producer/src/stock/presets/QueueRelief apps/ava-video-producer/src/stock/presets/RetryBackoff apps/ava-video-producer/src/stock/presets/TradeoffPivot apps/ava-video-producer/src/stock/presets/PdfGridReconstruction
```

Expected: exit 0 and no lint errors. After a lint fix in a drawing file, run Step 4 again.

- [ ] **Step 8: Commit, one commit per preset**

```bash
git add -A apps/ava-video-producer
git commit -m "refactor(ava-video-producer): measure field conflict choice text where it draws"
```

Use the matching title for each preset. Commit shared test changes with the last preset of the batch.

- [ ] **Step 9: Report for review**

Per preset: converted or left on declared slots with what it needs, files and lines against `develop` from `git diff --shortstat 61095ec72 HEAD -- <paths>`, the `develop` width gates and where each was restated, the gate line, every `curatedLoosened` and `stressChanged` entry with its class, and the last lines of each test and type-check command.

- [ ] **Step 10: After the reviews and the fix round, take in the integration branch**

When the controller says the reviews are settled, run from the worktree root:

```bash
git merge feat/font-paint-measured-bulk
```

Resolve conflicts in the shared test files by keeping both sides' lines. Then repeat Steps 4, 6 and 7 and report their final lines. Do not merge into `feat/font-paint-measured-bulk` yourself.

---

### Task 15: Batch 11 (13 presets)

help-me-pick: implement L3 (hours=12 cause=unknown material=unfamiliar stakes=none verified=yes)

High-risk: no

Branch: `feat/font-bulk-b11`, in its own worktree, cut from the tip of `feat/font-paint-measured-bulk`.

Presets: `readiness-latch`, `repeating-blocks-to-table`, `report-page-bind`, `referral-consent-withdrawal`, `referral-return-acknowledgement`, `resident-budget-ballots`, `serviceable-panel-swap`, `shared-jig-preparation`, `wide-table-to-observations`, `component-material-return`, `compute-capacity-consolidation`, `distance-buffer-envelope`, `spatial-grid-binning`.

Presets that share a slot-test harness file, and so must be converted together: readiness-latch, repeating-blocks-to-table, report-page-bind | referral-consent-withdrawal, referral-return-acknowledgement, resident-budget-ballots | serviceable-panel-swap, shared-jig-preparation, wide-table-to-observations | component-material-return, compute-capacity-consolidation | distance-buffer-envelope, spatial-grid-binning.

- On the known-overlap list today: `report-page-bind`, `referral-return-acknowledgement`, `resident-budget-ballots`, `wide-table-to-observations`, `component-material-return`, `compute-capacity-consolidation`. Expect the admission test to ask for some of them to be removed.

**Files:**
- Modify or delete: `src/stock/presets/ReadinessLatch/`, `src/stock/presets/RepeatingBlocksToTable/`, `src/stock/presets/ReportPageBind/`, `src/stock/presets/ReferralConsentWithdrawal/`, `src/stock/presets/ReferralReturnAcknowledgement/`, `src/stock/presets/ResidentBudgetBallots/`, `src/stock/presets/ServiceablePanelSwap/`, `src/stock/presets/SharedJigPreparation/`, `src/stock/presets/WideTableToObservations/`, `src/stock/presets/ComponentMaterialReturn/`, `src/stock/presets/ComputeCapacityConsolidation/`, `src/stock/presets/DistanceBufferEnvelope/`, `src/stock/presets/SpatialGridBinning/`
- Modify: `src/stock/textFit/__tests__/ownBoxStockTextFit.integration.test.tsx`, `src/videoTheme/builtInVideoThemes/__tests__/studioFontAdmission.integration.test.ts`
- Delete: slot tests and harness entries for these presets under `src/stock/__tests__/`

- [ ] **Step 1: Record the baseline on the untouched tree**

Run from `apps/ava-video-producer`:

```bash
PRESETS=readiness-latch,repeating-blocks-to-table,report-page-bind,referral-consent-withdrawal,referral-return-acknowledgement,resident-budget-ballots,serviceable-panel-swap,shared-jig-preparation,wide-table-to-observations,component-material-return,compute-capacity-consolidation,distance-buffer-envelope,spatial-grid-binning MODE=baseline node --import tsx --import ./scripts/yaml/registerYaml.ts scripts/textFit/comparePaintMeasured.mts
```

Expected: one summary line with `"recorded":true` for each of the 13.

- [ ] **Step 2: Write the failing table rows**

In `src/stock/textFit/__tests__/ownBoxStockTextFit.integration.test.tsx`, add the 13 presets to `REJECTED_FIXTURES`, each with an empty list, as `"readiness-latch": [],`.

Run: `node --import tsx --import ./scripts/yaml/registerYaml.ts --test --test-timeout=600000 src/stock/textFit/__tests__/ownBoxStockTextFit.integration.test.tsx`
Expected: FAIL for the new presets on `assert.equal(contract.textLayout, undefined)`.

- [ ] **Step 3: Convert each preset, simplest first**

For each preset follow the Procedure in `docs/font-system/paint-measured-conversion.md`, and check the result against "Seven mistakes the earlier conversions made" in this plan:

1. List the width gates in its `develop` schema with `git show 61095ec72:apps/ava-video-producer/src/stock/presets/<Name>/<Name>.schema.ts`.
2. Restore its drawing files with `git checkout 61095ec72 -- <paths>`, keeping the branch's contract, schema, fixtures, metadata and controls files.
3. Delete the slot producer, everything only it imports, and any `*CheckedLabel.tsx`, slot context, text-geometry, obstacle, clearance or pose file in the preset.
4. In the contract, remove `textLayout` and add `renderTextFit: true`, with the structural schema as `inputSchema`.
5. Make it compile and draw. Give every run a `fit` hint with `slotId`, `fieldPath` and bounds, and restate every `develop` width gate as `classicReference` at the drawing site.
6. List every state animated text can take in `envelopeTexts`.
7. Delete the preset's slot tests under `src/stock/__tests__/`, and remove only this preset from any harness or fixture file there that serves other presets too.

If a preset cannot pass the gate without a change to shared code, or without rebuilding a model of its own drawing, restore it to its state at the start of this task, leave it on declared slots, report exactly what it needs, and go on with the rest.

- [ ] **Step 4: Run the gate**

Run from `apps/ava-video-producer`:

```bash
PRESETS=readiness-latch,repeating-blocks-to-table,report-page-bind,referral-consent-withdrawal,referral-return-acknowledgement,resident-budget-ballots,serviceable-panel-swap,shared-jig-preparation,wide-table-to-observations,component-material-return,compute-capacity-consolidation,distance-buffer-envelope,spatial-grid-binning node --import tsx --import ./scripts/yaml/registerYaml.ts scripts/textFit/comparePaintMeasured.mts; echo "exit $?"
```

Expected: `"failures":0` for every converted preset and `exit 0`. Fix the preset until it does. Do not edit the gate or a baseline.

- [ ] **Step 5: Classify what changed under the curated themes**

```bash
node -e 'const fs=require("fs");for(const p of ["readiness-latch","repeating-blocks-to-table","report-page-bind","referral-consent-withdrawal","referral-return-acknowledgement","resident-budget-ballots","serviceable-panel-swap","shared-jig-preparation","wide-table-to-observations","component-material-return","compute-capacity-consolidation","distance-buffer-envelope","spatial-grid-binning"]){const r=JSON.parse(fs.readFileSync("../../.temp/paint-measured/"+p+".compare.json"));console.log(p,JSON.stringify({loosened:r.curatedLoosened,stress:r.stressChanged}));}'
```

For every entry decide: a neighbour-clearance rule (dropped on purpose), or an own-box difference. An own-box overflow that is now accepted is a defect: fix the hint and return to Step 4. Then set each preset's list in `REJECTED_FIXTURES` to the fixtures the curated themes still reject.

- [ ] **Step 6: Run the tests, one command at a time**

```bash
node --import tsx --import ./scripts/yaml/registerYaml.ts --test --test-timeout=600000 src/stock/textFit/__tests__/ownBoxStockTextFit.integration.test.tsx
node --import tsx --import ./scripts/yaml/registerYaml.ts --test --test-timeout=600000 src/videoTheme/builtInVideoThemes/__tests__/studioFontAdmission.integration.test.ts
node --import tsx --import ./scripts/yaml/registerYaml.ts --test --test-timeout=600000 src/__tests__/scene-films-follow-a-sentinel-theme.integration.test.tsx
node --import tsx --import ./scripts/yaml/registerYaml.ts --test --test-timeout=600000 scripts/videoTheme/__tests__/renderers-draw-no-literals.integration.test.ts
grep -rlE "readiness-latch|repeating-blocks-to-table|report-page-bind|referral-consent-withdrawal|referral-return-acknowledgement|resident-budget-ballots|serviceable-panel-swap|shared-jig-preparation|wide-table-to-observations|component-material-return|compute-capacity-consolidation|distance-buffer-envelope|spatial-grid-binning|ReadinessLatch|RepeatingBlocksToTable|ReportPageBind|ReferralConsentWithdrawal|ReferralReturnAcknowledgement|ResidentBudgetBallots|ServiceablePanelSwap|SharedJigPreparation|WideTableToObservations|ComponentMaterialReturn|ComputeCapacityConsolidation|DistanceBufferEnvelope|SpatialGridBinning" src scripts --include='*.test.ts' --include='*.test.tsx'
```

Run each file the grep lists the same way. Expected: every file reports `fail 0`. When the admission test fails with "resolved known overlaps", remove the named preset from `KNOWN_SVG_OVERLAP_PRESETS` in that test and run it again.

- [ ] **Step 7: Type check and lint**

From the repo root:

```bash
pnpm type-check:video-producer
pnpm exec oxlint apps/ava-video-producer/src/stock/presets/ReadinessLatch apps/ava-video-producer/src/stock/presets/RepeatingBlocksToTable apps/ava-video-producer/src/stock/presets/ReportPageBind apps/ava-video-producer/src/stock/presets/ReferralConsentWithdrawal apps/ava-video-producer/src/stock/presets/ReferralReturnAcknowledgement apps/ava-video-producer/src/stock/presets/ResidentBudgetBallots apps/ava-video-producer/src/stock/presets/ServiceablePanelSwap apps/ava-video-producer/src/stock/presets/SharedJigPreparation apps/ava-video-producer/src/stock/presets/WideTableToObservations apps/ava-video-producer/src/stock/presets/ComponentMaterialReturn apps/ava-video-producer/src/stock/presets/ComputeCapacityConsolidation apps/ava-video-producer/src/stock/presets/DistanceBufferEnvelope apps/ava-video-producer/src/stock/presets/SpatialGridBinning
```

Expected: exit 0 and no lint errors. After a lint fix in a drawing file, run Step 4 again.

- [ ] **Step 8: Commit, one commit per preset**

```bash
git add -A apps/ava-video-producer
git commit -m "refactor(ava-video-producer): measure readiness latch text where it draws"
```

Use the matching title for each preset. Commit shared test changes with the last preset of the batch.

- [ ] **Step 9: Report for review**

Per preset: converted or left on declared slots with what it needs, files and lines against `develop` from `git diff --shortstat 61095ec72 HEAD -- <paths>`, the `develop` width gates and where each was restated, the gate line, every `curatedLoosened` and `stressChanged` entry with its class, and the last lines of each test and type-check command.

- [ ] **Step 10: After the reviews and the fix round, take in the integration branch**

When the controller says the reviews are settled, run from the worktree root:

```bash
git merge feat/font-paint-measured-bulk
```

Resolve conflicts in the shared test files by keeping both sides' lines. Then repeat Steps 4, 6 and 7 and report their final lines. Do not merge into `feat/font-paint-measured-bulk` yourself.

---

### Task 16: Batch 12 (3 presets)

help-me-pick: implement L3 (hours=12 cause=unknown material=unfamiliar stakes=none verified=yes)

High-risk: no

Branch: `feat/font-bulk-b12`, in its own worktree, cut from the tip of `feat/font-paint-measured-bulk`.

Presets: `prose-measurement-ledger`, `utterance-to-model-draft`, `proportional-symbol-area`.

Presets that share a slot-test harness file, and so must be converted together: prose-measurement-ledger, utterance-to-model-draft | proportional-symbol-area.

- Lay text out from measured lines: `prose-measurement-ledger`, `utterance-to-model-draft`. Their drawing needs the measured run, from `measureSlotForPaint` or `MeasuredSvgText`.

**Files:**
- Modify or delete: `src/stock/presets/ProseMeasurementLedger/`, `src/stock/presets/UtteranceToModelDraft/`, `src/stock/presets/ProportionalSymbolArea/`
- Modify: `src/stock/textFit/__tests__/ownBoxStockTextFit.integration.test.tsx`, `src/videoTheme/builtInVideoThemes/__tests__/studioFontAdmission.integration.test.ts`
- Delete: slot tests and harness entries for these presets under `src/stock/__tests__/`

- [ ] **Step 1: Record the baseline on the untouched tree**

Run from `apps/ava-video-producer`:

```bash
PRESETS=prose-measurement-ledger,utterance-to-model-draft,proportional-symbol-area MODE=baseline node --import tsx --import ./scripts/yaml/registerYaml.ts scripts/textFit/comparePaintMeasured.mts
```

Expected: one summary line with `"recorded":true` for each of the 3.

- [ ] **Step 2: Write the failing table rows**

In `src/stock/textFit/__tests__/ownBoxStockTextFit.integration.test.tsx`, add the 3 presets to `REJECTED_FIXTURES`, each with an empty list, as `"prose-measurement-ledger": [],`.

Run: `node --import tsx --import ./scripts/yaml/registerYaml.ts --test --test-timeout=600000 src/stock/textFit/__tests__/ownBoxStockTextFit.integration.test.tsx`
Expected: FAIL for the new presets on `assert.equal(contract.textLayout, undefined)`.

- [ ] **Step 3: Convert each preset, simplest first**

For each preset follow the Procedure in `docs/font-system/paint-measured-conversion.md`, and check the result against "Seven mistakes the earlier conversions made" in this plan:

1. List the width gates in its `develop` schema with `git show 61095ec72:apps/ava-video-producer/src/stock/presets/<Name>/<Name>.schema.ts`.
2. Restore its drawing files with `git checkout 61095ec72 -- <paths>`, keeping the branch's contract, schema, fixtures, metadata and controls files.
3. Delete the slot producer, everything only it imports, and any `*CheckedLabel.tsx`, slot context, text-geometry, obstacle, clearance or pose file in the preset.
4. In the contract, remove `textLayout` and add `renderTextFit: true`, with the structural schema as `inputSchema`.
5. Make it compile and draw. Give every run a `fit` hint with `slotId`, `fieldPath` and bounds, and restate every `develop` width gate as `classicReference` at the drawing site.
6. List every state animated text can take in `envelopeTexts`.
7. Delete the preset's slot tests under `src/stock/__tests__/`, and remove only this preset from any harness or fixture file there that serves other presets too.

If a preset cannot pass the gate without a change to shared code, or without rebuilding a model of its own drawing, restore it to its state at the start of this task, leave it on declared slots, report exactly what it needs, and go on with the rest.

- [ ] **Step 4: Run the gate**

Run from `apps/ava-video-producer`:

```bash
PRESETS=prose-measurement-ledger,utterance-to-model-draft,proportional-symbol-area node --import tsx --import ./scripts/yaml/registerYaml.ts scripts/textFit/comparePaintMeasured.mts; echo "exit $?"
```

Expected: `"failures":0` for every converted preset and `exit 0`. Fix the preset until it does. Do not edit the gate or a baseline.

- [ ] **Step 5: Classify what changed under the curated themes**

```bash
node -e 'const fs=require("fs");for(const p of ["prose-measurement-ledger","utterance-to-model-draft","proportional-symbol-area"]){const r=JSON.parse(fs.readFileSync("../../.temp/paint-measured/"+p+".compare.json"));console.log(p,JSON.stringify({loosened:r.curatedLoosened,stress:r.stressChanged}));}'
```

For every entry decide: a neighbour-clearance rule (dropped on purpose), or an own-box difference. An own-box overflow that is now accepted is a defect: fix the hint and return to Step 4. Then set each preset's list in `REJECTED_FIXTURES` to the fixtures the curated themes still reject.

- [ ] **Step 6: Run the tests, one command at a time**

```bash
node --import tsx --import ./scripts/yaml/registerYaml.ts --test --test-timeout=600000 src/stock/textFit/__tests__/ownBoxStockTextFit.integration.test.tsx
node --import tsx --import ./scripts/yaml/registerYaml.ts --test --test-timeout=600000 src/videoTheme/builtInVideoThemes/__tests__/studioFontAdmission.integration.test.ts
node --import tsx --import ./scripts/yaml/registerYaml.ts --test --test-timeout=600000 src/__tests__/scene-films-follow-a-sentinel-theme.integration.test.tsx
node --import tsx --import ./scripts/yaml/registerYaml.ts --test --test-timeout=600000 scripts/videoTheme/__tests__/renderers-draw-no-literals.integration.test.ts
grep -rlE "prose-measurement-ledger|utterance-to-model-draft|proportional-symbol-area|ProseMeasurementLedger|UtteranceToModelDraft|ProportionalSymbolArea" src scripts --include='*.test.ts' --include='*.test.tsx'
```

Run each file the grep lists the same way. Expected: every file reports `fail 0`. When the admission test fails with "resolved known overlaps", remove the named preset from `KNOWN_SVG_OVERLAP_PRESETS` in that test and run it again.

- [ ] **Step 7: Type check and lint**

From the repo root:

```bash
pnpm type-check:video-producer
pnpm exec oxlint apps/ava-video-producer/src/stock/presets/ProseMeasurementLedger apps/ava-video-producer/src/stock/presets/UtteranceToModelDraft apps/ava-video-producer/src/stock/presets/ProportionalSymbolArea
```

Expected: exit 0 and no lint errors. After a lint fix in a drawing file, run Step 4 again.

- [ ] **Step 8: Commit, one commit per preset**

```bash
git add -A apps/ava-video-producer
git commit -m "refactor(ava-video-producer): measure prose measurement ledger text where it draws"
```

Use the matching title for each preset. Commit shared test changes with the last preset of the batch.

- [ ] **Step 9: Report for review**

Per preset: converted or left on declared slots with what it needs, files and lines against `develop` from `git diff --shortstat 61095ec72 HEAD -- <paths>`, the `develop` width gates and where each was restated, the gate line, every `curatedLoosened` and `stressChanged` entry with its class, and the last lines of each test and type-check command.

- [ ] **Step 10: After the reviews and the fix round, take in the integration branch**

When the controller says the reviews are settled, run from the worktree root:

```bash
git merge feat/font-paint-measured-bulk
```

Resolve conflicts in the shared test files by keeping both sides' lines. Then repeat Steps 4, 6 and 7 and report their final lines. Do not merge into `feat/font-paint-measured-bulk` yourself.

---

### Task 17: Measure the result

help-me-pick: implement L2 (hours=0.75 cause=known material=familiar stakes=none verified=no)

High-risk: no

Branch: `feat/font-paint-measured-bulk`, after every batch has been merged into it.

**Files:**
- Create under `.temp/paint-measured/` only. Nothing is committed in this task.

- [ ] **Step 1: Count what converted**

From the repo root:

```bash
echo "paint-measured: $(grep -rl 'renderTextFit: true' apps/ava-video-producer/src/stock/presets | wc -l)"
echo "declared: $(grep -rl 'createStockTextLayoutContract' apps/ava-video-producer/src/stock/presets | wc -l)"
grep -rl 'createStockTextLayoutContract' apps/ava-video-producer/src/stock/presets
sed -n '/KNOWN_SVG_OVERLAP_PRESETS = new Set/,/]);/p' apps/ava-video-producer/src/videoTheme/builtInVideoThemes/__tests__/studioFontAdmission.integration.test.ts
```

Record the two counts, the contracts still declared, and the presets still on the known-overlap list.

- [ ] **Step 2: Size the branch**

```bash
git diff --shortstat 61095ec72 HEAD -- apps/ava-video-producer/src/stock/presets apps/ava-video-producer/src/stock/__tests__ apps/ava-video-producer/src/stock/graphics-data apps/ava-video-producer/src/stock/graphics-charts apps/ava-video-producer/src/stock/graphics-code apps/ava-video-producer/src/stock/graphics-networks apps/ava-video-producer/src/stock/graphics-interface
git diff --shortstat origin/develop HEAD
find apps/ava-video-producer/src/stock/__tests__ -type f | wc -l
pnpm exec oxlint apps/ava-video-producer > .temp/paint-measured/final-lint.log 2>&1; echo "lint exit $?"; tail -3 .temp/paint-measured/final-lint.log
```

Record the four results and the lint error count.

- [ ] **Step 3: Time one rendered fit report for every stock preset**

Run from `apps/ava-video-producer`:

```bash
node --import tsx --import ./scripts/yaml/registerYaml.ts --input-type=module -e 'const root=process.cwd();const [{stockContracts},{getRenderedTextFitReport},{BUILT_IN_VIDEO_THEMES},{VideoThemeSnapshots}]=await Promise.all([import(root+"/src/stock/registry/stockContracts"),import(root+"/src/stock/textFit/getRenderedTextFitReport/getRenderedTextFitReport"),import(root+"/src/videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments"),import(root+"/src/videoTheme/VideoThemeSnapshots/VideoThemeSnapshots")]);for(const themeId of ["classic","figtree-studio"]){const theme=VideoThemeSnapshots.fromLibrary({library:BUILT_IN_VIDEO_THEMES,themeId});const rows=[];for(const preset of Object.keys(stockContracts)){const request={preset,schemaVersion:1,input:stockContracts[preset].defaultInput};const times=[];for(let run=0;run<5;run+=1){const started=performance.now();getRenderedTextFitReport({request,theme});times.push(performance.now()-started);}times.sort((a,b)=>a-b);rows.push([preset,times[2]]);}rows.sort((a,b)=>b[1]-a[1]);const total=rows.reduce((sum,row)=>sum+row[1],0);console.log(themeId,"total ms",total.toFixed(0),"median ms",rows[Math.floor(rows.length/2)][1].toFixed(1),"slowest",rows.slice(0,8).map((row)=>row[0]+" "+row[1].toFixed(0)).join(", "));}'
```

Expected: two lines, one per theme, each with a total, a median and the eight slowest presets.

- [ ] **Step 4: Report**

One report with: the counts and lists from Step 1; the sizes and lint count from Step 2, against 3,661 files and +333,797 lines and 123 lint errors before this plan; the two timing lines from Step 3; every preset left on declared slots and what it needs; and what could not be verified.

---

## Final review

help-me-pick: bug-hunting-and-code-review L3 (hours=4 cause=unknown material=unfamiliar stakes=none verified=no)

After every batch is merged into `feat/font-paint-measured-bulk`, one reviewer reads the whole range. Beyond the diff, the reviewer probes converted presets the gate cannot judge: text that both models accept but that sits outside its own box, under theme overrides the gate does not use (a single role's size, a corner radius, a tempo or easing change). The original chat then reruns the gate on a sample from every batch, and the owner reviews the result in the showcase. Deleting the declared-slot machinery, the remaining slot tests and the old obstacle helpers is a separate plan after that review.

## Stop boundary

Stop after Task 17's report and the final review's fix round. Do not delete the declared-slot contracts, hooks or helpers. Do not merge into `feat/video-producer-font-system`, push or open a pull request.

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

/** The fit report for a row. An input whose report throws counts as invalid. */
function _getReport(options: Readonly<RowOptions>) {
  const { preset, snapshot, item } = options;
  const request = { preset, schemaVersion: 1, input: item.input };
  try {
    return getStockRequestTextFitReport({
      request: request as StockRequest,
      theme: snapshot,
      revision: "gate",
      item: preset,
      overrideIds: [preset],
    });
  } catch {
    return { ok: false, issues: [{ slotId: "input", reason: "invalid-input" }] };
  }
}

function _getRow(options: Readonly<RowOptions>): GateRow {
  const { preset, themeId, stressId, snapshot, source, item } = options;
  const isStressed = stressId !== NO_STRESS;
  const themeKey = isStressed ? `${themeId}+${stressId}` : themeId;
  const report = _getReport(options);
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
  result.curatedLoosened.push({
    key: after.key,
    baselineIssues: before.issues,
  });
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

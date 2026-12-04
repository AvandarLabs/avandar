// Compares the render-driven text-fit report with the declared-slot report for
// stock presets, and checks that their markup is unchanged.
//
// Run from apps/ava-video-producer, first on the base commit, then on the
// commit under test:
//   PRESETS=event-bus,bar-race MODE=golden node --import tsx \
//     --import ./scripts/yaml/registerYaml.ts \
//     scripts/textFit/compareRenderDriven.mts
//   PRESETS=event-bus,bar-race node --import tsx \
//     --import ./scripts/yaml/registerYaml.ts \
//     scripts/textFit/compareRenderDriven.mts
//
// MODE=golden records markup hashes and declared-slot verdicts. The default
// mode compares the render-driven verdicts and markup against that record,
// even when the declared-slot producer no longer exists.
// FRAMES=0,2,4,... overrides the sampled frames.
// Output ends with one JSON summary line.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import type {
  StockPresetId,
  StockRequest,
} from "../../src/stock/contracts/StockContract.types";

/** Per-preset counts printed in the final summary line. */
type RenderDrivenSummaryRow = {
  cases: number;
  verdictDiffs: number;
  slotSetDiffs: number;
  markupDiffs: number;
  threw: number;
};

/** What the golden run recorded for one theme and fixture. */
type GoldenEntry = {
  markup: Record<number, string>;
  threw: boolean;
  ok: boolean;
  issues: string;
};

/** Markup hashes for one fixture, and whether any frame threw. */
type MarkupResult = Pick<GoldenEntry, "markup" | "threw">;

type CaseOptions = {
  preset: StockPresetId;
  key: string;
  input: unknown;
  snapshot: unknown;
  source: unknown;
  golden: Record<string, GoldenEntry>;
  row: RenderDrivenSummaryRow;
};

type MarkupDiffOptions = {
  preset: string;
  key: string;
  row: RenderDrivenSummaryRow;
  before: GoldenEntry;
  after: MarkupResult;
};

const ROOT = process.cwd();
const require = createRequire(`${ROOT}/package.json`);
const { createElement } = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
const THEME_IDS = ["classic", "figtree-studio", "inter-studio"] as const;
const MARKUP_FRAMES = [
  0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100, 110, 120, 130, 140, 150, 160, 170,
  179,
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
  { getRenderedTextFitReport },
] = await Promise.all([
  _load("stock/registry/stockContracts"),
  _load("showcase/textFit/getStockRequestTextFitReport"),
  _load("stock/StockGraphic/StockGraphic"),
  _load("videoTheme/VideoThemeProvider/VideoThemeProvider"),
  _load(
    "videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments",
  ),
  _load("videoTheme/VideoThemeSnapshots/VideoThemeSnapshots"),
  _load("stock/textFit/getRenderedTextFitReport/getRenderedTextFitReport"),
]);

const presets = (process.env.PRESETS ?? "").split(",").filter(Boolean);
if (!presets.length) {
  throw new Error("Set PRESETS to a comma separated list of preset ids.");
}
const mode = process.env.MODE ?? "compare";
const frames = process.env.FRAMES
  ? process.env.FRAMES.split(",").map(Number)
  : undefined;
const goldenDir = resolve(
  process.env.GOLDEN_DIR ?? `${ROOT}/../../.temp/render-driven`,
);
mkdirSync(goldenDir, { recursive: true });

function _createEmptyRow(): RenderDrivenSummaryRow {
  return {
    cases: 0,
    verdictDiffs: 0,
    slotSetDiffs: 0,
    markupDiffs: 0,
    threw: 0,
  };
}

function _isStockPresetId(preset: string): preset is StockPresetId {
  return preset in stockContracts;
}

function _buildHash(text: string): string {
  return createHash("sha1").update(text).digest("hex").slice(0, 12);
}

function _buildIssueSet(
  issues: ReadonlyArray<{ slotId: string; reason: string }>,
): string {
  return [
    ...new Set(
      issues.map((issue) => {
        return `${issue.slotId}|${issue.reason}`;
      }),
    ),
  ]
    .sort()
    .join(",");
}

/** Hashes the markup of each sampled frame, stopping at the first throw. */
function _getMarkup({
  preset,
  input,
  source,
}: Readonly<Pick<CaseOptions, "preset" | "input" | "source">>): MarkupResult {
  const markup: Record<number, string> = {};
  const hasRenderedAll = MARKUP_FRAMES.every((frame) => {
    try {
      markup[frame] = _buildHash(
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
  return { markup, threw: !hasRenderedAll };
}

function _recordMarkupDiff({
  preset,
  key,
  row,
  before,
  after,
}: Readonly<MarkupDiffOptions>): void {
  if (before.threw) {
    return;
  }
  if (after.threw) {
    row.threw += 1;
    console.log(`THREW ${preset} ${key}: drawing now throws`);
    return;
  }
  const isUnchanged = MARKUP_FRAMES.every((frame) => {
    return before.markup[frame] === after.markup[frame];
  });
  if (!isUnchanged) {
    row.markupDiffs += 1;
    console.log(`MARKUP ${preset} ${key}`);
  }
}

/** Records the golden entry, or compares the case against it. */
function _runCase(options: Readonly<CaseOptions>): void {
  const { preset, key, input, snapshot, golden, row } = options;
  const request = { preset, schemaVersion: 1, input } as StockRequest;
  const after = _getMarkup(options);
  if (mode === "golden") {
    const declared = getStockRequestTextFitReport({
      request,
      theme: snapshot,
      revision: "x",
      item: preset,
      overrideIds: [preset],
    });
    golden[key] = {
      ...after,
      ok: declared.ok,
      issues: _buildIssueSet(declared.issues),
    };
    return;
  }
  const before = golden[key];
  if (!before) {
    console.log(
      `NO GOLDEN ${preset} ${key}: run MODE=golden on the base commit first`,
    );
    return;
  }
  row.cases += 1;
  const rendered = getRenderedTextFitReport({
    request,
    theme: snapshot,
    frames,
  });
  const renderedIssues = _buildIssueSet(rendered.issues);
  if (rendered.ok !== before.ok) {
    row.verdictDiffs += 1;
    console.log(
      `VERDICT ${preset} ${key}: declared ${before.ok ? "ok" : "fail"}, rendered ${rendered.ok ? "ok" : "fail"} :: ${renderedIssues.slice(0, 160)}`,
    );
  } else if (renderedIssues !== before.issues) {
    row.slotSetDiffs += 1;
  }
  _recordMarkupDiff({ preset, key, row, before, after });
}

function _runPreset(preset: StockPresetId): RenderDrivenSummaryRow {
  const contract = stockContracts[preset];
  const row = _createEmptyRow();
  const goldenFile = `${goldenDir}/${preset}.json`;
  const golden: Record<string, GoldenEntry> =
    mode === "golden" || !existsSync(goldenFile)
      ? {}
      : JSON.parse(readFileSync(goldenFile, "utf8"));
  const fixtures: ReadonlyArray<{ id: string; input: unknown }> = [
    { id: "__default", input: contract.defaultInput },
    ...(contract.fixtures ?? []),
  ];
  THEME_IDS.forEach((themeId) => {
    const snapshot = VideoThemeSnapshots.fromLibrary({
      library: BUILT_IN_VIDEO_THEMES,
      themeId,
    });
    const source = VideoThemeSnapshots.toSource({
      snapshot,
      overrideIds: [preset],
    });
    fixtures.forEach((fixture) => {
      _runCase({
        preset,
        key: `${themeId}/${fixture.id}`,
        input: fixture.input,
        snapshot,
        source,
        golden,
        row,
      });
    });
  });
  if (mode === "golden") {
    writeFileSync(goldenFile, JSON.stringify(golden));
  }
  return row;
}

const summary = Object.fromEntries(
  presets.flatMap((preset) => {
    if (!_isStockPresetId(preset)) {
      console.log(`NO PRESET ${preset}`);
      return [[preset, _createEmptyRow()]];
    }
    return [[preset, _runPreset(preset)]];
  }),
);
console.log(JSON.stringify({ mode, summary }));

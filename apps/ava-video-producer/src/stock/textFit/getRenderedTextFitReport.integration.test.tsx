import assert from "node:assert/strict";
import test from "node:test";
import { getStockRequestTextFitReport } from "../../showcase/textFit/getStockRequestTextFitReport";
import { BUILT_IN_VIDEO_THEMES } from "../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { VideoThemeSnapshots } from "../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import { stockContracts } from "../registry/stockContracts";
import {
  DEFAULT_TEXT_FIT_FRAMES,
  getRenderedTextFitReport,
} from "./getRenderedTextFitReport";
import type { StockPresetId } from "../contracts/StockContract.types";

const RENDER_DRIVEN_PRESETS = [
  "metric-counter",
  "network-graph",
  "decision-fork",
  "community-coordination-table",
  "aid-cargo-mode-handoff",
  "event-bus",
  "data-pipeline",
  "packet-stream",
  "schema-mapping",
  "source-merge",
  "node-traversal",
  "radial-network",
  "bar-race",
  "line-trace",
] as const satisfies readonly StockPresetId[];
const THEME_IDS = ["classic", "figtree-studio", "inter-studio"] as const;

function _getInputs(preset: StockPresetId) {
  const contract = stockContracts[preset];
  return [
    { id: "default", input: contract.defaultInput },
    ...(contract.fixtures ?? []),
  ];
}

function _getVerdicts(
  preset: StockPresetId,
  themeId: (typeof THEME_IDS)[number],
  frames?: readonly number[],
) {
  const theme = VideoThemeSnapshots.fromLibrary({
    library: BUILT_IN_VIDEO_THEMES,
    themeId,
  });
  return _getInputs(preset).map(({ id, input }) => {
    const request = { preset, schemaVersion: 1, input } as never;
    const oracle = getStockRequestTextFitReport({
      request,
      theme,
      item: preset,
      overrideIds: [preset],
    });
    const rendered = getRenderedTextFitReport({ request, theme, frames });
    return { id, oracle: oracle.ok, rendered: rendered.ok };
  });
}

RENDER_DRIVEN_PRESETS.forEach((preset) => {
  THEME_IDS.forEach((themeId) => {
    // Presets with moving shapes sample every 2nd frame by default.
    const frames = undefined;
    test(`${preset} under ${themeId}: the render-driven verdict equals the declared-slot verdict`, () => {
      _getVerdicts(preset, themeId, frames).forEach((verdict) => {
        assert.equal(verdict.rendered, verdict.oracle, verdict.id);
      });
    });
  });
});

test("every-10th-frame sampling misses a one-frame marker overlap that the default for moving presets finds", () => {
  const sampled = _getVerdicts(
    "community-coordination-table",
    "figtree-studio",
    DEFAULT_TEXT_FIT_FRAMES,
  ).find(({ id }) => {
    return id === "changed";
  });
  assert.deepEqual(sampled, { id: "changed", oracle: false, rendered: true });
});

test("orbital-system reports bodies passing over each other's labels, which the declared slots never checked", () => {
  const verdicts = _getVerdicts("orbital-system", "figtree-studio");
  assert.ok(
    verdicts.some(({ oracle, rendered }) => {
      return oracle && !rendered;
    }),
  );
  assert.ok(
    verdicts.every(({ oracle, rendered }) => {
      return !oracle || !rendered || rendered === oracle;
    }),
  );
});

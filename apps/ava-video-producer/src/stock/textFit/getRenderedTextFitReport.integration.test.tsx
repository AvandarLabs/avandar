import assert from "node:assert/strict";
import test from "node:test";
import { getStockRequestTextFitReport } from "../../showcase/textFit/getStockRequestTextFitReport";
import { BUILT_IN_VIDEO_THEMES } from "../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { VideoThemeSnapshots } from "../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import { stockContracts } from "../registry/stockContracts";
import { getRenderedTextFitReport } from "./getRenderedTextFitReport";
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
const EVERY_FRAME = Array.from({ length: 180 }, (_unused, frame) => {
  return frame;
});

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
    // Frame sampling cannot see a one-frame overlap between moving markers.
    const frames =
      preset === "community-coordination-table" ? EVERY_FRAME : undefined;
    test(`${preset} under ${themeId}: the render-driven verdict equals the declared-slot verdict`, () => {
      _getVerdicts(preset, themeId, frames).forEach((verdict) => {
        assert.equal(verdict.rendered, verdict.oracle, verdict.id);
      });
    });
  });
});

test("default sampling misses a one-frame marker overlap that every-frame sampling finds", () => {
  const sampled = _getVerdicts(
    "community-coordination-table",
    "figtree-studio",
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

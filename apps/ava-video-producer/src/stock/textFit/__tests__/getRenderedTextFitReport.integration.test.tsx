import assert from "node:assert/strict";
import test, { mock } from "node:test";
import { getStockRequestTextFitReport } from "../../../showcase/textFit/getStockRequestTextFitReport";
import { BUILT_IN_VIDEO_THEMES } from "../../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { VideoThemeSnapshots } from "../../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import { stockContracts } from "../../registry/stockContracts";
import { getRenderedTextFitReport } from "../getRenderedTextFitReport/getRenderedTextFitReport";
import type {
  StockPresetId,
  StockRequest,
} from "../../contracts/StockContract.types";
import type { TextFitReport } from "../../contracts/stockTextLayout/stockTextLayout.types";

const RENDER_DRIVEN_PRESETS = [
  "event-bus",
  "data-pipeline",
  "packet-stream",
  "schema-mapping",
  "source-merge",
  "node-traversal",
  "radial-network",
  "bar-race",
  "line-trace",
  "orbital-system",
] as const satisfies readonly StockPresetId[];
const THEME_IDS = ["classic", "figtree-studio", "inter-studio"] as const;

function _getInputs(preset: StockPresetId) {
  const contract = stockContracts[preset];
  return [
    { id: "default", input: contract.defaultInput },
    ...(contract.fixtures ?? []),
  ];
}

/**
 * Renders with the declared-slot check inside parseStockInput silenced. That
 * check throws before any text primitive reports, so without this every
 * failing verdict would just repeat the oracle. It reads getSlots at call time
 * and caches its report per theme and input object, so every rendered call in
 * this file goes through this helper, and the mock is restored after each one.
 */
function _renderWithDeclaredGateSilenced(
  options: Readonly<Parameters<typeof getRenderedTextFitReport>[0]>,
): TextFitReport {
  const textLayout = stockContracts[options.request.preset].textLayout;
  if (!textLayout) {
    throw new Error(`${options.request.preset} has no text layout`);
  }
  const getSlotsMock = mock.method(textLayout, "getSlots", () => {
    return [];
  });
  try {
    return getRenderedTextFitReport(options);
  } finally {
    getSlotsMock.mock.restore();
  }
}

type VerdictOptions = {
  preset: StockPresetId;
  themeId: (typeof THEME_IDS)[number];
  frames?: readonly number[];
};

function _getVerdicts({ preset, themeId, frames }: Readonly<VerdictOptions>) {
  const theme = VideoThemeSnapshots.fromLibrary({
    library: BUILT_IN_VIDEO_THEMES,
    themeId,
  });
  return _getInputs(preset).map(({ id, input }) => {
    const request = { preset, schemaVersion: 1, input } as StockRequest;
    const oracle = getStockRequestTextFitReport({
      request,
      theme,
      item: preset,
      overrideIds: [preset],
    });
    const rendered = _renderWithDeclaredGateSilenced({
      request,
      theme,
      frames,
    });
    return { id, oracle: oracle.ok, rendered: rendered.ok };
  });
}

RENDER_DRIVEN_PRESETS.forEach((preset) => {
  THEME_IDS.forEach((themeId) => {
    test(`${preset} under ${themeId}: the render-driven verdict equals the declared-slot verdict`, () => {
      _getVerdicts({ preset, themeId }).forEach((verdict) => {
        assert.equal(verdict.rendered, verdict.oracle, verdict.id);
      });
    });
  });
});

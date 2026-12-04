import assert from "node:assert/strict";
import test, { mock } from "node:test";
import { getStockRequestTextFitReport } from "../../../showcase/textFit/getStockRequestTextFitReport";
import { BUILT_IN_VIDEO_THEMES } from "../../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { VideoThemeSnapshots } from "../../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import { stockContracts } from "../../registry/stockContracts";
import {
  DEFAULT_TEXT_FIT_FRAMES,
  DENSE_TEXT_FIT_FRAMES,
  getRenderedTextFitReport,
} from "../getRenderedTextFitReport/getRenderedTextFitReport";
import type {
  StockPresetId,
  StockRequest,
} from "../../contracts/StockContract.types";
import type { TextFitReport } from "../../contracts/stockTextLayout/stockTextLayout.types";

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
    return {
      id,
      oracle: oracle.ok,
      rendered: rendered.ok,
      renderedIssues: rendered.issues,
    };
  });
}

RENDER_DRIVEN_PRESETS.forEach((preset) => {
  THEME_IDS.forEach((themeId) => {
    // Presets with moving shapes sample every 2nd frame by default.
    test(`${preset} under ${themeId}: the render-driven verdict equals the declared-slot verdict`, () => {
      _getVerdicts({ preset, themeId }).forEach((verdict) => {
        assert.equal(verdict.rendered, verdict.oracle, verdict.id);
      });
    });
  });
});

/** The verdict for the changed coordination fixture under one frame sampling. */
function _getChangedCoordinationVerdict(frames: readonly number[]) {
  const verdict = _getVerdicts({
    preset: "community-coordination-table",
    themeId: "figtree-studio",
    frames,
  }).find(({ id }) => {
    return id === "changed";
  });
  assert.ok(verdict, "the changed coordination fixture is listed");
  return verdict;
}

test("sampling every 10th frame misses the changed coordination fixture and every 2nd frame catches it", () => {
  const everyTenthFrame = _getChangedCoordinationVerdict(
    DEFAULT_TEXT_FIT_FRAMES,
  );
  const everySecondFrame = _getChangedCoordinationVerdict(
    DENSE_TEXT_FIT_FRAMES,
  );
  assert.equal(everyTenthFrame.oracle, false);
  assert.equal(everyTenthFrame.rendered, true);
  assert.equal(everySecondFrame.oracle, false);
  assert.equal(everySecondFrame.rendered, false);
  assert.ok(
    everySecondFrame.renderedIssues.some(({ slotId, reason }) => {
      return slotId === "teams.0.ordinal" && reason === "height-overflow";
    }),
  );
  assert.equal(
    everySecondFrame.renderedIssues.some(({ slotId }) => {
      return slotId === "render";
    }),
    false,
  );
});

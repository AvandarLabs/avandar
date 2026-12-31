import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import { getStockRequestTextFitReport } from "../../../../showcase/textFit/getStockRequestTextFitReport";
import { BUILT_IN_VIDEO_THEMES } from "../../../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { VideoThemeSnapshots } from "../../../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import { stockContracts } from "../../../registry/stockContracts";
import { drawStock } from "../../../textFit/__tests__/ownBoxStockTextFitTestHelpers";
import { assertClearCopy } from "./assertClearCopy";
import { getReportFrameFromMarkup } from "./ReportPaint";
import type { VideoThemePatch } from "../../../../videoTheme/videoTheme.types";

const PRESET = "report-page-bind";
const CONTRACT = stockContracts[PRESET];
/** Every cue of a slow report whose moves start and stop abruptly. */
const FRAMES = [20, 42, 50, 58, 66, 73, 82, 95, 112, 125, 140, 160];
const SLOW_AND_ABRUPT = {
  motion: { tempo: 0.8, travel: { easing: [0.9, 0.1, 0.95, 0.2] } },
};

function _getTheme(
  themeId: string,
): ReturnType<typeof VideoThemeSnapshots.fromLibrary> {
  const patch: VideoThemePatch = {
    other: { video: { semantic: SLOW_AND_ABRUPT } },
  };
  return VideoThemeSnapshots.fromLibrary({
    library: BUILT_IN_VIDEO_THEMES,
    themeId,
    patches: [patch],
  });
}

test("Report Page Bind keeps translated header copy clear at every step", () => {
  const { input } = CONTRACT.fixtures.find(propEq("id", "minimum"))!;
  const request = { preset: PRESET, input } as const;
  ["figtree-studio", "classic"].forEach((themeId) => {
    const theme = _getTheme(themeId);
    const { ok, issues } = getStockRequestTextFitReport({ request, theme });
    assert.equal(ok, true, `${themeId}: ${JSON.stringify(issues)}`);
    const source = VideoThemeSnapshots.toSource({
      snapshot: theme,
      overrideIds: [PRESET],
    });
    FRAMES.forEach((frame) => {
      const report = getReportFrameFromMarkup(
        drawStock(request, source, frame),
      );
      assert.ok(
        report.texts.some(({ label }) => {
          return label === input.formatLabel;
        }),
        `${themeId} f${frame}: no format label`,
      );
      assertClearCopy({ report, context: `${themeId} f${frame}` });
    });
  });
});

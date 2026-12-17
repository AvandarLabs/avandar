import assert from "node:assert/strict";
import test from "node:test";
import { getStockRequestTextFitReport } from "../../../showcase/textFit/getStockRequestTextFitReport";
import { BUILT_IN_VIDEO_THEMES } from "../../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { VideoThemeSnapshots } from "../../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import { stockContracts } from "../../registry/stockContracts";
import { drawStock } from "../../textFit/__tests__/ownBoxStockTextFitTestHelpers";
import type { VideoThemePatch } from "../../../videoTheme/videoTheme.types";

function _getTheme({
  themeId,
  semantic,
}: Readonly<{ themeId: string; semantic: VideoThemePatch }>): ReturnType<
  typeof VideoThemeSnapshots.fromLibrary
> {
  const patch: VideoThemePatch = { other: { video: { semantic } } };
  return VideoThemeSnapshots.fromLibrary({
    library: BUILT_IN_VIDEO_THEMES,
    themeId,
    patches: [patch],
  });
}
const PRESET = "report-page-bind";
const CONTRACT = stockContracts[PRESET];

test("Report Page Bind checks translated header copy against the growing paper", () => {
  const fixture = CONTRACT.fixtures.find(({ id }) => {
    return id === "minimum";
  })!;
  const request = { preset: PRESET, input: fixture.input } as const;
  const semantic = {
    motion: { tempo: 0.8, travel: { easing: [0.9, 0.1, 0.95, 0.2] } },
  };
  const curated = _getTheme({ themeId: "figtree-studio", semantic });
  const classic = _getTheme({ themeId: "classic", semantic });
  const curatedSource = VideoThemeSnapshots.toSource({
    snapshot: curated,
    overrideIds: [PRESET],
  });
  const classicSource = VideoThemeSnapshots.toSource({
    snapshot: classic,
    overrideIds: [PRESET],
  });
  const report = getStockRequestTextFitReport({ request, theme: curated });
  assert.equal(report.ok, false);
  assert.ok(
    report.issues.some(({ slotId, fieldPath }) => {
      return (
        slotId === "formatLabel" && fieldPath.join(".") === "input.formatLabel"
      );
    }),
    JSON.stringify(report.issues),
  );
  assert.throws(() => {
    return drawStock(request, curatedSource, 112);
  }, /formatLabel/u);
  assert.equal(
    getStockRequestTextFitReport({ request, theme: classic }).ok,
    true,
  );
  assert.match(
    drawStock(request, classicSource, 112),
    /data-header-paper="first-page"/u,
  );
});

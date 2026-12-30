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
const PRESET = "component-material-return";
const CONTRACT = stockContracts[PRESET];

test("replacement ordinals report and paint under the replacement source index", () => {
  const request = { preset: PRESET, input: CONTRACT.defaultInput } as const;
  const theme = _getTheme({ themeId: "figtree-studio", semantic: {} });
  const report = getStockRequestTextFitReport({ request, theme });
  assert.equal(report.ok, true, JSON.stringify(report.issues));
  assert.deepEqual(
    report.layouts[`stock:${PRESET}::replacementInputs.0.ordinal`]?.slot
      .fieldPath,
    ["replacementInputs", 0],
  );
  assert.deepEqual(
    report.layouts[`stock:${PRESET}::parts.0.ordinal`]?.slot.fieldPath,
    ["parts", 0],
  );
  const source = VideoThemeSnapshots.toSource({
    snapshot: theme,
    overrideIds: [PRESET],
  });
  assert.match(
    drawStock(request, source, 150),
    /data-text-slot="replacementInputs\.0\.ordinal"/u,
  );
});

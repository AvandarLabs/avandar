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
const PRESET = "distance-buffer-envelope";
const CONTRACT = stockContracts[PRESET];

test("Distance Buffer native numerals inherit the body family and keep the data role", () => {
  const request = { preset: PRESET, input: CONTRACT.defaultInput } as const;
  const theme = _getTheme({
    themeId: "figtree-studio",
    semantic: {
      text: { graphic: { data: { family: "inter" } } },
    },
  });
  const report = getStockRequestTextFitReport({ request, theme });
  assert.equal(report.ok, true, JSON.stringify(report.issues));
  const source = VideoThemeSnapshots.toSource({
    snapshot: theme,
    overrideIds: [PRESET],
  });
  const markup = drawStock(request, source, 150);
  const ids = [
    "buffer.count",
    "locations.0.key",
    "locations.0.distance",
    "locations.0.token",
  ];
  ids.forEach((id) => {
    const slot = report.layouts[`stock:${PRESET}::${id}`]?.slot;
    assert.ok(slot, id);
    assert.equal(slot.role.fontId, "figtreeStudio", id);
    assert.equal(slot.tokenPath, "text.graphic.data", id);
    const text = markup.match(/<text\b[^>]*>.*?<\/text>/gu)?.find((element) => {
      return element.includes(`data-text-slot="${id}"`);
    });
    assert.match(text ?? "", /font-family="&#x27;Avandar Grove&#x27;"/u, id);
  });
});

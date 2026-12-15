import assert from "node:assert/strict";
import test from "node:test";
import { getDrawnStockPaintFromMarkup } from "../../../../../tests/helpers/getDrawnStockPaintFromMarkup/getDrawnStockPaintFromMarkup";
import { BUILT_IN_VIDEO_THEMES } from "../../../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { VideoThemeSnapshots } from "../../../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import { drawStock } from "../../../textFit/__tests__/ownBoxStockTextFitTestHelpers";
import { getRenderedTextFitReport } from "../../../textFit/getRenderedTextFitReport/getRenderedTextFitReport";
import { DEFAULT_INPUT, fixtures } from "../WorkDecomposition.fixtures";
import type { TextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../WorkDecomposition.schema";

const PRESET = "work-decomposition";
const THEME_IDS = ["classic", "figtree-studio", "inter-studio"] as const;
/**
 * The scene fades in from frame 12, and the title sits on the slab until it
 * rises above it from frame 86.
 */
const SLAB_FRAMES = Array.from({ length: 39 }, (_unused, index) => {
  return 14 + index * 2;
});
const SETTLED_FRAME = 150;
/** Half the slab's default one-unit stroke. */
const SLAB_HALF_STROKE = 0.5;

function _getSnapshot(themeId: string) {
  return VideoThemeSnapshots.fromLibrary({
    library: BUILT_IN_VIDEO_THEMES,
    themeId,
  });
}

function _drawTitleAndSlab(
  input: Readonly<Input>,
  themeId: string,
  frame: number,
) {
  const source = VideoThemeSnapshots.toSource({
    snapshot: _getSnapshot(themeId),
    overrideIds: [PRESET],
  });
  const request = { preset: PRESET, schemaVersion: 1, input } as const;
  const { texts, rects } = getDrawnStockPaintFromMarkup(
    drawStock(request, source, frame),
  );
  const slab = rects.find((rect) => {
    return "data-original-slab" in rect.attributes;
  });
  assert.ok(slab, `slab at frame ${frame}`);
  const title = texts.find((text) => {
    return text.label === input.parentLabel;
  });
  return { slab, title };
}

THEME_IDS.forEach((themeId) => {
  fixtures.forEach(({ id, input }) => {
    test(`${id} under ${themeId} keeps the parent title inside the slab while it sits there`, () => {
      const assertedFrames = [...SLAB_FRAMES, SETTLED_FRAME].filter((frame) => {
        const { slab, title } = _drawTitleAndSlab(input, themeId, frame);
        if (!title || title.top < slab.top) {
          return false;
        }
        assert.ok(
          title.left >= slab.left && title.right <= slab.right,
          `frame ${frame}: title ${title.left}..${title.right}, slab ${slab.left}..${slab.right}`,
        );
        return true;
      });
      assert.ok(assertedFrames.length > 0, "no frame draws the title");
    });
  });
});

test("the parent title's curated bounds are the slab's inner horizontal extent", () => {
  const { slab } = _drawTitleAndSlab(DEFAULT_INPUT, "figtree-studio", 40);
  const titleSlots: TextSlot[] = [];
  getRenderedTextFitReport({
    request: { preset: PRESET, schemaVersion: 1, input: DEFAULT_INPUT },
    theme: _getSnapshot("figtree-studio"),
    frames: [40],
    onSlot: (slot) => {
      if (slot.slotId === "parentLabel") {
        titleSlots.push(slot);
      }
    },
  });
  const bounds = titleSlots[0]?.availableBounds;
  assert.ok(bounds, "parentLabel bounds");
  assert.equal(bounds.x, slab.left + SLAB_HALF_STROKE);
  assert.equal(bounds.x + bounds.width, slab.right - SLAB_HALF_STROKE);
});

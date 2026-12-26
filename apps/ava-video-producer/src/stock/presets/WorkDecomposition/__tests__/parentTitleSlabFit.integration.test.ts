import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import { getDrawnStockPaintFromMarkup } from "../../../../../tests/helpers/getDrawnStockPaintFromMarkup/getDrawnStockPaintFromMarkup";
import {
  drawStock,
  getPresetSourceFromThemeId,
} from "../../../textFit/__tests__/ownBoxStockTextFitTestHelpers";
import { getRenderedTextFitReport } from "../../../textFit/getRenderedTextFitReport/getRenderedTextFitReport";
import { DEFAULT_INPUT, fixtures } from "../WorkDecomposition.fixtures";
import type { TextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../WorkDecomposition.schema";

const PRESET = "work-decomposition";
const THEME_IDS = ["classic", "figtree-studio", "inter-studio"] as const;
/**
 * The scene fades in from frame 12. The title starts to rise at frame 86 and
 * is still inside the slab at frame 88.
 */
const SLAB_FRAMES = Array.from({ length: 38 }, (_unused, index) => {
  return 14 + index * 2;
});
/** Half the slab's default one-unit stroke. */
const SLAB_HALF_STROKE = 0.5;

function _drawTitleAndSlab({
  input,
  themeId,
  frame,
}: Readonly<{ input: Input; themeId: string; frame: number }>) {
  const source = getPresetSourceFromThemeId({ themeId, presetId: PRESET });
  const request = { preset: PRESET, schemaVersion: 1, input } as const;
  const { texts, rects } = getDrawnStockPaintFromMarkup(
    drawStock(request, source, frame),
  );
  const slab = rects.find((rect) => {
    return "data-original-slab" in rect.attributes;
  });
  assert.ok(slab, `slab at frame ${frame}`);
  const title = texts.find(propEq("label", input.parentLabel));
  return { slab, title };
}

THEME_IDS.forEach((themeId) => {
  fixtures.forEach(({ id, input }) => {
    test(`${id} under ${themeId} keeps the parent title inside the slab while it sits there`, () => {
      SLAB_FRAMES.forEach((frame) => {
        const { slab, title } = _drawTitleAndSlab({ input, themeId, frame });
        assert.ok(title, `title at frame ${frame}`);
        assert.ok(
          title.left >= slab.left && title.right <= slab.right,
          `frame ${frame}: title x ${title.left}..${title.right}, slab x ${slab.left}..${slab.right}`,
        );
        assert.ok(
          title.top >= slab.top && title.bottom <= slab.bottom,
          `frame ${frame}: title y ${title.top}..${title.bottom}, slab y ${slab.top}..${slab.bottom}`,
        );
      });
    });
  });
});

test("the parent title's curated bounds are the slab's inner horizontal extent", () => {
  const { slab } = _drawTitleAndSlab({
    input: DEFAULT_INPUT,
    themeId: "figtree-studio",
    frame: 40,
  });
  const titleSlots: TextSlot[] = [];
  getRenderedTextFitReport({
    request: { preset: PRESET, schemaVersion: 1, input: DEFAULT_INPUT },
    outerSource: getPresetSourceFromThemeId({
      themeId: "figtree-studio",
      presetId: PRESET,
    }),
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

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
/** The scene fades in from frame 12, and the title stays to the end. */
const TITLE_FRAMES = Array.from({ length: 78 }, (_unused, index) => {
  return 14 + index * 2;
});
/** The top of the bracket, with half of its default one-unit stroke. */
const BRACKET_TOP = 205.5;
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
  // A one-letter name may be the title's as well, further down.
  const title = texts.find(propEq("label", input.parentLabel));
  return { slab, title };
}

THEME_IDS.forEach((themeId) => {
  fixtures.forEach(({ id, input }) => {
    test(`${id} under ${themeId} keeps the parent title over the slab and as wide at most`, () => {
      const { slab } = _drawTitleAndSlab({ input, themeId, frame: 14 });
      assert.ok(slab, "slab");
      TITLE_FRAMES.forEach((frame) => {
        const { title } = _drawTitleAndSlab({ input, themeId, frame });
        assert.ok(title, `title at frame ${frame}`);
        assert.ok(
          title.left >= slab.left && title.right <= slab.right,
          `frame ${frame}: title x ${title.left}..${title.right}, slab x ${slab.left}..${slab.right}`,
        );
        assert.ok(
          title.top >= 0 && title.bottom <= BRACKET_TOP,
          `frame ${frame}: title y ${title.top}..${title.bottom}, bracket y ${BRACKET_TOP}`,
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
  assert.ok(slab, "slab");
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

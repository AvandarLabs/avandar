import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import { getDrawnStockPaintFromMarkup } from "../../../../../tests/helpers/getDrawnStockPaintFromMarkup/getDrawnStockPaintFromMarkup";
import {
  drawStock,
  getPresetSourceFromThemeId,
  getRefusedFieldsFromRequest,
  getSourceWithThemePatch,
} from "../../../textFit/__tests__/ownBoxStockTextFitTestHelpers";
import { EVOLUTION_TABLE } from "../EvolutionTableGeometry.constants";
import { DEFAULT_INPUT, fixtures } from "../SchemaColumnEvolution.fixtures";
import type { VideoThemeSource } from "../../../../videoTheme/videoTheme.types";
import type { Input } from "../SchemaColumnEvolution.schema";

const PRESET = "schema-column-evolution";
const STUDIO_THEME_IDS = ["figtree-studio", "inter-studio"] as const;
const THEME_IDS = ["classic", ...STUDIO_THEME_IDS] as const;
/** The example whose CJK record id the Studio faces have no glyph for. */
const GLYPH_REFUSAL_EXAMPLE_ID = "minimum";
/** The header opens over frames 12 to 48; 49 to 60 is the label's fade. */
const OPENING_FRAMES = Array.from({ length: 49 }, (_unused, index) => {
  return 12 + index;
});
/** The first frame that paints the label: the header is fully open at 48. */
const FIRST_LABEL_FRAME = 49;
const SETTLED_FRAME = 150;
const SLOWEST_TEMPO = {
  other: { video: { atomic: { tempo: { md: 0.8 } } } },
};

type HeaderPaintOptions = {
  input: Input;
  source: VideoThemeSource;
  frame: number;
};

/**
 * The added header and the label lines painted inside the header row,
 * right of the original header. Row cells that repeat the label are below
 * the header row and are left out.
 */
function _getAddedHeaderPaint({
  input,
  source,
  frame,
}: Readonly<HeaderPaintOptions>) {
  const request = { preset: PRESET, schemaVersion: 1, input } as const;
  const { texts, rects } = getDrawnStockPaintFromMarkup(
    drawStock(request, source, frame),
  );
  const header = rects.find((rect) => {
    return "data-added-header" in rect.attributes;
  });
  const original = rects.find((rect) => {
    return "data-original-header" in rect.attributes;
  });
  assert.ok(header && original, `headers at frame ${frame}`);
  const headerBottom = EVOLUTION_TABLE.headerTop + EVOLUTION_TABLE.headerHeight;
  const label = texts.find((text) => {
    return (
      text.label === input.fields.addedLabel &&
      text.top < headerBottom &&
      text.left >= original.right - 1
    );
  });
  return { header, label };
}

/** The label is absent until the header is open, then painted inside it. */
function _assertLabelInsideOpenHeader(
  options: Readonly<HeaderPaintOptions>,
): void {
  const { frame } = options;
  const { header, label } = _getAddedHeaderPaint(options);
  assert.equal(
    label !== undefined,
    frame >= FIRST_LABEL_FRAME,
    `added header label at frame ${frame}`,
  );
  if (!label) {
    return;
  }
  const where = `frame ${frame}: label ${label.left}..${label.right}, header ${header.left}..${header.right}`;
  assert.ok(label.left >= header.left && label.right <= header.right, where);
  assert.ok(label.top >= header.top && label.bottom <= header.bottom, where);
}

THEME_IDS.forEach((themeId) => {
  fixtures
    .filter(({ id }) => {
      return themeId === "classic" || id !== GLYPH_REFUSAL_EXAMPLE_ID;
    })
    .forEach(({ id, input }) => {
      test(`${id} under ${themeId} paints the added header label inside the drawn header once it is open`, () => {
        const source = getPresetSourceFromThemeId({
          themeId,
          presetId: PRESET,
        });
        [...OPENING_FRAMES, SETTLED_FRAME].forEach((frame) => {
          _assertLabelInsideOpenHeader({ input, source, frame });
        });
      });
    });
});

STUDIO_THEME_IDS.forEach((themeId) => {
  test(`${GLYPH_REFUSAL_EXAMPLE_ID} under ${themeId} is refused at the later record id`, () => {
    const example = fixtures.find(propEq("id", GLYPH_REFUSAL_EXAMPLE_ID));
    assert.ok(example, GLYPH_REFUSAL_EXAMPLE_ID);
    const { slotIds } = getRefusedFieldsFromRequest({
      request: { preset: PRESET, schemaVersion: 1, input: example.input },
      themeId,
    });
    assert.deepEqual(slotIds, ["laterRecord.id"]);
  });
});

test("the added header label waits for the header to open at the slowest tempo", () => {
  const source = getSourceWithThemePatch("classic", SLOWEST_TEMPO);
  const paintedFrames = Array.from({ length: 59 }, (_unused, index) => {
    return 12 + index;
  }).filter((frame) => {
    const { header, label } = _getAddedHeaderPaint({
      input: DEFAULT_INPUT,
      source,
      frame,
    });
    if (label) {
      assert.equal(header.right - header.left, EVOLUTION_TABLE.addedWidth);
    }
    return label !== undefined;
  });
  assert.ok(paintedFrames.length > 0);
});

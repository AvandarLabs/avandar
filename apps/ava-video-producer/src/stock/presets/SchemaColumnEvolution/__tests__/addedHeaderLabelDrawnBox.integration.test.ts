import assert from "node:assert/strict";
import test from "node:test";
import { getDrawnStockPaintFromMarkup } from "../../../../../tests/helpers/getDrawnStockPaintFromMarkup/getDrawnStockPaintFromMarkup";
import { getStockRequestTextFitReport } from "../../../../showcase/textFit/getStockRequestTextFitReport";
import { BUILT_IN_VIDEO_THEMES } from "../../../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { VideoThemeSnapshots } from "../../../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import {
  drawStock,
  getSourceWithThemePatch,
} from "../../../textFit/__tests__/ownBoxStockTextFitTestHelpers";
import { EVOLUTION_TABLE } from "../EvolutionTableGeometry.constants";
import { DEFAULT_INPUT, fixtures } from "../SchemaColumnEvolution.fixtures";
import type { VideoThemeSource } from "../../../../videoTheme/videoTheme.types";
import type { Input } from "../SchemaColumnEvolution.schema";

const PRESET = "schema-column-evolution";
const THEME_IDS = ["classic", "figtree-studio", "inter-studio"] as const;
/** The header opens over frames 12 to 48; 49 to 60 is the label's fade. */
const OPENING_FRAMES = Array.from({ length: 49 }, (_unused, index) => {
  return 12 + index;
});
const SETTLED_FRAME = 150;
const SLOWEST_TEMPO = {
  other: { video: { atomic: { tempo: { md: 0.8 } } } },
};

function _getSource(themeId: string): VideoThemeSource {
  const snapshot = VideoThemeSnapshots.fromLibrary({
    library: BUILT_IN_VIDEO_THEMES,
    themeId,
  });
  return VideoThemeSnapshots.toSource({ snapshot, overrideIds: [PRESET] });
}

/**
 * The added header and the label lines painted inside the header row,
 * right of the original header. Row cells that repeat the label are below
 * the header row and are left out.
 */
function _getAddedHeaderPaint(
  input: Readonly<Input>,
  source: VideoThemeSource,
  frame: number,
) {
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

function _assertLabelInsideHeader(
  input: Readonly<Input>,
  source: VideoThemeSource,
  frame: number,
): void {
  const { header, label } = _getAddedHeaderPaint(input, source, frame);
  if (!label) {
    return;
  }
  const where = `frame ${frame}: label ${label.left}..${label.right}, header ${header.left}..${header.right}`;
  assert.ok(label.left >= header.left && label.right <= header.right, where);
  assert.ok(label.top >= header.top && label.bottom <= header.bottom, where);
}

THEME_IDS.forEach((themeId) => {
  fixtures.forEach(({ id, input }) => {
    const isGlyphRefusal = themeId !== "classic" && id === "minimum";
    test(`${id} under ${themeId} paints the added header label inside the drawn header`, () => {
      const source = _getSource(themeId);
      if (isGlyphRefusal) {
        const report = getStockRequestTextFitReport({
          request: { preset: PRESET, schemaVersion: 1, input },
          theme: VideoThemeSnapshots.fromLibrary({
            library: BUILT_IN_VIDEO_THEMES,
            themeId,
          }),
          item: PRESET,
          overrideIds: [PRESET],
        });
        assert.equal(report.ok, false);
        assert.deepEqual(
          [
            ...new Set(
              report.issues.map(({ slotId }) => {
                return slotId;
              }),
            ),
          ],
          ["laterRecord.id"],
        );
        return;
      }
      [...OPENING_FRAMES, SETTLED_FRAME].forEach((frame) => {
        _assertLabelInsideHeader(input, source, frame);
      });
      assert.ok(_getAddedHeaderPaint(input, source, SETTLED_FRAME).label);
    });
  });
});

test("the added header label waits for the header to open at the slowest tempo", () => {
  const source = getSourceWithThemePatch("classic", SLOWEST_TEMPO);
  const paintedFrames = Array.from({ length: 59 }, (_unused, index) => {
    return 12 + index;
  }).filter((frame) => {
    const { header, label } = _getAddedHeaderPaint(
      DEFAULT_INPUT,
      source,
      frame,
    );
    if (label) {
      assert.equal(header.right - header.left, EVOLUTION_TABLE.addedWidth);
    }
    return label !== undefined;
  });
  assert.ok(paintedFrames.length > 0);
});

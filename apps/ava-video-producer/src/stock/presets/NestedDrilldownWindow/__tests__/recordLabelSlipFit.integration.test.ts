import assert from "node:assert/strict";
import test from "node:test";
import { prop, propEq } from "@avandar/utils";
import { getDrawnStockPaintFromMarkup } from "../../../../../tests/helpers/getDrawnStockPaintFromMarkup/getDrawnStockPaintFromMarkup";
import {
  drawStock,
  getPresetSourceFromThemeId,
  getRefusedFieldsFromRequest,
} from "../../../textFit/__tests__/ownBoxStockTextFitTestHelpers";
import { fixtures } from "../NestedDrilldownWindow.fixtures";
import type { Input } from "../NestedDrilldownWindow.schema";

const PRESET = "nested-drilldown-window";
const STUDIO_THEME_IDS = ["figtree-studio", "inter-studio"] as const;
/** Frames 40 to 120 cover both selections opening and the slips receding. */
const SELECTION_FRAMES = Array.from({ length: 41 }, (_unused, index) => {
  return 40 + index * 2;
});
const SETTLED_FRAME = 150;
/**
 * Late frames of the recede, while a receding slip is still drawn. A Classic
 * slip has already stopped at its label by the first of them.
 */
const LATE_RECEDING_FRAMES = [90, 100, 110, 116];
/** Half the slip's default one-unit stroke. */
const SLIP_HALF_STROKE = 0.5;
const DRAWN_CASES = [
  ...["classic", ...STUDIO_THEME_IDS].flatMap((themeId) => {
    return ["default", "changed", "all-detail"].map((exampleId) => {
      return { themeId, exampleId };
    });
  }),
  { themeId: "classic", exampleId: "dense" },
];

function _getInput(exampleId: string): Input {
  const example = fixtures.find(propEq("id", exampleId));
  assert.ok(example, exampleId);
  return example.input;
}

/** Each drawn slip, paired with the first text painted after it. */
function _drawSlipsAndLabels({
  input,
  themeId,
  frame,
}: Readonly<{ input: Input; themeId: string; frame: number }>) {
  const source = getPresetSourceFromThemeId({ themeId, presetId: PRESET });
  const request = { preset: PRESET, schemaVersion: 1, input } as const;
  const { texts, rects } = getDrawnStockPaintFromMarkup(
    drawStock(request, source, frame),
  );
  return rects
    .filter((rect) => {
      return "data-record-id" in rect.attributes;
    })
    .map((slip) => {
      const label = texts
        .filter((text) => {
          return text.paintIndex > slip.paintIndex;
        })
        .sort((left, right) => {
          return left.paintIndex - right.paintIndex;
        })[0];
      return { id: slip.attributes["data-record-id"], slip, label };
    });
}

/** One record's drawn slip and label at a frame of its recede. */
function _drawRecedingRecord({
  exampleId,
  themeId,
  recordId,
  frame,
}: Readonly<{
  exampleId: string;
  themeId: string;
  recordId: string;
  frame: number;
}>) {
  const drawn = _drawSlipsAndLabels({
    input: _getInput(exampleId),
    themeId,
    frame,
  }).find(propEq("id", recordId));
  assert.ok(drawn?.label, `${exampleId} ${themeId} ${recordId} at ${frame}`);
  return drawn;
}

DRAWN_CASES.forEach(({ themeId, exampleId }) => {
  test(`${exampleId} under ${themeId} draws every record label inside its own slip`, () => {
    const input = _getInput(exampleId);
    const checkedIds = new Set<string>();
    [...SELECTION_FRAMES, SETTLED_FRAME].forEach((frame) => {
      _drawSlipsAndLabels({ input, themeId, frame }).forEach(
        ({ id, slip, label }) => {
          const record = input.records.find(propEq("id", id));
          assert.ok(record && label, `frame ${frame} record ${id}: no label`);
          const where = `frame ${frame} record ${id}: label y ${label.top}..${label.bottom}, slip y ${slip.top}..${slip.bottom}`;
          assert.equal(label.label, record.label, where);
          assert.ok(
            label.left >= slip.left && label.right <= slip.right,
            where,
          );
          assert.ok(
            label.top >= slip.top && label.bottom <= slip.bottom,
            where,
          );
          checkedIds.add(id);
        },
      );
    });
    assert.deepEqual(
      [...checkedIds].sort(),
      input.records.map(prop("id")).sort(),
    );
  });
});

[
  { exampleId: "default", recordId: "b", lines: "one-line" },
  { exampleId: "dense", recordId: "record 3", lines: "two-line" },
].forEach(({ exampleId, recordId, lines }) => {
  test(`a receding Classic slip stops half a stroke below its ${lines} label`, () => {
    LATE_RECEDING_FRAMES.forEach((frame) => {
      const { slip, label } = _drawRecedingRecord({
        exampleId,
        themeId: "classic",
        recordId,
        frame,
      });
      const gap = slip.bottom - label.bottom;
      assert.ok(
        Math.abs(gap - SLIP_HALF_STROKE) < 1e-9,
        `frame ${frame}: gap ${gap}`,
      );
    });
  });
});

STUDIO_THEME_IDS.forEach((themeId) => {
  test(`a receding slip under ${themeId} keeps shrinking past the Classic stop`, () => {
    const [classicHeights, studioHeights] = ["classic", themeId].map((id) => {
      return LATE_RECEDING_FRAMES.map((frame) => {
        const { slip } = _drawRecedingRecord({
          exampleId: "default",
          themeId: id,
          recordId: "b",
          frame,
        });
        return slip.bottom - slip.top;
      });
    });
    const where = `${studioHeights.join(", ")} against ${classicHeights.join(", ")}`;
    assert.ok(
      studioHeights.slice(1).every((height, index) => {
        return height < studioHeights[index];
      }),
      where,
    );
    assert.ok(
      studioHeights[studioHeights.length - 1] <
        classicHeights[classicHeights.length - 1],
      where,
    );
  });

  test(`dense under ${themeId} stays refused at the stacked record labels`, () => {
    const { slotIds } = getRefusedFieldsFromRequest({
      request: { preset: PRESET, schemaVersion: 1, input: _getInput("dense") },
      themeId,
    });
    assert.deepEqual(slotIds, ["records.0.label", "records.3.label"]);
  });
});

import assert from "node:assert/strict";
import test from "node:test";
import { prop, propEq } from "@avandar/utils";
import { getDrawnStockPaintFromMarkup } from "../../../../../tests/helpers/getDrawnStockPaintFromMarkup/getDrawnStockPaintFromMarkup";
import {
  drawStock,
  getPresetSourceFromThemeId,
} from "../../../textFit/__tests__/ownBoxStockTextFitTestHelpers";
import { fixtures } from "../NestedDrilldownWindow.fixtures";
import type { Input } from "../NestedDrilldownWindow.schema";

const PRESET = "nested-drilldown-window";
/** Frames 40 to 120 cover both windows opening and all cards on the way. */
const SELECTION_FRAMES = Array.from({ length: 41 }, (_unused, index) => {
  return 40 + index * 2;
});
const SETTLED_FRAME = 150;
const DRAWN_CASES = ["classic", "figtree-studio", "inter-studio"].flatMap(
  (themeId) => {
    return ["default", "changed", "all-detail", "dense"].map((exampleId) => {
      return { themeId, exampleId };
    });
  },
);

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

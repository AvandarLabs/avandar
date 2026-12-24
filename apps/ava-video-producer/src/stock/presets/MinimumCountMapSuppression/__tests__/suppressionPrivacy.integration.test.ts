import assert from "node:assert/strict";
import test from "node:test";
import { getRenderedTextFitReport } from "../../../textFit/getRenderedTextFitReport/getRenderedTextFitReport";
import { getWordsFromMarkup } from "../../GroupedValuePicker/__tests__/listWordClashes";
import {
  getPublicMarkup,
  SUPPRESSION_INPUTS,
  suppressionStage,
} from "./suppressionStage";
import type { Input } from "../MinimumCountMapSuppression.schema";

const { draw } = suppressionStage;

/** Every frame, and the fractions a slower film may stop on. */
const FRAMES = Array.from({ length: 180 }, (_, frame) => {
  return frame % 3 === 0 ? frame + 0.4 : frame;
});

/** The same input with another count in the first cell. */
function _getWithFirstCount({
  input,
  count,
}: Readonly<{ input: Input; count: number }>): Input {
  const [first, ...others] = input.cells;
  return { ...input, cells: [{ ...first, count }, ...others] };
}

(["default", "stricter"] as const).forEach((name) => {
  test(`the public side never tells a held-back count: ${name}`, () => {
    const input = SUPPRESSION_INPUTS[name];
    const inputs = [2, 1, 4].map((count) => {
      return _getWithFirstCount({ input, count });
    });
    ["classic", "inter-studio", "rough-lines"].forEach((themeName) => {
      const numDrawn = FRAMES.filter((frame) => {
        const sides = inputs.map((variant) => {
          return getPublicMarkup(draw({ frame, input: variant, themeName }));
        });
        // Whatever could tell a count would differ from one count to another:
        // a word, an attribute, a color or a place.
        assert.equal(new Set(sides).size, 1, `${themeName} f${frame}`);
        return getWordsFromMarkup(sides[0]).length > 0;
      }).length;
      // There is a public side to look at, for most of the film.
      assert.ok(numDrawn > 90, `${themeName} ${numDrawn}`);
    });
  });
});

test("the public side does change with a count that is released", () => {
  const { default: input } = SUPPRESSION_INPUTS;
  const [first, second] = [5, 8].map((count) => {
    const variant = _getWithFirstCount({ input, count });
    return getPublicMarkup(draw({ frame: 150, input: variant }));
  });
  assert.notEqual(first, second);
});

test("nothing at all tells it while local counts are hidden", () => {
  const { changed: input } = SUPPRESSION_INPUTS;
  FRAMES.forEach((frame) => {
    const [first, second] = [2, 5].map((count) => {
      return draw({ frame, input: _getWithFirstCount({ input, count }) });
    });
    assert.equal(first, second, `f${frame}`);
  });
});

test("text checks see the same public texts for any held-back count", () => {
  const getPublicSlots = (count: number): string => {
    const slots: string[] = [];
    const report = getRenderedTextFitReport({
      request: {
        preset: "minimum-count-map-suppression",
        schemaVersion: 1,
        input: _getWithFirstCount({ input: SUPPRESSION_INPUTS.default, count }),
      },
      onSlot: (slot) => {
        if (!slot.slotId.endsWith("local.count")) {
          slots.push(JSON.stringify(slot));
        }
      },
    });
    assert.ok(report.ok);
    return slots.join("\n");
  };
  const slots = getPublicSlots(2);
  assert.match(slots, /public\.count/);
  assert.equal(getPublicSlots(4), slots);
  assert.equal(getPublicSlots(1), slots);
});

test("no figure lets anyone add up what is held back", () => {
  const figures = getWordsFromMarkup(
    draw({ frame: 150, input: SUPPRESSION_INPUTS.default }),
  ).flatMap(({ label }) => {
    return /\d/.test(label) ? [label] : [];
  });
  // Three local counts, the rule, the zero of the key, and what is released.
  assert.deepEqual([...figures].sort(), ["0", "0", "0", "2", "6", "6", "≥5"]);
});

import assert from "node:assert/strict";
import test from "node:test";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import {
  getBoxesByMark,
  getCellTexts,
  getGroupMarkup,
  getInksByMark,
  getMarkValues,
  getTravelers,
  getWordsInBox,
} from "./readTable";
import {
  FEW_THEMES,
  getExpectedCells,
  getTurns,
  TABLE_INPUTS,
  tableStage,
  TRAVELING_INPUTS,
} from "./tableStage";
import type { Box } from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import type { Input } from "../RepeatingBlocksToTable.schema";

const { draw, timingThemes } = tableStage;

/** Every input in Classic, and two of them at every kind of motion. */
const TURN_CASES = [
  ...TRAVELING_INPUTS.map((name) => {
    return { name, themeName: "classic" };
  }),
  ...FEW_THEMES.slice(1).flatMap((themeName) => {
    return (["default", "threeByThree"] as const).map((name) => {
      return { name, themeName };
    });
  }),
];

test("one section at a time is on its way, and its values carry its name", () => {
  TURN_CASES.forEach(({ name, themeName }) => {
    const input: Input = TABLE_INPUTS[name];
    const turns = getTurns(input);
    getQuarterFrames({ from: 54, to: 101 }).forEach((frame) => {
      const markup = draw({ input, frame, themeName });
      const where = `${themeName} ${name} f${frame}`;
      const turn = turns.findIndex(({ from, last }) => {
        return frame >= from && frame < last;
      });
      const group = getGroupMarkup({ markup, mark: "data-travelers" });
      const travelers = getTravelers(markup);
      const expected =
        turn < 0
          ? []
          : input.fields.map(({ id }) => {
              return `${input.blocks[turn].id}:${id}`;
            });
      assert.deepEqual([...travelers.keys()], expected, where);
      const said = getExpectedCells({ input, numDone: turn + 1 });
      travelers.forEach((box, key) => {
        const labels = getWordsInBox({ markup: group!, box }).map(
          ({ label }) => {
            return label;
          },
        );
        const { heading } = input.blocks[turn];
        assert.deepEqual(labels, [said[key], heading], `${where} ${key}`);
      });
    });
  });
});

test("a value is there as soon as its section's turn starts", () => {
  timingThemes.forEach((themeName) => {
    getTurns(TABLE_INPUTS.default).forEach(({ from }) => {
      const getShare = (frame: number) => {
        const inks = getInksByMark({
          markup: draw({ input: TABLE_INPUTS.default, frame, themeName }),
          mark: "data-traveling-value",
        });
        return Math.max(
          0,
          ...inks.map(({ opacity }) => {
            return opacity;
          }),
        );
      };
      assert.ok(getShare(from) > 0, `${themeName} f${from}`);
      assert.ok(getShare(from + 3) >= 0.9, `${themeName} f${from + 3}`);
    });
  });
});

/** Fails when a box ever moves left or down again. */
function _assertNeverTurnsBack({
  boxes,
  where,
}: Readonly<{ boxes: Box[]; where: string }>): void {
  boxes.slice(1).forEach((box, step) => {
    assert.ok(box.left >= boxes[step].left - 1e-6, where);
    assert.ok(box.top <= boxes[step].top + 1e-6, where);
  });
}

/** How far it is from one box or word to another. */
function _getDistance({ from, to }: Readonly<{ from: Box; to: Box }>): number {
  return Math.hypot(to.left - from.left, to.top - from.top);
}

test("a value never turns back and ends its way in its own cell", () => {
  timingThemes.forEach((themeName) => {
    (["default", "threeByThree"] as const).forEach((name) => {
      const input: Input = TABLE_INPUTS[name];
      getTurns(input).forEach(({ from, last }, index) => {
        const markups = getQuarterFrames({ from, to: last - 0.25 }).map(
          (frame) => {
            return draw({ input, frame, themeName });
          },
        );
        const steps = markups.map(getTravelers);
        const lastStep = getGroupMarkup({
          markup: markups.at(-1)!,
          mark: "data-travelers",
        })!;
        const table = draw({ input, frame: last, themeName });
        const cells = getBoxesByMark({
          markup: table,
          mark: "data-output-cell",
        });
        input.fields.forEach(({ id }) => {
          const key = `${input.blocks[index].id}:${id}`;
          const where = `${themeName} ${name} ${key}`;
          const boxes = steps.map((step) => {
            return step.get(key)!;
          });
          _assertNeverTurnsBack({ boxes, where });
          const [before, end] = boxes.slice(-2);
          const [landed] = getWordsInBox({
            markup: table,
            box: cells.get(key)!,
          });
          const [arriving] = getWordsInBox({ markup: lastStep, box: end });
          assert.equal(landed.label, arriving.label, where);
          const rest = _getDistance({ from: arriving, to: landed });
          const longest = 1.5 * _getDistance({ from: before, to: end }) + 1;
          assert.ok(rest <= longest, `${where} jumps ${rest}`);
        });
      });
    });
  });
});

test("words that are too wide to travel light up both ends in turn", () => {
  const input: Input = TABLE_INPUTS.denseMissing;
  const order = input.blocks.flatMap(({ id }) => {
    return input.fields.map((field) => {
      return `${id}:${field.id}`;
    });
  });
  FEW_THEMES.forEach((themeName) => {
    const seen = getQuarterFrames({ from: 54, to: 101 }).flatMap((frame) => {
      const markup = draw({ input, frame, themeName });
      const where = `${themeName} f${frame}`;
      const [travelers, sources, cells] = [
        "data-traveling-value",
        "data-lit-source",
        "data-lit-cell",
      ].map((mark) => {
        return getMarkValues({ markup, mark });
      });
      assert.deepEqual(travelers, [], where);
      assert.deepEqual(sources, cells, where);
      assert.equal(cells.length, frame >= 56 && frame < 100 ? 1 : 0, where);
      return cells;
    });
    assert.deepEqual([...new Set(seen)], order, themeName);
    getTurns(input).forEach(({ from, last }, index) => {
      const early = getCellTexts(
        draw({ input, frame: from - 0.25, themeName }),
      );
      const full = getCellTexts(draw({ input, frame: last, themeName }));
      order.forEach((key, place) => {
        const blockIndex = Math.floor(place / input.fields.length);
        assert.equal(early[key] !== "", blockIndex < index, `${key} early`);
        assert.equal(full[key] !== "", blockIndex <= index, `${key} full`);
      });
    });
  });
});

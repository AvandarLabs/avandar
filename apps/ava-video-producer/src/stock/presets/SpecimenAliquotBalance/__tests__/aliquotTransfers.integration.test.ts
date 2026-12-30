import assert from "node:assert/strict";
import test from "node:test";
import { prop } from "@avandar/utils";
import { getAliquotAnimation } from "../getAliquotAnimation";
import {
  ALIQUOT_INPUTS,
  aliquotStage,
  getFigureFromMarkup,
  getFillsFromMarkup,
  TIMING_THEMES,
  WINDOWS,
} from "./aliquotStage";
import type { Input } from "../SpecimenAliquotBalance.schema";

const { draw, getMotion } = aliquotStage;

/** The figure and the level of every tube, the parent first. */
type TubeReading = { figures: string[]; levels: number[] };

function _getSum(values: readonly number[]): number {
  return values.reduce((sum, value) => {
    return sum + value;
  }, 0);
}

function _getTenths(figure: string): number {
  assert.match(figure, /^\d+\.\d$/, "A figure in tenths, never below 0");
  return Math.round(Number(figure) * 10);
}

function _getPaintedReading({
  frame,
  input,
}: Readonly<{ frame: number; input: Input }>): TubeReading {
  const markup = draw({ frame, input });
  const levels = getFillsFromMarkup(markup);
  const figures = [input.parent, ...input.aliquots].map(({ id }) => {
    return getFigureFromMarkup(markup, `data-tube-volume="${id}"`);
  });
  const [remainder, ...children] = figures.map(_getTenths);
  assert.deepEqual(
    ["transferred", "remainder"].map((field) => {
      return _getTenths(
        getFigureFromMarkup(markup, `data-ledger-value="${field}"`),
      );
    }),
    [_getSum(children), remainder],
    `ledger f${frame}`,
  );
  return { figures, levels };
}

/** Readings of consecutive frames in which one child at most gains. */
function _assertBalanced({
  readings,
  input,
  name,
}: Readonly<{
  readings: readonly TubeReading[];
  input: Input;
  name: string;
}>): void {
  readings.forEach(({ levels, figures }, index) => {
    const where = `${name} reading ${index}`;
    const { volume } = input.parent;
    assert.ok(Math.abs(_getSum(levels) - volume) < 1e-6, where);
    const before = readings[Math.max(0, index - 1)].levels;
    const [parentChange, ...changes] = levels.map((level, tube) => {
      return level - before[tube];
    });
    assert.ok(parentChange <= 1e-9, `${where}: the parent only falls`);
    assert.ok(Math.min(...changes) >= -1e-9, `${where}: no child falls`);
    const numRising = changes.filter((change) => {
      return change > 1e-9;
    }).length;
    assert.ok(numRising <= 1, `${where}: one child at a time`);
    assert.equal(_getSum(figures.map(_getTenths)), volume * 10, where);
  });
}

test("each child has settled at the end of its window and starts at the next", () => {
  const getLevels = (options: Readonly<{ frame: number; input: Input }>) => {
    return getFillsFromMarkup(draw(options));
  };
  const { default: pair, noRemainder } = ALIQUOT_INPUTS;
  assert.deepEqual(getLevels({ frame: 34, input: pair }), [6, 0, 0]);
  assert.deepEqual(getLevels({ frame: 58, input: pair }), [4, 2, 0]);
  assert.deepEqual(getLevels({ frame: 59, input: pair }), [4, 2, 0]);
  assert.deepEqual(getLevels({ frame: 84, input: pair }), [1, 2, 3]);
  assert.deepEqual(getLevels({ frame: 150, input: noRemainder }), [0, 2, 4]);
  assert.deepEqual(_getPaintedReading({ frame: 58, input: pair }).figures, [
    "4.0",
    "2.0",
    "0.0",
  ]);
  assert.deepEqual(_getPaintedReading({ frame: 85, input: pair }).figures, [
    "1.0",
    "2.0",
    "3.0",
  ]);
  Object.values(ALIQUOT_INPUTS).forEach((input) => {
    WINDOWS[input.aliquots.length]?.forEach(([start, end], active) => {
      TIMING_THEMES.forEach((name) => {
        const motion = getMotion(name);
        const getValues = (frame: number) => {
          return getAliquotAnimation({ input, frame, motion }).aliquots.map(
            prop("value"),
          );
        };
        const settled = input.aliquots.map(({ volume }, index) => {
          return index <= active ? volume : 0;
        });
        assert.deepEqual(getValues(end), settled, `${name} f${end}`);
        assert.equal(getValues(start)[active], 0, `${name} f${start}`);
        assert.ok(getValues(start + 1)[active] > 0, `${name} f${start + 1}`);
      });
    });
  });
});

test("at most one child rises, and raw levels and tenths both add up", () => {
  Object.entries(ALIQUOT_INPUTS).forEach(([name, input]) => {
    const readings = Array.from({ length: 80 }, (_, index) => {
      return _getPaintedReading({ frame: index + 30, input });
    });
    _assertBalanced({ readings, input, name });
  });
});

test("no theme's timing makes two children rise or a level run back", () => {
  TIMING_THEMES.forEach((name) => {
    const motion = getMotion(name);
    [ALIQUOT_INPUTS.default, ALIQUOT_INPUTS.fourChildren].forEach((input) => {
      const readings = Array.from({ length: 72 * 4 }, (_, index) => {
        const { aliquots, remainder } = getAliquotAnimation({
          input,
          motion,
          frame: 33 + index / 4,
        });
        const tubes = [remainder, ...aliquots];
        return {
          levels: tubes.map(prop("value")),
          figures: tubes.map(prop("text")),
        };
      });
      _assertBalanced({ readings, input, name });
    });
  });
});

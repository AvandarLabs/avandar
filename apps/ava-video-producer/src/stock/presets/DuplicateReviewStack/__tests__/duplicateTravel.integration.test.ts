/** Cards go straight to their places and never leave the picture. */
import assert from "node:assert/strict";
import test from "node:test";
import { isDeepStrictEqual } from "node:util";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import {
  INPUT_NAMES,
  INPUTS,
  MOTION_THEMES,
  PAIRS,
  readPlaces,
  STACKS,
  type InputName,
} from "./duplicateStage";

const NAMES: readonly InputName[] = [
  "stacks of three",
  "pairs of three",
  "pairs with an open group",
];

/** Whether a side goes from its start to its end without turning back. */
function _isStraight(values: readonly number[]): boolean {
  const way = Math.sign(values[values.length - 1] - values[0]);
  return values.slice(1).every((value, index) => {
    const step = value - values[index];
    return way === 0 ? Math.abs(step) < 1e-9 : step * way >= -1e-9;
  });
}

MOTION_THEMES.forEach((themeName) => {
  test(`cards go straight to their places under ${themeName}`, () => {
    NAMES.forEach((name) => {
      // The records line up first and close in or spread out afterwards.
      [
        { from: 12, to: 70.75 },
        { from: 71, to: 118 },
      ].forEach(({ from, to }) => {
        const frames = getQuarterFrames({ from, to: Math.floor(to) });
        const places = frames.map((frame) => {
          return readPlaces({ name, frame, themeName });
        });
        [...places[0].keys()].forEach((id) => {
          (["left", "top", "right", "bottom"] as const).forEach((side) => {
            const values = places.map((boxes) => {
              return boxes.get(id)![side];
            });
            const way = `${name} ${id} ${side} from f${from}`;
            assert.ok(_isStraight(values), way);
            assert.ok(Math.min(...values) >= 0, way);
            assert.ok(Math.max(...values) <= 960, way);
          });
        });
      });
    });
  });
});

test("no card leaves its place before f71", () => {
  INPUT_NAMES.forEach((name) => {
    const compared = [...readPlaces({ name, frame: 42 })];
    [55, 70.75, 71].forEach((frame) => {
      const now = readPlaces({ name, frame });
      compared.forEach(([id, box]) => {
        assert.deepEqual(now.get(id), box, `${name} f${frame}`);
      });
    });
    const started = new Map(readPlaces({ name, frame: 72 }));
    const isWaiting = STACKS.includes(name) && !_hasOutcome(name);
    assert.equal(
      isDeepStrictEqual(started, new Map(compared)),
      isWaiting,
      name,
    );
  });
});

/** Whether any group of an input has a retained record. */
function _hasOutcome(name: InputName): boolean {
  return INPUTS[name].groups.some(({ retainedId }) => {
    return retainedId !== null;
  });
}

test("the cards of a pair reflow into one level row from f71 to f105", () => {
  PAIRS.forEach((name) => {
    const [before, halfway, after, held] = [70, 80, 105, 150].map((frame) => {
      return readPlaces({ name, frame });
    });
    assert.deepEqual([...after], [...held], name);
    INPUTS[name].groups.forEach(({ records }) => {
      const [first, ...others] = records.map(({ id }) => {
        return {
          from: before.get(id)!,
          by: halfway.get(id)!,
          to: after.get(id)!,
        };
      });
      assert.deepEqual(first.from, first.to, name);
      others.forEach(({ from, by, to }, index) => {
        // Each one comes down a clearly visible way into the first one's row.
        assert.ok(to.top - from.top >= 20, `${name}: ${from.top}`);
        assert.ok(by.top > from.top && by.top < to.top, name);
        assert.equal(to.top, first.to.top, name);
        assert.equal(to.left, first.to.left + 300 * (index + 1), name);
      });
    });
  });
});

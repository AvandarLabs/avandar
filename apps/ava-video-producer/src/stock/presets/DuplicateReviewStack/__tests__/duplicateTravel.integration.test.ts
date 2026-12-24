/** Cards go straight to their places and never leave the picture. */
import assert from "node:assert/strict";
import test from "node:test";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import { MOTION_THEMES, readPlaces, type InputName } from "./duplicateStage";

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

test("no card closes in before f71, and only a stack does", () => {
  NAMES.forEach((name) => {
    const compared = [...readPlaces({ name, frame: 42 })];
    [55, 70.75, 71, ...(name === "stacks of three" ? [] : [88, 150])].forEach(
      (frame) => {
        const now = readPlaces({ name, frame });
        compared.forEach(([id, box]) => {
          assert.deepEqual(now.get(id), box, `${name} f${frame}`);
        });
      },
    );
    if (name === "stacks of three") {
      const now = new Map(readPlaces({ name, frame: 72 }));
      assert.notDeepEqual(now, new Map(compared));
    }
  });
});

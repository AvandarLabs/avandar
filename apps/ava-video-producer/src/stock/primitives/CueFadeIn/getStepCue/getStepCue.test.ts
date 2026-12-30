import assert from "node:assert/strict";
import test from "node:test";
import { getStepCue } from "./getStepCue";

/** The cues of all parts that answer between two frames. */
function _getCues({
  numSteps,
  stagger,
}: Readonly<{ numSteps: number; stagger: number }>): number[] {
  return Array.from({ length: numSteps }, (_, index) => {
    return getStepCue({
      cue: 10,
      end: 30,
      needed: 8,
      index,
      numSteps,
      stagger,
    });
  });
}

test("parts answer one after the other as the theme spreads them", () => {
  assert.deepEqual(_getCues({ numSteps: 3, stagger: 2 }), [10, 12, 14]);
});

test("a wide spread still leaves the last part the time it needs", () => {
  assert.deepEqual(_getCues({ numSteps: 4, stagger: 50 }), [10, 14, 18, 22]);
});

test("a part alone answers on the cue, even without any time to spare", () => {
  const step = { cue: 10, end: 18, needed: 8, index: 0, numSteps: 1 };
  assert.equal(getStepCue({ ...step, stagger: 5 }), 10);
});

test("a part alone, or a theme without a stagger, answers on the cue", () => {
  assert.deepEqual(_getCues({ numSteps: 1, stagger: 5 }), [10]);
  assert.deepEqual(
    _getCues({ numSteps: 3, stagger: Number.NaN }),
    [10, 10, 10],
  );
});

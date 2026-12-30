import assert from "node:assert/strict";
import test from "node:test";
import { Easing } from "remotion";
import { getSignalLength } from "./getSignalLength";

const WAY = { at: 294, by: 310, total: 500, least: 16 };
const EASINGS = {
  even: (progress: number) => {
    return progress;
  },
  anticipating: Easing.bezier(0.25, -1, 0.75, 2),
  late: Easing.bezier(0.9, 0, 1, 0.1),
};

/** Quarter frames from before the line's cue to after its arrival. */
const FRAMES = Array.from({ length: 81 }, (_, index) => {
  return 292 + index / 4;
});

Object.entries(EASINGS).forEach(([name, easing]) => {
  test(`a line answers its cue and arrives on its frame on the ${name} curve`, () => {
    const read = (frame: number) => {
      return getSignalLength({ ...WAY, frame, easing });
    };
    assert.equal(read(293.75), 0);
    assert.equal(read(294), WAY.least);
    assert.ok(read(309.75) < WAY.total);
    assert.equal(read(310), WAY.total);
    assert.equal(read(400), WAY.total);
  });

  test(`a line never gets shorter on the ${name} curve`, () => {
    const lengths = FRAMES.map((frame) => {
      return getSignalLength({ ...WAY, frame, easing });
    });
    lengths.slice(1).forEach((length, index) => {
      assert.ok(length >= lengths[index], `at frame ${FRAMES[index + 1]}`);
      assert.ok(length <= WAY.total);
    });
  });
});

test("a line shorter than its arrowhead is whole at once", () => {
  const way = { ...WAY, total: 10, easing: EASINGS.even };
  assert.equal(getSignalLength({ ...way, frame: 293 }), 0);
  assert.equal(getSignalLength({ ...way, frame: 294 }), 10);
});

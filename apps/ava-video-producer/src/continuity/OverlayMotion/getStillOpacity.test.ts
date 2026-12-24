import assert from "node:assert/strict";
import test from "node:test";
import { Motion } from "../../motion";
import { getStillOpacity } from "./getStillOpacity";

const CUE = { at: 172, until: 208, entry: 10, exit: 7 };

const CURVES = {
  classic: [0.16, 1, 0.3, 1],
  overshooting: [0.34, 1.56, 0.64, 1],
  reversing: [0.25, 2, 0.75, -1],
  anticipating: [0.25, -1, 0.75, 2],
  late: [0.25, 0, 0.75, 0],
} as const;

Object.entries(CURVES).forEach(([name, [x1, y1, x2, y2]]) => {
  const easing = Motion.bezier({ x1, y1, x2, y2 });
  const read = (frame: number) => {
    return getStillOpacity({ ...CUE, frame, easing });
  };

  test(`a still picture fades between its own frames on the ${name} curve`, () => {
    assert.equal(read(171.75), 0);
    // An even fade over eleven steps shows this much on its first frame.
    assert.ok(read(172) >= 1 / 11 - 1e-9);
    assert.ok(read(181) < 1);
    [182, 190, 200].forEach((frame) => {
      assert.equal(read(frame), 1);
    });
    assert.ok(read(201) < 1);
    assert.ok(read(207) > 0);
    assert.equal(read(208), 0);
  });

  test(`neither fade turns back on the ${name} curve`, () => {
    Array.from({ length: 144 }, (_, step) => {
      return 172 + step / 4;
    }).forEach((frame) => {
      const change = read(frame + 0.25) - read(frame);
      assert.ok(frame < 190 ? change >= -1e-9 : change <= 1e-9, `f${frame}`);
    });
  });
});

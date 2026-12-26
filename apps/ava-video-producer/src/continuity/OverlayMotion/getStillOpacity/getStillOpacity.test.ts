import assert from "node:assert/strict";
import test from "node:test";
import { getStillOpacity } from "./getStillOpacity";

const CUE = { at: 172, until: 208, entry: 10, exit: 7 };

function _read(frame: number): number {
  return getStillOpacity({ ...CUE, frame });
}

test("a still picture is partly there only on the frames of its fades", () => {
  assert.equal(_read(171.75), 0);
  assert.ok(_read(172) > 0);
  assert.ok(_read(181) < 1);
  [182, 190, 200].forEach((frame) => {
    assert.equal(_read(frame), 1);
  });
  assert.ok(_read(201) < 1);
  assert.ok(_read(207) > 0);
  assert.equal(_read(208), 0);
  assert.equal(_read(220), 0);
});

test("both fades move by the same amount on every frame", () => {
  const getSteps = ({ from, to }: Readonly<{ from: number; to: number }>) => {
    return Array.from({ length: to - from }, (_, index) => {
      return _read(from + index + 1) - _read(from + index);
    });
  };
  const fades = [
    { steps: getSteps({ from: 171, to: 182 }), expected: 1 / 11 },
    { steps: getSteps({ from: 200, to: 208 }), expected: -1 / 8 },
  ];
  fades.forEach(({ steps, expected }) => {
    steps.forEach((step) => {
      assert.ok(Math.abs(step - expected) < 1e-9, `${step}`);
    });
  });
});

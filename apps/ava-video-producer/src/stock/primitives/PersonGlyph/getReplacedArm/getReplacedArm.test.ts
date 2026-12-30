import assert from "node:assert/strict";
import test from "node:test";
import { getReplacedArm } from "./getReplacedArm";

/** The arm left out on a person twice the glyph's size, at 100 200. */
function _getArm({
  side,
  hands,
}: Readonly<{ side: "left" | "right"; hands: number[][] }>) {
  const joints = [[0, 0], ...hands].map(([x, y]) => {
    return { x: 100 + 2 * x, y: 200 + 2 * y };
  });
  return getReplacedArm({ joints, size: 96, side });
}

test("an arm that shows takes the place of the resting one", () => {
  [
    [[60, 20]],
    [[60, -40]],
    // Up beside the head, and under the body with the elbow out.
    [
      [10, -4],
      [10, -60],
    ],
    [
      [16, 21],
      [0, 60],
    ],
  ].forEach((hands) => {
    assert.equal(_getArm({ side: "right", hands }), "right");
    const mirrored = hands.map(([x, y]) => {
      return [-x, y];
    });
    assert.equal(_getArm({ side: "left", hands: mirrored }), "left");
  });
});

test("both arms rest while the body hides the painted one", () => {
  [[[0, 28]], [[3, 28]], [[1, 2]], [[-2, -14]]].forEach((hands) => {
    assert.equal(_getArm({ side: "right", hands }), undefined);
  });
});

test("an arm that lies on the other one takes the place of that one", () => {
  assert.equal(_getArm({ side: "left", hands: [[30, 16]] }), "right");
  assert.equal(_getArm({ side: "left", hands: [[8, 3]] }), "right");
  assert.equal(_getArm({ side: "right", hands: [[30, 16]] }), "right");
  assert.equal(_getArm({ side: "left", hands: [[30, 0]] }), "left");
});

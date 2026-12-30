import assert from "node:assert/strict";
import test from "node:test";
import { getArmPathFromShoulder } from "./getArmPathFromShoulder";

const SHOULDER = { x: 100, y: 200 };
const ARM = { shoulder: SHOULDER, size: 48 };

function _getCorners(path: string): number[][] {
  return [...path.matchAll(/[ML]([^ ]+) ([^ ML]+)/g)].map(([, x, y]) => {
    return [Number(x), Number(y)];
  });
}

test("an arm that leaves the body by itself is straight", () => {
  [
    { side: "right", hand: { x: 140, y: 230 } },
    { side: "left", hand: { x: 40, y: 200 } },
    { side: "right", hand: { x: 100, y: 120 } },
  ].forEach(({ side, hand }) => {
    const path = getArmPathFromShoulder({
      ...ARM,
      hand,
      side: side as "left" | "right",
    });
    assert.equal(path, `M100 200 L${hand.x} ${hand.y}`);
  });
});

test("an arm down the body has its elbow out on its own side", () => {
  const hand = { x: 100, y: 300 };
  const right = _getCorners(
    getArmPathFromShoulder({ ...ARM, hand, side: "right" }),
  );
  const left = _getCorners(
    getArmPathFromShoulder({ ...ARM, hand, side: "left" }),
  );
  const [, [elbowX, elbowY]] = right;
  assert.deepEqual(right, [
    [100, 200],
    [elbowX, elbowY],
    [100, 300],
  ]);
  assert.deepEqual(left[1], [200 - elbowX, elbowY]);
  // Clear of the feet, which are 7 out and 25 down.
  assert.ok(elbowX - 100 >= 12 && elbowY - 200 < 25);
});

test("the elbow of a larger person is out in proportion", () => {
  const hand = { x: 100, y: 500 };
  const [small, large] = [48, 96].map((size) => {
    const path = getArmPathFromShoulder({ ...ARM, size, hand, side: "right" });
    return _getCorners(path)[1];
  });
  assert.ok(Math.abs(large[0] - 100 - 2 * (small[0] - 100)) < 1e-9);
  assert.ok(Math.abs(large[1] - 200 - 2 * (small[1] - 200)) < 1e-9);
});

test("an arm starts to bend without a jump or a hook at the hand", () => {
  const steepest = Array.from({ length: 400 }, (_, step) => {
    return { x: 140 - step * 0.1, y: 240 };
  }).filter((hand) => {
    const path = getArmPathFromShoulder({ ...ARM, hand, side: "right" });
    return _getCorners(path).length === 3;
  });
  const [hand] = steepest;
  const [, [elbowX, elbowY]] = _getCorners(
    getArmPathFromShoulder({ ...ARM, hand, side: "right" }),
  );
  const share = (elbowY - 200) / (hand.y - 200);
  assert.ok(share > 0.3 && share < 0.8);
  assert.ok(Math.abs(elbowX - 100 - share * (hand.x - 100)) < 0.2);
});

test("the elbow moves without a jump while the hand moves", () => {
  // Down the body, across it, and nearly out to the arm's own side.
  const elbows = Array.from({ length: 401 }, (_, step) => {
    const hand = { x: 60 + step * 0.25, y: 201 + step * 0.4 };
    const path = getArmPathFromShoulder({ ...ARM, hand, side: "right" });
    return _getCorners(path)[1];
  });
  elbows.slice(1).forEach(([x, y], index) => {
    const [previousX, previousY] = elbows[index];
    const moved = Math.hypot(x - previousX, y - previousY);
    assert.ok(moved < 1, `elbow moved ${moved} at step ${index + 1}`);
  });
});

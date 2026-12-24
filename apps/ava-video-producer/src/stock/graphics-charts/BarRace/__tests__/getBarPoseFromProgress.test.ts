import assert from "node:assert/strict";
import test from "node:test";
import { barRaceDefaultInput } from "../../../presets/BarRace/BarRace.fixtures";
import { getBarPoseFromProgress } from "../getBarPoseFromProgress";

type Bar = (typeof barRaceDefaultInput)["bars"][number];

const [ALPHA, BETA, GAMMA, DELTA] = barRaceDefaultInput.bars;

function _getRank({ t, bar }: Readonly<{ t: number; bar: Bar }>): number {
  return (getBarPoseFromProgress({ bar, t, enter: 1 }).y - 175) / 77;
}

function _assertNear({
  actual,
  expected,
}: Readonly<{ actual: number; expected: number }>): void {
  assert.ok(Math.abs(actual - expected) < 1e-9, `${actual}, ${expected}`);
}

test("Alpha passes Beta in value before it passes it in rank", () => {
  const getValue = (bar: typeof ALPHA): number => {
    return getBarPoseFromProgress({ bar, t: 0.65, enter: 1 }).value;
  };
  _assertNear({ actual: getValue(ALPHA), expected: 70.6 });
  _assertNear({ actual: getValue(BETA), expected: 70.6 });
  assert.equal(_getRank({ t: 0.5, bar: ALPHA }), 1);
  assert.equal(_getRank({ t: 0.5, bar: BETA }), 0.5);
  _assertNear({
    actual: _getRank({ t: 2 / 3, bar: ALPHA }),
    expected: _getRank({ t: 2 / 3, bar: BETA }),
  });
});

test("Gamma passes Delta in the same moment", () => {
  const getLead = (t: number): number => {
    return _getRank({ t, bar: DELTA }) - _getRank({ t, bar: GAMMA });
  };
  _assertNear({ actual: getLead(2 / 3), expected: 0 });
  assert.ok(getLead(0.6) < 0);
  assert.ok(getLead(0.7) > 0);
});

test("a bar's length grows with the entrance and its row does not move", () => {
  const poses = [0, 0.5, 1].map((enter) => {
    return getBarPoseFromProgress({ bar: ALPHA, t: 0, enter });
  });
  assert.deepEqual(poses, [
    { value: 0, y: 329 },
    { value: 21, y: 329 },
    { value: 42, y: 329 },
  ]);
});

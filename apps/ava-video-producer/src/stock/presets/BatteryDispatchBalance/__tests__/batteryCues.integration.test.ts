/** Charging, the press, the dispatch and the account follow each other. */
import assert from "node:assert/strict";
import test from "node:test";
import { drawBattery, getQuarterFrames } from "./batteryStage";
import { readBatteryFrame, type BatteryFrame } from "./readBatteryFrame";

function _read(frame: number): BatteryFrame {
  return readBatteryFrame(drawBattery({ frame }));
}

function _isOnButton({ hand, button }: Readonly<BatteryFrame>): boolean {
  return hand.x === button.x && hand.y === button.y;
}

test("charging starts at f36 and has stored 9 of 12 kWh by f64", () => {
  assert.deepEqual(_read(35).activeLegs, []);
  assert.deepEqual(_read(36).activeLegs, ["charge", "chargeLoss"]);
  assert.equal(_read(35).fillHeight, 0);
  assert.equal(_read(64).fillHeight, (150 * 9) / 12);
});

test("the charge comes to rest before the hand sets off", () => {
  getQuarterFrames({ from: 65, to: 74 }).forEach((frame) => {
    const { activeLegs, hand } = _read(frame);
    assert.deepEqual(activeLegs, [], `f${frame}`);
    assert.deepEqual(hand, _read(0).hand, `f${frame}`);
  });
});

test("the hand is on the button at f82 and not before", () => {
  assert.equal(_isOnButton(_read(81.75)), false);
  assert.equal(_isOnButton(_read(82)), true);
});

test("nothing leaves the battery before f83", () => {
  getQuarterFrames({ from: 64, to: 82.75 }).forEach((frame) => {
    const { activeLegs, fillHeight } = _read(frame);
    assert.deepEqual(activeLegs.filter(_isDispatchLeg), [], `f${frame}`);
    assert.equal(fillHeight, (150 * 9) / 12, `f${frame}`);
  });
  assert.deepEqual(_read(83).activeLegs, ["delivery", "dischargeLoss"]);
  assert.ok(_read(83).fillHeight < (150 * 9) / 12);
});

function _isDispatchLeg(leg: string): boolean {
  return leg === "delivery" || leg === "dischargeLoss";
}

test("the battery has given everything by f112 and no stroke is active from f113", () => {
  assert.equal(_read(112).fillHeight, 0);
  assert.ok(_read(111.75).fillHeight > 0);
  [113, 120, 150, 167, 179].forEach((frame) => {
    assert.deepEqual(_read(frame).activeLegs, [], `f${frame}`);
  });
});

test("a finished route stays on screen, quieter than it was", () => {
  const { legInk } = _read(150);
  Object.entries(legInk).forEach(([leg, shapes]) => {
    assert.ok(shapes.length > 0, `${leg} is gone`);
    assert.ok(
      shapes.every(({ markers }) => {
        return "data-route-track" in markers;
      }),
      `${leg} is as bright as before`,
    );
  });
});

test("one window is active while energy moves and never two", () => {
  const expected = [
    { from: 0, to: 64.75, charge: "active", dispatch: "waiting" },
    { from: 65, to: 82.75, charge: "done", dispatch: "waiting" },
    { from: 83, to: 112.75, charge: "done", dispatch: "active" },
    { from: 113, to: 179, charge: "done", dispatch: "done" },
  ];
  expected.forEach(({ from, to, charge, dispatch }) => {
    getQuarterFrames({ from, to }).forEach((frame) => {
      assert.deepEqual(
        _read(frame).windows,
        [
          { name: "charge", state: charge },
          { name: "dispatch", state: dispatch },
        ],
        `f${frame}`,
      );
    });
  });
});

test("the whole account is written at f113 and not a frame before", () => {
  [0, 14, 64, 100, 112, 112.25, 112.75].forEach((frame) => {
    assert.equal(_read(frame).equation, "", `f${frame}`);
  });
  [113, 150, 179].forEach((frame) => {
    assert.equal(_read(frame).equation, "0 + 10 = 0 + 8 + 1 + 1", `f${frame}`);
  });
});

test("the two stored amounts are told apart as Initial and Final", () => {
  const { texts } = _read(150);
  const [initial, final] = ["Initial", "Final"].map((qualifier) => {
    const drawn = texts.filter(({ label }) => {
      return label === qualifier;
    });
    assert.equal(drawn.length, 1, qualifier);
    return drawn[0];
  });
  const stored = texts.filter(({ label }) => {
    return label === "Stored energy";
  });
  assert.deepEqual(
    stored.map(({ left }) => {
      return left;
    }),
    [initial.left, final.left],
  );
  stored.forEach((label, index) => {
    assert.ok([initial, final][index].bottom <= label.top);
  });
});

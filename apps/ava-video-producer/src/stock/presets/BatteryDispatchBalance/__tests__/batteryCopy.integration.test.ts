/** What the contract publishes about the cycle is what a viewer sees. */
import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import { batteryDispatchBalanceContract as contract } from "../BatteryDispatchBalance.contract";
import { drawBattery, INPUT_NAMES } from "./batteryStage";
import { readBatteryFrame, type BatteryFrame } from "./readBatteryFrame";

function _read(frame: number): BatteryFrame {
  return readBatteryFrame(drawBattery({ frame }));
}

/** What moves in the picture. The hand moves without any energy. */
function _getMotion(frame: number): string {
  const { activeLegs, hand } = _read(frame);
  const isReaching = hand.x !== _read(frame - 0.5).hand.x;
  return isReaching ? "hand" : activeLegs.join(" ");
}

test("the published fixed words are the ones above the stored amounts", () => {
  const { initial, final } = contract.displayCopy;
  INPUT_NAMES.forEach((inputName) => {
    const { texts } = readBatteryFrame(drawBattery({ frame: 150, inputName }));
    [initial, final].forEach(({ message }) => {
      assert.equal(
        texts.filter(propEq("label", message)).length,
        1,
        `${inputName}: ${message}`,
      );
    });
  });
});

test("every beat describes what moves between its frames", () => {
  const beats = contract.metadata.motionBeats;
  assert.deepEqual(
    beats.map(({ startFrame, endFrame }) => {
      return [startFrame, endFrame];
    }),
    [
      [0, 35],
      [36, 64],
      [65, 82],
      [83, 112],
      [113, 179],
    ],
  );
  const moves = beats.map(({ startFrame, endFrame }) => {
    return new Set(
      Array.from({ length: endFrame - startFrame + 1 }, (_, index) => {
        return _getMotion(startFrame + index);
      }).filter((move) => {
        return move !== "";
      }),
    );
  });
  assert.deepEqual(
    moves.map((move) => {
      return [...move];
    }),
    [[], ["charge chargeLoss"], ["hand"], ["delivery dischargeLoss"], []],
  );
});

test("texts that fit keep their own size", () => {
  const { texts } = _read(150);
  const getSize = (label: string): number | undefined => {
    return texts.find(propEq("label", label))?.fontSize;
  };
  assert.deepEqual(
    ["Energy operator", "Stored energy", "Initial", "10", "="].map(getSize),
    [12, 12, 14, 20, 16],
  );
});

test("an amount too long for its column gets smaller and stays on one line", () => {
  const { texts } = readBatteryFrame(
    drawBattery({ frame: 150, inputName: "long-amounts" }),
  );
  const amounts = texts.filter(({ label }) => {
    return /^\d+\.\d+$/.test(label);
  });
  assert.equal(amounts.length, 7);
  amounts.forEach(({ label, fontSize, lines }) => {
    assert.deepEqual([fontSize, lines.length], [12, 1], label);
  });
});

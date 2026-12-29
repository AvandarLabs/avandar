/** What the contract publishes about the cycle is what a viewer sees. */
import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import { batteryDispatchBalanceContract as contract } from "../BatteryDispatchBalance.contract";
import { drawBattery, INPUT_NAMES, type InputName } from "./batteryStage";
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

const LABELS = [
  "Fictional midday window",
  "Energy operator",
  "Charging supply",
  "Usable capacity",
  "kWh",
  "Stored energy",
  "Fictional cycle; no emissions claim",
];

/** Sizes the texts of one settled frame are set in. */
function _getSizes({
  themeName,
  labels,
  inputName,
}: Readonly<{
  themeName: string;
  labels: readonly string[];
  inputName?: InputName;
}>): Array<number | undefined> {
  const { texts } = readBatteryFrame(
    drawBattery({ frame: 150, themeName, inputName }),
  );
  return labels.map((label) => {
    return texts.find(propEq("label", label))?.fontSize;
  });
}

test("texts have the sizes of the theme's own type steps", () => {
  const labels = [...LABELS, "12", "Initial", "10", "="];
  // Wrapped text comes in fixed sizes. A step between two takes the smaller.
  Object.entries({
    classic: { label: 12, qualifier: 14, amount: 20, sign: 16 },
    "own-type-steps": { label: 14, qualifier: 16, amount: 24, sign: 17 },
  }).forEach(([themeName, { label, qualifier, amount, sign }]) => {
    const small = Array.from({ length: LABELS.length + 1 }, () => {
      return label;
    });
    assert.deepEqual(
      _getSizes({ themeName, labels }),
      [...small, qualifier, amount, sign],
      themeName,
    );
  });
});

test("texts that stand together share the largest size all of them fit", () => {
  const expected: Array<{
    themeName: string;
    labels: readonly string[];
    size: number;
  }> = [
    {
      themeName: "font-step-3xs-at-36",
      labels: ["Energy operator", "Execute dispatch schedule"],
      size: 20,
    },
    {
      themeName: "font-step-3xs-at-36",
      labels: ["Usable capacity", "12"],
      size: 24,
    },
    {
      themeName: "font-step-3xs-at-36",
      labels: ["Stored energy", "Discharging loss"],
      size: 16,
    },
    {
      themeName: "font-step-xs-at-36",
      labels: ["Initial", "Final"],
      size: 16,
    },
    { themeName: "font-step-2xl-at-36", labels: ["10", "8"], size: 32 },
  ];
  expected.forEach(({ themeName, labels, size }) => {
    assert.deepEqual(_getSizes({ themeName, labels }), [size, size], labels[0]);
  });
});

test("all amounts take the size at which the longest stays on one line", () => {
  const { texts } = readBatteryFrame(
    drawBattery({ frame: 150, inputName: "long-amounts" }),
  );
  const amounts = texts.filter(({ label, markers }) => {
    return "data-energy-equation" in markers && /^\d/.test(label);
  });
  assert.equal(amounts.length, 6);
  amounts.forEach(({ label, fontSize, lines }) => {
    assert.equal(lines.length, 1, label);
    assert.equal(fontSize, amounts[0].fontSize, label);
    assert.ok(fontSize >= 12 && fontSize < 20, label);
  });
});

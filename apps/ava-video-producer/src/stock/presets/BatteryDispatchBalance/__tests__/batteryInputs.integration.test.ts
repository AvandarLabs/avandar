/** Every accepted cycle shows its own amounts and no route it does not use. */
import assert from "node:assert/strict";
import test from "node:test";
import { drawBattery, INPUTS, type InputName } from "./batteryStage";
import { readBatteryFrame, type LegName } from "./readBatteryFrame";

type Expected = {
  /** The amount left at the end, as the equation writes it. */
  equation: string;
  finalFill: number;
  /** Legs seen at any time. A leg that is not named never paints. */
  legs: LegName[];
};

const CYCLES: Partial<Record<InputName, Expected>> = {
  default: {
    equation: "0 + 10 = 0 + 8 + 1 + 1",
    finalFill: 0,
    legs: ["charge", "chargeLoss", "delivery", "dischargeLoss"],
  },
  residual: {
    equation: "0 + 10 = 2 + 6 + 1 + 1",
    finalFill: (150 * 2) / 12,
    legs: ["charge", "chargeLoss", "delivery", "dischargeLoss"],
  },
  changed: {
    equation: "2 + 7 = 2.75 + 5 + 0.5 + 0.75",
    finalFill: (150 * 2.75) / 12,
    legs: ["charge", "chargeLoss", "delivery", "dischargeLoss"],
  },
  minimum: { equation: "0 + 0 = 0 + 0 + 0 + 0", finalFill: 0, legs: [] },
  "all-lost-hidden": {
    equation: "0 + 1 = 0 + 0 + 1 + 0",
    finalFill: 0,
    legs: ["charge"],
  },
  "all-lost-shown": {
    equation: "0 + 1 = 0 + 0 + 1 + 0",
    finalFill: 0,
    legs: ["charge", "chargeLoss"],
  },
  "prior-only": {
    equation: "3 + 0 = 0 + 2 + 0 + 1",
    finalFill: 0,
    legs: ["delivery", "dischargeLoss"],
  },
  "zero-delivery": {
    equation: "0 + 10 = 7 + 0 + 1 + 2",
    finalFill: (150 * 7) / 12,
    legs: ["charge", "chargeLoss", "dischargeLoss"],
  },
  "tiny-store": {
    equation: "1e-101 + 0 = 1e-101 + 0 + 0 + 0",
    finalFill: 150,
    legs: [],
  },
  "tiny-store-large-loss": {
    equation: "1e-14 + 1000 = 1e-14 + 0 + 1000 + 0",
    finalFill: 150,
    legs: ["charge", "chargeLoss"],
  },
  "fractional-drain": {
    equation: "0.1 + 0.2 = 0 + 0.1 + 0.1 + 0.1",
    finalFill: 0,
    legs: ["charge", "chargeLoss", "delivery", "dischargeLoss"],
  },
};

Object.entries(CYCLES).forEach(([name, { equation, finalFill, legs }]) => {
  const inputName = name as InputName;
  const read = (frame: number) => {
    return readBatteryFrame(drawBattery({ frame, inputName }));
  };

  test(`${name}: the equation and the fill agree at the end`, () => {
    [113, 150].forEach((frame) => {
      const drawn = read(frame);
      assert.equal(drawn.equation, equation, `f${frame}`);
      assert.ok(Math.abs(drawn.fillHeight - finalFill) < 1e-9, `f${frame}`);
    });
  });

  test(`${name}: only legs that carry energy ever paint`, () => {
    const seen = new Set<string>();
    [0, 20, 36, 50, 64, 74, 82, 83, 100, 112, 113, 150].forEach((frame) => {
      Object.entries(read(frame).legInk).forEach(([leg, shapes]) => {
        if (shapes.length > 0) {
          seen.add(leg);
        }
      });
    });
    assert.deepEqual([...seen].sort(), [...legs].sort());
  });
});

test("a battery that stores nothing stays empty while its supply is lost", () => {
  (["all-lost-hidden", "all-lost-shown"] as const).forEach((inputName) => {
    [36, 50, 64, 82, 100, 150].forEach((frame) => {
      const drawn = readBatteryFrame(drawBattery({ frame, inputName }));
      assert.equal(drawn.fillHeight, 0, `${inputName} f${frame}`);
    });
  });
});

test("energy stored before the cycle leaves only after the press", () => {
  const read = (frame: number) => {
    return readBatteryFrame(drawBattery({ frame, inputName: "prior-only" }));
  };
  [0, 36, 64, 82].forEach((frame) => {
    assert.equal(read(frame).fillHeight, (150 * 3) / 12, `f${frame}`);
    assert.deepEqual(read(frame).activeLegs, [], `f${frame}`);
  });
  assert.deepEqual(read(83).activeLegs, ["delivery", "dischargeLoss"]);
});

test("a loss without a delivery starts at the battery itself", () => {
  (["zero-delivery", "zero-delivery-vertical"] as const).forEach(
    (inputName) => {
      const { paint, legInk } = readBatteryFrame(
        drawBattery({ frame: 150, inputName }),
      );
      const { ink: casing } = paint.shapes.find(({ markers }) => {
        return "data-battery-casing" in markers;
      })!;
      assert.ok(casing, "the casing is not drawn");
      const [route] = legInk.dischargeLoss;
      const gap = Math.max(
        route.shape.left - casing.right,
        casing.left - route.shape.right,
        route.shape.top - casing.bottom,
        casing.top - route.shape.bottom,
      );
      assert.ok(gap <= 0, `${inputName}: ${gap} apart`);
    },
  );
});

test("the equation keeps its loss terms when their channels are hidden", () => {
  assert.equal(INPUTS["all-lost-hidden"].showLossChannels, false);
  const { equation } = readBatteryFrame(
    drawBattery({ frame: 150, inputName: "all-lost-hidden" }),
  );
  assert.match(equation, /\+ 1 \+ 0$/);
});

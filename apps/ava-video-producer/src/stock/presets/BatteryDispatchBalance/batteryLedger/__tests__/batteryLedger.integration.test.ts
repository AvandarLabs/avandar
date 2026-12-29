/** Stored, moved and lost energy add up on every frame, in every theme. */
import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import {
  getMotionFromThemeName,
  getQuarterFrames,
  INPUT_NAMES,
  INPUTS,
  THEME_NAMES,
  type InputName,
} from "../../__tests__/batteryStage";
import {
  FULL_HEIGHT,
  getBatteryLedgerFromFrame,
  type BatteryLedger,
  type BatteryLegKey,
} from "../getBatteryLedgerFromFrame";
import {
  getBatteryScheduleFromMotion,
  type BatterySchedule,
} from "../getBatteryScheduleFromMotion";
import { getEnergyBalanceFromInput } from "../getEnergyBalanceFromInput";
import type { VideoMotion } from "../../../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";

const EVERY_FRAME = getQuarterFrames({ from: 0, to: 179 });
const LOOP_FRAMES = 180;

const CLASSIC = getMotionFromThemeName("classic");

function _getMoved({
  ledger,
  key,
}: Readonly<{ ledger: BatteryLedger; key: BatteryLegKey }>): number {
  const leg = ledger.legs.find(propEq("key", key));
  return leg ? leg.amountKwh * leg.progress : 0;
}

/** Asserts that one input's energy adds up on every quarter frame. */
function _assertConserved({
  inputName,
  motion,
}: Readonly<{ inputName: InputName; motion: VideoMotion }>): void {
  const input = INPUTS[inputName];
  const { initialStoredKwh, capacityKwh } = input.battery;
  const tolerance = 1e-12 * Math.max(1, capacityKwh);
  EVERY_FRAME.forEach((frame) => {
    const ledger = getBatteryLedgerFromFrame({ frame, input, motion });
    const supplied = initialStoredKwh + _getMoved({ ledger, key: "charge" });
    const spent =
      _getMoved({ ledger, key: "chargeLoss" }) +
      _getMoved({ ledger, key: "delivery" }) +
      _getMoved({ ledger, key: "dischargeLoss" });
    const detail = `${inputName} f${frame}`;
    assert.ok(
      Math.abs(supplied - spent - ledger.storedKwh) <= tolerance,
      detail,
    );
    assert.ok(ledger.storedKwh >= 0, detail);
    assert.ok(ledger.fillHeight <= FULL_HEIGHT + 1e-9, detail);
    assert.equal(
      ledger.fillHeight,
      FULL_HEIGHT * (ledger.storedKwh / capacityKwh),
      detail,
    );
  });
}

/** Asserts what changes between two neighboring quarter frames. */
function _assertForward({
  before,
  after,
  frame,
  schedule: { reach, dispatch },
}: Readonly<{
  before: BatteryLedger;
  after: BatteryLedger;
  frame: number;
  schedule: BatterySchedule;
}>): void {
  assert.ok(after.reach >= before.reach, `hand f${frame}`);
  after.legs.forEach(({ key, progress, state }, position) => {
    const detail = `${key} f${frame}`;
    assert.ok(progress >= before.legs[position].progress, detail);
    assert.ok(progress <= 1, detail);
    assert.equal(
      state === "waiting",
      frame < dispatch.from + 1 && position > 1,
      detail,
    );
    assert.ok(state !== "waiting" || progress === 0, detail);
    assert.ok(state !== "done" || progress === 1, detail);
  });
  assert.equal(after.isPressed, frame >= reach.to, `press f${frame}`);
  assert.equal(after.isPressed, after.reach === 1, `press f${frame}`);
  assert.ok(
    after.windows.charge !== "active" || after.windows.dispatch !== "active",
    `f${frame}`,
  );
}

THEME_NAMES.forEach((themeName) => {
  const motion = getMotionFromThemeName(themeName);
  const schedule = getBatteryScheduleFromMotion(motion);

  test(`${themeName}: energy in equals energy stored, delivered and lost`, () => {
    INPUT_NAMES.forEach((inputName) => {
      _assertConserved({ inputName, motion });
    });
  });

  test(`${themeName}: each step waits for the end of the one before`, () => {
    const { charge, reach, dispatch } = schedule;
    assert.ok(charge.to > charge.from + 1);
    assert.ok(reach.from >= charge.to);
    assert.ok(reach.to > reach.from);
    assert.equal(dispatch.from, Math.max(charge.to, reach.to));
    assert.ok(
      dispatch.to + 1 + 12 <= LOOP_FRAMES - motion.loopFade.graphic,
      `done at ${dispatch.to}`,
    );
  });

  test(`${themeName}: no leg runs back, and none moves outside its window`, () => {
    const ledgers = EVERY_FRAME.map((frame) => {
      return getBatteryLedgerFromFrame({
        frame,
        input: INPUTS.changed,
        motion,
      });
    });
    ledgers.slice(1).forEach((after, index) => {
      const frame = EVERY_FRAME[index + 1];
      _assertForward({ before: ledgers[index], after, frame, schedule });
    });
  });
});

test("Classic charges f36 to f64, presses at f82 and dispatches f83 to f112", () => {
  assert.deepEqual(getBatteryScheduleFromMotion(CLASSIC), {
    charge: { from: 35, to: 64 },
    reach: { from: 74, to: 82 },
    dispatch: { from: 82, to: 112 },
  });
});

test("a window lights only while energy can move in it", () => {
  const getLitWindows = (inputName: InputName) => {
    const lit = EVERY_FRAME.flatMap((frame) => {
      const { windows } = getBatteryLedgerFromFrame({
        frame,
        input: INPUTS[inputName],
        motion: CLASSIC,
      });
      return Object.entries(windows).flatMap(([name, state]) => {
        return state === "active" ? [name] : [];
      });
    });
    return [...new Set(lit)];
  };
  assert.deepEqual(getLitWindows("minimum"), []);
  assert.deepEqual(getLitWindows("all-lost-shown"), ["charge"]);
  assert.deepEqual(getLitWindows("all-lost-hidden"), ["charge"]);
  assert.deepEqual(getLitWindows("prior-only"), ["dispatch"]);
  assert.deepEqual(getLitWindows("zero-delivery"), ["charge", "dispatch"]);
});

test("a leg without energy is not in the ledger", () => {
  const getKeys = (inputName: InputName) => {
    return getBatteryLedgerFromFrame({
      frame: 90,
      input: INPUTS[inputName],
      motion: CLASSIC,
    }).legs.map(({ key }) => {
      return key;
    });
  };
  assert.deepEqual(getKeys("minimum"), []);
  assert.deepEqual(getKeys("all-lost-shown"), ["charge", "chargeLoss"]);
  assert.deepEqual(getKeys("prior-only"), ["delivery", "dischargeLoss"]);
});

test("the written final amount has no more decimals than the authored ones", () => {
  const written = Object.fromEntries(
    (["fractional-drain", "changed", "long-amounts"] as const).map((name) => {
      return [name, getEnergyBalanceFromInput(INPUTS[name]).writtenFinal];
    }),
  );
  assert.deepEqual(written, {
    "fractional-drain": 0,
    changed: 2.75,
    "long-amounts": 2233.962973964,
  });
});

test("a battery is never written or drawn below empty", () => {
  // 0.1 + 0.2 is 0.30000000000000004 in binary, so the schema accepts it.
  const { final, writtenFinal } = getEnergyBalanceFromInput({
    ...INPUTS.default,
    battery: { capacityKwh: 1, initialStoredKwh: 0.1 },
    cycle: {
      chargeInputKwh: 0.2,
      chargeLossKwh: 0,
      deliveredKwh: 0.30000000000000004,
      dischargeLossKwh: 0,
    },
  });
  assert.deepEqual({ final, writtenFinal }, { final: 0, writtenFinal: 0 });
});

test("an amount too small for plain decimals is still written exactly", () => {
  const { writtenFinal } = getEnergyBalanceFromInput({
    ...INPUTS.default,
    battery: { capacityKwh: 1e-6, initialStoredKwh: 3e-7 },
    cycle: {
      chargeInputKwh: 0,
      chargeLossKwh: 0,
      deliveredKwh: 1e-7,
      dischargeLossKwh: 0,
    },
  });
  assert.equal(writtenFinal, 2e-7);
});

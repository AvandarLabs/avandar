/** Every amount, mark and gesture follows the units that have really landed. */
import assert from "node:assert/strict";
import test from "node:test";
import { prop } from "@avandar/utils";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import {
  INPUTS,
  isInWell,
  readFrame,
  themeNames,
  type InputName,
  type PaymentFrame,
} from "./paymentStage";
import type { Input } from "../BenefitShortfallCorrection.schema";

const INPUT_NAMES = Object.keys(INPUTS) as InputName[];
/** Themes that change when or how anything moves. */
const MOTION_THEMES = themeNames.filter((name) => {
  return !/line-height|font-step|lines|studio|avandar|muted|tracking/.test(
    name,
  );
});

/** Units of one kind at rest in their wells, over every payment. */
function _countLanded({
  drawn: { payments },
  kind,
}: Readonly<{
  drawn: PaymentFrame;
  kind: "original" | "correction";
}>): number {
  return payments.flatMap(prop("wells")).filter((well) => {
    return well.token?.kind === kind && isInWell(well);
  }).length;
}

function _countMissing({ payments }: PaymentFrame): number {
  return payments.flatMap(prop("wells")).filter(prop("isMissing")).length;
}

test("only the stated amount is known before anything arrives", () => {
  [1, 20, 35].forEach((frame) => {
    const drawn = readFrame({ frame, input: INPUTS.default });
    assert.deepEqual(drawn.totals, [5, undefined, undefined, undefined]);
    assert.equal(_countMissing(drawn), 0);
    drawn.payments[0].wells.forEach(({ token }) => {
      assert.equal(token, undefined, `f${frame}: a unit shows too early`);
    });
  });
});

test("at f60 three units are in, two wells miss one, and nothing is corrected", () => {
  const drawn = readFrame({ frame: 60, input: INPUTS.default });
  assert.deepEqual(drawn.totals, [5, 3, 0, 2]);
  assert.equal(_countLanded({ drawn: drawn, kind: "original" }), 3);
  assert.deepEqual(drawn.payments[0].wells.map(prop("isMissing")), [
    false,
    false,
    false,
    true,
    true,
  ]);
});

test("after the correction only the fifth well still misses a unit", () => {
  [112, 150, 165, 179].forEach((frame) => {
    const drawn = readFrame({ frame, input: INPUTS.default });
    assert.deepEqual(drawn.totals, [5, 3, 1, 1]);
    assert.deepEqual(drawn.payments[0].wells.map(prop("isMissing")), [
      false,
      false,
      false,
      false,
      true,
    ]);
  });
});

test("a full correction leaves no well marked and nothing missing", () => {
  [112, 165].forEach((frame) => {
    const drawn = readFrame({ frame, input: INPUTS.full });
    assert.deepEqual(drawn.totals, [5, 3, 2, 0]);
    assert.equal(_countMissing(drawn), 0);
    assert.equal(_countLanded({ drawn: drawn, kind: "correction" }), 2);
    assert.doesNotMatch(drawn.markup, /data-gap-brace/);
  });
});

type Drawing = { name: InputName; themeName: string };

/** One quantity over every payment of an input. */
function _sum({
  input,
  field,
}: Readonly<{
  input: Input;
  field: "statedUnits" | "receivedUnits" | "correctionUnits";
}>): number {
  return input.payments.reduce((total, payment) => {
    return total + payment[field];
  }, 0);
}

/** Checks one frame's marks and amounts against the units in its wells. */
function _assertReconciled({
  drawn,
  input,
  message,
}: Readonly<{ drawn: PaymentFrame; input: Input; message: string }>): void {
  const stated = _sum({ input, field: "statedUnits" });
  const received = _sum({ input, field: "receivedUnits" });
  const landed = _countLanded({ drawn, kind: "correction" });
  const missing = _countMissing(drawn);
  const known = [stated, received, landed, stated - received - landed];
  const isJudged = missing > 0 || landed > 0;
  assert.ok(
    !isJudged || _countLanded({ drawn, kind: "original" }) === received,
    `${message}: judged before all units are in`,
  );
  const isCounted = drawn.totals[1] !== undefined;
  assert.equal(missing, isJudged || isCounted ? known[3] : 0, message);
  const unknown = [undefined, undefined, undefined];
  assert.deepEqual(
    drawn.totals,
    !input.showTotals
      ? [undefined, ...unknown]
      : isCounted
        ? known
        : [stated, ...unknown],
    message,
  );
  // A well is never marked as missing the unit that lies in it.
  drawn.payments.flatMap(prop("wells")).forEach((well) => {
    assert.ok(!(well.isMissing && isInWell(well)), message);
  });
}

function _assertAmountsFollowUnits({
  name,
  themeName,
}: Readonly<Drawing>): void {
  const input = INPUTS[name];
  const numMissing =
    _sum({ input, field: "statedUnits" }) -
    _sum({ input, field: "receivedUnits" });
  const corrected = _sum({ input, field: "correctionUnits" });
  getQuarterFrames({ from: 30, to: 112 }).forEach((frame) => {
    const drawn = readFrame({ frame, input, themeName });
    _assertReconciled({ drawn, input, message: `${name} f${frame}` });
    if (frame === 60) {
      assert.equal(_countLanded({ drawn, kind: "correction" }), 0, name);
      assert.equal(_countMissing(drawn), numMissing, name);
    }
    if (frame === 112) {
      const landed = _countLanded({ drawn, kind: "correction" });
      assert.equal(landed, corrected, name);
      assert.equal(_countMissing(drawn), numMissing - corrected, name);
    }
  });
}

/** One payment's hand and first correction unit on one frame. */
type Handling = {
  frame: number;
  hand: PaymentFrame["payments"][number]["hand"];
  well: PaymentFrame["payments"][number]["wells"][number];
};

function _assertHandBringsUnit({
  handling,
  message,
}: Readonly<{ handling: readonly Handling[]; message: string }>): void {
  const landedAt = handling.findIndex(({ well }) => {
    return isInWell(well);
  });
  assert.ok(landedAt > 0, `${message} never lands`);
  // The hand is under the unit from the envelope to the well.
  handling
    .slice(0, landedAt + 1)
    .forEach(({ frame, hand, well: { token } }) => {
      if (token && token.box.bottom - token.box.top > 35.9) {
        assert.ok(hand.length > 0, `${message} f${frame}: no hand`);
        const middle = (token.box.left + token.box.right) / 2;
        hand.forEach(({ left, right }) => {
          assert.ok(left > middle - 25 && right < middle + 25, message);
        });
      }
    });
  const { hand, well } = handling[landedAt];
  const { bottom: unitBottom } = well.token!.box;
  assert.ok(
    hand.some(({ top, bottom }) => {
      return top < unitBottom && bottom > unitBottom;
    }),
    `${message}: the hand lets go before the unit is in`,
  );
  // Four frames later it is on its way back or gone.
  const { hand: laterHand } = handling[landedAt + 16];
  const [reach, laterReach] = [hand, laterHand].map((parts) => {
    return Math.min(Number.POSITIVE_INFINITY, ...parts.map(prop("top")));
  });
  assert.ok(laterReach > reach, `${message}: the hand waits at the well`);
  const { hand: lastHand } = handling[handling.length - 1];
  assert.equal(lastHand.length, 0, `${message}: the hand stays`);
}

function _assertHands({ name, themeName }: Readonly<Drawing>): void {
  const input = INPUTS[name];
  const frames = getQuarterFrames({ from: 60, to: 112 }).map((frame) => {
    return { frame, ...readFrame({ frame, input, themeName }) };
  });
  input.payments.forEach(({ correctionUnits, receivedUnits }, row) => {
    const handling = frames.map(({ frame, payments }) => {
      const { hand, wells } = payments[row];
      return { frame, hand, well: wells[receivedUnits] };
    });
    if (correctionUnits > 0) {
      _assertHandBringsUnit({ handling, message: `${name} row ${row}` });
      return;
    }
    assert.ok(
      handling.every(({ hand }) => {
        return hand.length === 0;
      }),
      `${name} row ${row}: a hand without a correction`,
    );
  });
}

MOTION_THEMES.forEach((themeName) => {
  test(`amounts and marks change on the very frame a unit lands under ${themeName}`, () => {
    // A theme only changes when units land, which depends on how many come.
    const names =
      themeName === "classic"
        ? INPUT_NAMES
        : (["default", "packed", "loose"] as const);
    names.forEach((name) => {
      _assertAmountsFollowUnits({ name, themeName });
    });
  });

  test(`one hand per payment brings the first unit all the way in under ${themeName}`, () => {
    (["default", "packed", "uncorrected"] as const).forEach((name) => {
      _assertHands({ name, themeName });
    });
  });
});

test("without printed amounts every mark and move stays the same", () => {
  getQuarterFrames({ from: 0, to: 114 }).forEach((frame) => {
    const [counted, uncounted] = (["default", "uncounted"] as const).map(
      (name) => {
        return readFrame({ frame, input: INPUTS[name] }).payments;
      },
    );
    assert.deepEqual(uncounted, counted, `f${frame}`);
  });
});

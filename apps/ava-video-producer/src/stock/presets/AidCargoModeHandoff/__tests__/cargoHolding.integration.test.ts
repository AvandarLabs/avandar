/** What holds each parcel on its way, and that nothing ever turns back. */
import assert from "node:assert/strict";
import test from "node:test";
import { prop } from "@avandar/utils";
import { getFrames, readFrame, type CargoFrame } from "./cargoStage";
import {
  getStrongest,
  SEAT_Y,
  TIMED_CASES,
  TRANSFERS,
  VISIBLE,
  type TimedCase,
} from "./cargoTimes";

/** Where one parcel stands on its deck, from the first parked frame. */
function _getSlots({ parcels, carriers }: Readonly<CargoFrame>): number[] {
  return parcels.map(({ x }) => {
    return x - carriers[0].x;
  });
}

/** The frames on which equipment holds something, every quarter in Classic. */
function _getTransferFrames({
  themeName,
  input,
}: Readonly<TimedCase>): number[] {
  const step = themeName === "classic" ? 0.25 : 0.5;
  return TRANSFERS.slice(0, input.carriers.length - 1).flatMap(
    ({ from, to }) => {
      return getFrames({ from: from - 1, to: to + 1, step });
    },
  );
}

function _assertHeld({
  drawn,
  slots,
  at,
}: Readonly<{
  drawn: CargoFrame;
  slots: readonly number[];
  at: string;
}>): void {
  drawn.parcels.forEach(({ id, owner, x, y }, index) => {
    if (owner === "transfer") {
      const strongest = getStrongest(drawn);
      assert.ok(strongest >= VISIBLE, `nothing holds parcel ${id} ${at}`);
      return;
    }
    const carrier = drawn.carriers.find((candidate) => {
      return candidate.id === owner;
    });
    assert.ok(carrier, `parcel ${id} belongs to nobody ${at}`);
    assert.equal(y, SEAT_Y, `parcel ${id} floats over ${owner} ${at}`);
    const slip = Math.abs(x - carrier.x - slots[index]);
    assert.ok(slip < 1e-6, `parcel ${id} slips by ${slip} on ${owner} ${at}`);
  });
}

/** The turns a value takes between going up and going down. */
function _getNumTurns(values: readonly number[]): number {
  const directions = values
    .slice(1)
    .map((value, index) => {
      const change = value - values[index];
      return Math.abs(change) < 1e-6 ? 0 : Math.sign(change);
    })
    .filter((direction) => {
      return direction !== 0;
    });
  return directions.filter((direction, index) => {
    return index > 0 && direction !== directions[index - 1];
  }).length;
}

/** Each parcel goes from holder to holder in order and skips none. */
function _assertOwners(timed: Readonly<TimedCase>): void {
  const { themeName, input } = timed;
  const slots = _getSlots(readFrame({ frame: 12, themeName, input }));
  const order = [
    input.carriers[0].id,
    ...input.carriers.slice(1).flatMap(({ id }) => {
      return ["transfer", id];
    }),
  ];
  const frames = [
    ...getFrames({ from: 0, to: 179, step: 6 }),
    ..._getTransferFrames(timed),
  ].sort((first, second) => {
    return first - second;
  });
  const reached = input.parcels.map(() => {
    return 0;
  });
  frames.forEach((frame) => {
    const drawn = readFrame({ frame, themeName, input });
    const at = `on f${frame}`;
    assert.deepEqual(
      drawn.parcels.map(prop("id")),
      input.parcels.map(prop("id")),
      at,
    );
    _assertHeld({ drawn, slots, at });
    drawn.parcels.forEach(({ id, owner }, index) => {
      const step = order.indexOf(owner, reached[index]);
      assert.ok(step >= 0, `parcel ${id} goes back to ${owner} ${at}`);
      assert.ok(step - reached[index] <= 1, `parcel ${id} skips a holder`);
      reached[index] = step;
    });
  });
  assert.ok(
    reached.every((step) => {
      return step === order.length - 1;
    }),
  );
}

/** No parcel and no carrier ever moves back or bobs. */
function _assertSteady({ themeName, input }: Readonly<TimedCase>): void {
  const frames = getFrames({ from: 32, to: 141, step: 0.5 });
  const drawn = frames.map((frame) => {
    return readFrame({ frame, themeName, input });
  });
  const numTransfers = input.carriers.length - 1;
  input.parcels.forEach((_, index) => {
    const xs = drawn.map(({ parcels }) => {
      return parcels[index].x;
    });
    assert.equal(_getNumTurns(xs), 0, `parcel ${index} turns back`);
    const ys = drawn.map(({ parcels }) => {
      return parcels[index].y;
    });
    // Away from a deck and back to one, for each transfer.
    const mostTurns = 2 * numTransfers - 1;
    assert.ok(_getNumTurns(ys) <= mostTurns, `parcel ${index} bobs`);
  });
  input.carriers.forEach(({ id }, index) => {
    const xs = drawn.map(({ carriers }) => {
      return carriers[index].x;
    });
    assert.equal(_getNumTurns(xs), 0, `${id} turns back`);
  });
}

TIMED_CASES.forEach((timed) => {
  const { name } = timed;
  test(`each parcel is held by one thing at a time: ${name}`, () => {
    _assertOwners(timed);
  });
  test(`nothing turns back on its way: ${name}`, () => {
    _assertSteady(timed);
  });
});

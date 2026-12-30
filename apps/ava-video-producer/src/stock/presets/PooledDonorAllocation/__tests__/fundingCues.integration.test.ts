/** When everything happens, and that every number says what is drawn. */
import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import {
  getCount,
  getFrames,
  getLoopFadeStart,
  getPartBox,
  readFrame,
  type CreditOwner,
  type DrawnCredit,
  type FundingFrame,
} from "./fundingStage";
import {
  getBatches,
  getHoldStart,
  getRests,
  HANDLING,
  POUR,
  TIMED_CASES,
  type Batch,
  type FundingCase,
} from "./fundingTimes";

/** What counts as having moved on the very frame of a cue. */
const VISIBLE = 1;
/** The fewest frames a batch is on its way, however fast a theme is. */
const LEAST_WAY = 3;

/** Every quarter of a frame in Classic, and every half in other themes. */
function _getStep({ themeName }: Readonly<FundingCase>): number {
  return themeName === "classic" ? 0.25 : 0.5;
}

type Read = (frame: number) => FundingFrame;

function _getReader({ themeName, input }: Readonly<FundingCase>): Read {
  return (frame) => {
    return readFrame({ frame, themeName, input });
  };
}

function _getPlaces(credits: readonly DrawnCredit[]): string[] {
  return credits.map(({ id, x, y, owner }) => {
    return `${id} ${owner} ${x} ${y}`;
  });
}

function _getNumOwned({
  credits,
  owner,
}: Readonly<{ credits: readonly DrawnCredit[]; owner: CreditOwner }>): number {
  return credits.filter(propEq("owner", owner)).length;
}

/** Every number on a frame is the number of credits drawn there. */
function _assertCounts({
  drawn,
  input,
  at,
}: Readonly<{
  drawn: FundingFrame;
  input: FundingCase["input"];
  at: string;
}>): void {
  const { markup, credits } = drawn;
  const pooled = getCount({ markup, name: "data-pool-balance" });
  const numPooled = _getNumOwned({ credits, owner: "pool" });
  assert.equal(pooled, input.showAllocationTotals ? numPooled : undefined, at);
  input.requests.forEach(({ id }) => {
    const count = getCount({
      markup,
      name: `data-allocation-total="${id}"`,
    });
    const numThere = credits.filter(propEq("request", id)).length;
    assert.equal(count, input.showAllocationTotals ? numThere : undefined, at);
  });
}

/** Nothing moves before the pour, and on its first frame the trays do. */
function _assertPourOnCue(timed: Readonly<FundingCase>): void {
  const read = _getReader(timed);
  const { input } = timed;
  const waiting = read(12);
  [0, 16, 24, 31, 31.75, 32].forEach((frame) => {
    assert.equal(read(frame).markup, waiting.markup, `f${frame} is different`);
  });
  _assertCounts({ drawn: waiting, input, at: "before the pour" });
  assert.equal(
    _getNumOwned({ credits: waiting.credits, owner: "donor" }),
    waiting.credits.length,
  );
  input.contributions.forEach((_, index) => {
    const [before, after] = [32, POUR.from].map((frame) => {
      const { ink } = read(frame);
      const value = String(index);
      return getPartBox({ ink, name: "data-donor-tray", value }).bottom;
    });
    assert.ok(after - before >= VISIBLE, `tray ${index} waits on f33`);
  });
}

/** The pool fills one credit at a time and is complete on time. */
function _assertPoolComplete(timed: Readonly<FundingCase>): void {
  const read = _getReader(timed);
  const { input } = timed;
  const frames = getFrames({ ...POUR, step: _getStep(timed) });
  const counts = frames.map((frame) => {
    const drawn = read(frame);
    _assertCounts({ drawn, input, at: `on f${frame}` });
    return _getNumOwned({ credits: drawn.credits, owner: "pool" });
  });
  counts.slice(1).forEach((count, index) => {
    assert.ok(count >= counts[index], `a credit leaves on f${frames[index]}`);
  });
  const complete = read(59);
  assert.equal(
    _getNumOwned({ credits: complete.credits, owner: "pool" }),
    complete.credits.length,
  );
  getFrames({ from: 59, to: 64 }).forEach((frame) => {
    const { credits } = read(frame);
    assert.deepEqual(
      _getPlaces(credits),
      _getPlaces(complete.credits),
      `the pool is not still on f${frame}`,
    );
  });
}

/** Who has the credits of one batch, frame by frame. */
function _getBatchOwners({
  read,
  step,
  batch: { from, to, requestId },
}: Readonly<{ read: Read; step: number; batch: Batch }>): CreditOwner[] {
  const members = new Set(
    read(150)
      .credits.filter(propEq("request", requestId))
      .map(({ id }) => {
        return id;
      }),
  );
  return getFrames({ from: from - 1, to: to + 1, step }).map((frame) => {
    const owners = new Set(
      read(frame)
        .credits.filter(({ id }) => {
          return members.has(id);
        })
        .map(({ owner }) => {
          return owner;
        }),
    );
    assert.equal(owners.size, 1, `a batch is torn apart on f${frame}`);
    return [...owners][0];
  });
}

/** Each batch goes at once from the pool to the hand and to its request. */
function _assertBatchesOnCue(timed: Readonly<FundingCase>): void {
  const read = _getReader(timed);
  const { input } = timed;
  getBatches(input).forEach((batch) => {
    const step = _getStep(timed);
    const owners = _getBatchOwners({ read, step, batch });
    const order = owners.filter((owner, index) => {
      return owner !== owners[index - 1];
    });
    assert.deepEqual(order, ["pool", "coordinator", "request"]);
    const carried = owners.filter((owner) => {
      return owner === "coordinator";
    });
    const onItsWay = step * carried.length;
    assert.ok(onItsWay >= LEAST_WAY, `on its way for ${onItsWay} frames`);
    const { from, to, numCredits, requestId } = batch;
    getFrames({ from: from - 1, to: to + 1, step }).forEach((frame) => {
      const drawn = read(frame);
      _assertCounts({ drawn, input, at: `on f${frame}` });
      const others = drawn.credits.filter(({ owner, request }) => {
        return owner === "coordinator" && request !== undefined;
      });
      assert.equal(others.length, 0, `arrived in the hand on f${frame}`);
    });
    const early = read(from - 1).credits.filter(propEq("request", requestId));
    assert.equal(early.length, 0, `${requestId} is early`);
    const landed = read(to).credits.filter(propEq("request", requestId));
    assert.equal(landed.length, numCredits, `${requestId} is late`);
  });
}

/** The bracket waits under the first batch and sets out on the first cue. */
function _assertLiftOnCue({ input, themeName }: Readonly<FundingCase>): void {
  const [settled, resting, lifting] = [59, 64, 65].map((frame) => {
    const { ink } = readFrame({ frame, themeName, input });
    return getPartBox({ ink, name: "data-coordinator-hand" });
  });
  assert.deepEqual(resting, settled, "the hand moves before f65");
  assert.ok(resting.top - lifting.top >= VISIBLE, "the hand waits on f65");
}

/** Each batch is picked up and lands on the very frame that is planned. */
function _assertHandledOnCue(timed: Readonly<FundingCase>): void {
  const read = _getReader(timed);
  const { input } = timed;
  getBatches(input).forEach(({ requestId, numCredits }, index) => {
    const rest = getRests(input)[index];
    const { pickup, arrival } = HANDLING;
    const [held, picked, carried, landed] = [
      pickup - 0.25,
      pickup,
      arrival - 0.25,
      arrival,
    ].map((elapsed) => {
      const { credits } = read(rest + elapsed);
      return {
        numCarried: _getNumOwned({ credits, owner: "coordinator" }),
        numLanded: credits.filter(propEq("request", requestId)).length,
      };
    });
    assert.deepEqual(held, { numCarried: 0, numLanded: 0 });
    assert.deepEqual(picked, { numCarried: numCredits, numLanded: 0 });
    assert.deepEqual(carried, picked);
    assert.deepEqual(landed, { numCarried: 0, numLanded: numCredits });
  });
}

/** The end result stands from the end of the last batch to the loop fade. */
function _assertHeld(timed: Readonly<FundingCase>): void {
  const read = _getReader(timed);
  const { input, themeName } = timed;
  const from = getHoldStart(input);
  const hold = read(from);
  _assertCounts({ drawn: hold, input, at: "at rest" });
  getFrames({ from, to: getLoopFadeStart(themeName) - 1, step: 7 }).forEach(
    (frame) => {
      assert.equal(read(frame).markup, hold.markup, `f${frame} still changes`);
    },
  );
  hold.credits.forEach(({ id, owner, earmark, request }) => {
    assert.ok(["pool", "request"].includes(owner), `${id} is on its way`);
    if (request !== undefined && earmark !== undefined) {
      assert.equal(request, earmark, `${id} breaks its earmark`);
    }
  });
}

TIMED_CASES.forEach((timed) => {
  const { name } = timed;
  test(`the trays wait until f32 and tip on f33: ${name}`, () => {
    _assertPourOnCue(timed);
  });
  test(`the count rises with each credit, to all of them by f59: ${name}`, () => {
    _assertPoolComplete(timed);
  });
  test(`each batch leaves and arrives as a whole in its time: ${name}`, () => {
    _assertBatchesOnCue(timed);
  });
  test(`the result is held until the loop fades out: ${name}`, () => {
    _assertHeld(timed);
  });
});

TIMED_CASES.filter(propEq("themeName", "classic")).forEach((timed) => {
  test(`each step of a batch is on its frame: ${timed.name}`, () => {
    _assertLiftOnCue(timed);
    _assertHandledOnCue(timed);
  });
});

test("the default leaves 5, 4 and 1 of ten credits", () => {
  const { input } = TIMED_CASES[0];
  [59, 61, 64].forEach((frame) => {
    const { markup } = readFrame({ frame, input, themeName: "classic" });
    assert.equal(getCount({ markup, name: "data-pool-balance" }), 10);
  });
  [117, 134, 150].forEach((frame) => {
    const { markup } = readFrame({ frame, input, themeName: "classic" });
    const counts = [
      'data-allocation-total="food"',
      'data-allocation-total="shelter"',
      "data-pool-balance",
    ].map((name) => {
      return getCount({ markup, name });
    });
    assert.deepEqual(counts, [5, 4, 1], `on f${frame}`);
  });
});

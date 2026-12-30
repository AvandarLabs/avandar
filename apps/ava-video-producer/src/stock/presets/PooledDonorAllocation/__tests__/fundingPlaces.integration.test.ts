/** That each credit is drawn where its owner is, and nothing runs into it. */
import assert from "node:assert/strict";
import test from "node:test";
import { prop, propEq } from "@avandar/utils";
import {
  getDistance,
  isInside,
  isOverlapping,
  type Box,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { THEMED_INPUTS } from "./fundingInputs";
import {
  getFrames,
  getInkByData,
  getPartBox,
  readFrame,
  type DrawnCredit,
  type FundingFrame,
} from "./fundingStage";
import { getBatches, TIMED_CASES, type FundingCase } from "./fundingTimes";

/** The area nothing may leave, words apart. */
const STAGE: Box = { left: 8, top: 8, right: 952, bottom: 592 };
/** The least room between the bracket and an envelope it is not for. */
const BRACKET_GAP = 6;
/** How far a thick line may sink into the thing it touches. */
const CONTACT_DEPTH = 1;

/** Every quarter frame of the pour and the batches in Classic. */
function _getMovingFrames({ themeName }: Readonly<FundingCase>): number[] {
  const step = themeName === "classic" ? 0.25 : 1;
  return [
    12,
    ...getFrames({ from: 32, to: 59, step }),
    ...getFrames({ from: 64, to: 129, step }),
    150,
  ];
}

/** The distance from a point to a box. */
function _getReach({
  x,
  y,
  box,
}: Readonly<{ x: number; y: number; box: Box }>): number {
  return getDistance({ left: x, right: x, top: y, bottom: y }, box);
}

/** No credit covers another one, or the mark or tag of another one. */
function _assertCreditsApart({
  credits,
  at,
}: Readonly<{ credits: readonly DrawnCredit[]; at: string }>): void {
  credits.forEach((first, index) => {
    const radius = (first.body.right - first.body.left) / 2;
    credits.slice(index + 1).forEach((second) => {
      const gap = Math.hypot(first.x - second.x, first.y - second.y);
      const found = `${first.id} covers ${second.id} ${at}`;
      assert.ok(gap >= 2 * radius - 0.6, `${found}: ${gap}`);
      [
        [first, second],
        [second, first],
      ].forEach(([body, { tag }]) => {
        const reach = _getReach({ x: body.x, y: body.y, box: tag });
        assert.ok(reach >= radius - 0.6, `${found}: tag at ${reach}`);
      });
    });
  });
}

/** Credits are outside of the pool until they count, and then inside. */
function _assertPoolLine({
  drawn: { ink, credits },
  touch,
  at,
}: Readonly<{ drawn: FundingFrame; touch: number; at: string }>): void {
  const pool = getPartBox({ ink, name: "data-funding-pool" });
  credits.forEach(({ id, owner, body, tag }) => {
    const bottom = Math.max(body.bottom, tag.bottom);
    if (owner === "donor") {
      assert.ok(bottom <= pool.top + touch, `${id} is in the pool early ${at}`);
    }
    if (owner === "pool") {
      assert.ok(bottom >= pool.top - touch, `${id} counts too early ${at}`);
      assert.ok(isInside(body, { ...pool, top: 0 }), `${id} sticks out ${at}`);
    }
  });
}

/** Each arrived credit stands over its own envelope, not in it. */
function _assertLanded({
  drawn: { ink, credits },
  at,
}: Readonly<{ drawn: FundingFrame; at: string }>): void {
  credits.forEach(({ id, request, body }) => {
    if (request === undefined) {
      return;
    }
    const own = { ink, name: "data-envelope", value: request };
    const envelope = getPartBox(own);
    assert.ok(body.bottom <= envelope.top + 1, `${id} is behind its lid ${at}`);
    assert.ok(body.bottom >= envelope.top - 60, `${id} floats ${at}`);
    assert.ok(
      body.left >= envelope.left && body.right <= envelope.right,
      `${id} is beside its envelope ${at}`,
    );
  });
}

/** No credit passes over the tray or the person of another donor. */
function _assertCorridors({
  drawn: { ink, credits },
  at,
}: Readonly<{ drawn: FundingFrame; at: string }>): void {
  credits.filter(propEq("owner", "donor")).forEach(({ id, ...credit }) => {
    getInkByData({ ink, name: "data-donor-tray" }).forEach((part) => {
      const isOwn = part.data["data-donor-tray"] === String(credit.donorIndex);
      assert.ok(
        isOwn || !isOverlapping(part, credit.body),
        `${id} passes over another tray ${at}`,
      );
    });
  });
}

/** The request whose batch is on its way on a frame, or was last. */
function _getTarget({
  input,
  frame,
}: Readonly<{ input: FundingCase["input"]; frame: number }>):
  | string
  | undefined {
  return getBatches(input)
    .filter(({ from }) => {
      return frame >= from - 1;
    })
    .at(-1)?.requestId;
}

/** The bracket keeps away from every envelope that it is not going to. */
function _assertBracketClear({
  drawn: { ink, bracket, credits },
  target,
  at,
}: Readonly<{
  drawn: FundingFrame;
  target: string | undefined;
  at: string;
}>): void {
  const hand = getInkByData({ ink, name: "data-coordinator-hand" });
  assert.equal(hand.length, 1, `one hand ${at}`);
  [...bracket, ...hand].forEach((part) => {
    assert.ok(isInside(part, STAGE), `the bracket leaves the stage ${at}`);
    getInkByData({ ink, name: "data-envelope" }).forEach((envelope) => {
      const id = envelope.data["data-envelope"];
      const gap = getDistance(part, envelope);
      assert.ok(
        id === target || gap >= BRACKET_GAP - 1e-6,
        `the bracket is ${gap} from ${id} ${at}`,
      );
    });
    credits.forEach(({ id, x, y, body, tag }) => {
      const radius = (body.right - body.left) / 2;
      const gap = _getReach({ x, y, box: part }) - radius;
      assert.ok(gap >= -CONTACT_DEPTH, `the bracket cuts ${id} ${at}: ${gap}`);
      const isClear = getDistance(part, tag) > 0 || !isOverlapping(part, tag);
      assert.ok(isClear, `the bracket cuts the tag of ${id} ${at}`);
    });
  });
}

/** The edges that some boxes reach to, all together. */
function _getHull(boxes: readonly Box[]): Box {
  return boxes.reduce((hull, { left, top, right, bottom }) => {
    return {
      left: Math.min(hull.left, left),
      top: Math.min(hull.top, top),
      right: Math.max(hull.right, right),
      bottom: Math.max(hull.bottom, bottom),
    };
  });
}

/** Whatever the coordinator holds is between the arms of the bracket. */
function _assertBatchHeld({
  drawn: { bracket, credits },
  at,
}: Readonly<{ drawn: FundingFrame; at: string }>): void {
  const carried = credits.filter(propEq("owner", "coordinator"));
  if (carried.length === 0) {
    return;
  }
  assert.ok(bracket.length > 0, `nothing holds the batch ${at}`);
  const holder = _getHull(bracket);
  const batch = _getHull(carried.map(prop("body")));
  const { bottom: lowest } = _getHull(carried.map(prop("tag")));
  const [before, after] = [
    batch.left - holder.left,
    holder.right - batch.right,
  ];
  assert.ok(before >= 0 && after >= 0, `a credit is out ${at}`);
  assert.ok(before <= 9 && after <= 9, `the bracket is too wide ${at}`);
  const under = holder.bottom - lowest;
  assert.ok(under >= 0 && under <= 9, `the batch is ${under} up ${at}`);
}

/** Where the lowest thing on a credit is, from the opening of the pool. */
function _getDepthInPool({
  ink,
  body,
  tag,
}: Pick<FundingFrame, "ink"> & Pick<DrawnCredit, "body" | "tag">): number {
  // The tint reaches to the opening, which has no line of its own.
  const [{ top }] = getInkByData({ ink, name: "data-funding-pool" });
  return Math.max(body.bottom, tag.bottom) - top;
}

/** The longest way anything goes in a quarter of a frame. */
const LONGEST_STEP = 60;

/** Follows everything that moves from one quarter frame to the next. */
function _assertNoJumps({ themeName, input }: Readonly<FundingCase>): void {
  getFrames({ from: 32.25, to: 129, step: 0.25 }).forEach((frame) => {
    const [before, after] = [frame - 0.25, frame].map((at) => {
      const { credits, ink } = readFrame({ frame: at, themeName, input });
      const hand = getPartBox({ ink, name: "data-coordinator-hand" });
      return [...credits, { id: "hand", x: hand.left, y: hand.top }];
    });
    after.forEach(({ id, x, y }, index) => {
      const step = Math.hypot(x - before[index].x, y - before[index].y);
      assert.ok(step <= LONGEST_STEP, `${id} jumps ${step} to f${frame}`);
    });
  });
}

// The rules of one clip follow each other, so each frame is drawn only once.
TIMED_CASES.forEach((timed) => {
  const { name, themeName, input } = timed;
  test(`every credit is where its owner is, clear of the others: ${name}`, () => {
    _getMovingFrames(timed).forEach((frame) => {
      const drawn = readFrame({ frame, themeName, input });
      const at = `on f${frame}`;
      _assertCreditsApart({ credits: drawn.credits, at });
      _assertLanded({ drawn, at });
      _assertCorridors({ drawn, at });
    });
  });

  test(`a credit counts from the moment it is in the pool: ${name}`, () => {
    // Both have an outline, which a theme may draw up to twice as wide.
    const touch = themeName === "classic" ? 1.5 : 3;
    _getMovingFrames(timed).forEach((frame) => {
      const drawn = readFrame({ frame, themeName, input });
      _assertPoolLine({ drawn, touch, at: `on f${frame}` });
    });
  });

  test(`the bracket fits its batch and touches nothing else: ${name}`, () => {
    _getMovingFrames(timed).forEach((frame) => {
      const drawn = readFrame({ frame, themeName, input });
      const at = `on f${frame}`;
      _assertBracketClear({
        drawn,
        target: _getTarget({ input, frame }),
        at,
      });
      _assertBatchHeld({ drawn, at });
    });
  });

  if (["classic", "avandar"].includes(themeName)) {
    test(`nothing jumps: ${name}`, () => {
      _assertNoJumps(timed);
    });
  }
});

// Lines as thin and as wide as they get, and both kinds of tag.
["classic", "thinnest-lines", "thickest-lines", "inter-studio"].forEach(
  (themeName) => {
    test(`the count rises as a credit passes the opening: ${themeName}`, () => {
      const input = THEMED_INPUTS.default;
      const read = (frame: number): FundingFrame => {
        return readFrame({ frame, themeName, input });
      };
      getFrames({ from: 33, to: 58, step: 0.25 }).forEach((frame) => {
        const isCounted = read(frame + 0.25).credits.map(({ owner }) => {
          return owner === "pool";
        });
        const isMissed = read(frame).credits.every(({ owner }, index) => {
          return (owner === "pool") === isCounted[index];
        });
        if (isMissed) {
          return;
        }
        getFrames({ from: frame, to: frame + 0.25, step: 1 / 32 }).forEach(
          (moment) => {
            const { ink, credits } = read(moment);
            credits.forEach(({ id, owner, body, tag }) => {
              const depth = _getDepthInPool({ ink, body, tag });
              const isRight = owner === "pool" ? depth >= -0.05 : depth <= 0.05;
              const found = `${id} is ${depth.toFixed(2)} in on f${moment}`;
              assert.ok(isRight, `${found}, and its owner is the ${owner}`);
            });
          },
        );
      });
    });
  },
);

test("a request without credits keeps its envelope as it is", () => {
  const timed = TIMED_CASES.find(({ name }) => {
    return name === "classic, a request without credits";
  })!;
  const read = (frame: number): string => {
    const { ink } = readFrame({ ...timed, frame });
    const own = getInkByData({ ink, name: "data-envelope", value: "shelter" });
    assert.ok(own.length > 0);
    return JSON.stringify(own);
  };
  getFrames({ from: 12, to: 160, step: 4 }).forEach((frame) => {
    assert.equal(read(frame), read(12), `its envelope changes by f${frame}`);
  });
});

/** The one pulse that carries the instruction through the model. */
import assert from "node:assert/strict";
import { prop } from "@avandar/utils";
import {
  getUnion,
  isOverlapping,
  type Box,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import {
  getInkWithData,
  INPUTS,
  getNames,
  readFrame,
  testUnderEveryTheme,
  type InputName,
  type PocketFrame,
} from "./pocketStage";

type Pulse = { x: number; y: number; reach: number };
type Sample = { at: number; frame: PocketFrame; pulse: Pulse };

/** The names of everything the computation paints. */
const MARKS = ["data-pocket-route", "data-model-scan", "data-inference-ripple"];

function _getPulse(frame: Readonly<PocketFrame>): Pulse | undefined {
  const { ink } = frame;
  const box = getUnion(getInkWithData({ ink, name: "data-inference-ripple" }));
  return (
    box && {
      x: (box.left + box.right) / 2,
      y: (box.top + box.bottom) / 2,
      reach: (box.right - box.left) / 2,
    }
  );
}

/** The pulse's whole way, on quarter frames for the default input. */
function _readWay({
  name,
  themeName,
}: Readonly<{ name: InputName; themeName: string }>): Sample[] {
  const input = INPUTS[name];
  return getQuarterFrames({ from: 61, to: 84 })
    .filter((_, index) => {
      return (name === "default" && themeName === "classic") || index % 4 === 0;
    })
    .map((at) => {
      const frame = readFrame({ frame: at, input, themeName });
      const pulse = _getPulse(frame);
      assert.ok(pulse, `${name} f${at}: no pulse`);
      return { at, frame, pulse };
    });
}

/** How far along the route a pulse is: up, through the model, and down. */
function _getHeadway({ x, y }: Readonly<Pulse>): number {
  if (y > 193 + 1e-6 && x < 480) {
    return 275 - y + (202 - x) / 1000;
  }
  return y > 193 + 1e-6 ? 1000 + y + (758 - x) / 1000 : 200 + x;
}

type Case = { name: InputName; themeName: string; way: readonly Sample[] };

/** On each side of the model and at the response on its frame, not before. */
function _assertStopsOnCue({
  name,
  way,
}: Readonly<Pick<Case, "name" | "way">>): void {
  [67, 77, 84].forEach((stop) => {
    const [previous, reached] = [stop - 1, stop].map((frame) => {
      return way.find(({ at }) => {
        return at === frame;
      })!.pulse;
    });
    const short = Math.hypot(reached.x - previous.x, reached.y - previous.y);
    assert.ok(short > 1, `${name} f${stop - 1}: ${short} from its stop`);
  });
  const stops = way.filter(({ at }) => {
    return [67, 77, 84].includes(at);
  });
  assert.deepEqual(
    stops.map(({ pulse }) => {
      return [Math.round(pulse.x), Math.round(pulse.y)];
    }),
    [
      [202, 193],
      [758, 193],
      [758, 407],
    ],
    `${name}: the model's two sides, then the response`,
  );
}

/** From port to port through the model, and gone on the next frame. */
function _assertGoesFromPortToPort({
  name,
  themeName,
  way,
}: Readonly<Case>): void {
  const input = INPUTS[name];
  const before = readFrame({ frame: 60, input, themeName });
  MARKS.forEach((mark) => {
    assert.ok(!before.markup.includes(mark), `${name}: ${mark} at f60`);
  });
  const [{ pulse: first }] = way;
  assert.ok(
    Math.hypot(first.x - 202, first.y - 275) <= 1,
    `${name}: starts at ${first.x}, ${first.y}, not at the port`,
  );
  // From its very first frame on.
  way.forEach(({ at, pulse }) => {
    assert.ok(pulse.reach >= 3, `${name} f${at}: too small to see`);
  });
  way.slice(1).forEach(({ at, pulse }, index) => {
    const headway = _getHeadway(pulse) - _getHeadway(way[index].pulse);
    assert.ok(headway > 0, `${name} f${at}: ${headway}`);
  });
  _assertStopsOnCue({ name, way });
  const after = readFrame({ frame: 85, input, themeName });
  assert.equal(_getPulse(after), undefined, `${name}: pulse at f85`);
  assert.ok(!after.markup.includes("data-model-scan"), name);
}

/** The model's rule is there only while the pulse is inside, up to it. */
function _assertRuleFollows({ name, way }: Readonly<Case>): void {
  const scans = way.filter(({ at, frame, pulse }) => {
    const marks = getInkWithData({ ink: frame.ink, name: MARKS[1] });
    const rule = getUnion(marks);
    const isInModel =
      pulse.x > 202 + 1e-6 && pulse.x < 758 - 1e-6 && pulse.y < 200;
    assert.equal(rule !== undefined, isInModel, `${name} f${at}`);
    if (rule) {
      // A line drawn by hand may end up to 1.5 units off.
      assert.ok(Math.abs(rule.right - pulse.x) <= 3.1, `${name} f${at}`);
    }
    return isInModel;
  });
  assert.ok(scans.length >= 3, `${name}: no scan`);
}

/** How far a circle reaches out of the casing's rounded inner edge. */
function _getOutreach({
  pulse: { x, y, reach },
  frame,
}: Readonly<{ pulse: Pulse; frame: PocketFrame }>): number {
  const casing = frame.ink.filter(({ data }) => {
    return "data-device-boundary" in data;
  });
  const [fill, ...lines] = casing;
  const half = Math.max(0, fill.left - getUnion(lines)!.left);
  const rx = Number(
    frame.markup.match(/data-device-boundary[^>]* rx="([^"]*)"/)?.[1] ?? 0,
  );
  const radius = Math.max(0, rx - half);
  const inner: Box = {
    left: fill.left + half,
    right: fill.right - half,
    top: fill.top + half,
    bottom: fill.bottom - half,
  };
  const cornerX = Math.max(
    inner.left + radius - x,
    x - (inner.right - radius),
    0,
  );
  const cornerY = Math.max(
    inner.top + radius - y,
    y - (inner.bottom - radius),
    0,
  );
  return cornerX > 0 && cornerY > 0
    ? Math.hypot(cornerX, cornerY) + reach - radius
    : Math.max(inner.left - (x - reach), x + reach - inner.right);
}

/** How far the pulse reaches into the socket from the gutter beside it. */
function _getSocketOverlap({
  pulse: { x, y, reach },
  frame,
}: Readonly<{ pulse: Pulse; frame: PocketFrame }>): number {
  const { ink } = frame;
  const socket = getUnion(getInkWithData({ ink, name: "data-model-socket" }))!;
  // On the scan's own height it goes in or out through the socket's side.
  const isBeside = y > 193 + 1e-6 && y - reach < socket.bottom;
  return isBeside
    ? Math.min(x + reach - socket.left, socket.right - (x - reach))
    : -Infinity;
}

/** Everything it paints stays in the gutters, clear of words and casing. */
function _assertStaysClear({ name, themeName, way }: Readonly<Case>): void {
  const input = INPUTS[name];
  way.forEach(({ at, frame, pulse }) => {
    const outreach = _getOutreach({ pulse, frame });
    assert.ok(outreach <= 0, `${name} f${at}: ${outreach} into the casing`);
    const overlap = _getSocketOverlap({ pulse, frame });
    // Lines drawn by hand end up to 1.5 units off.
    assert.ok(overlap <= 1.5, `${name} f${at}: ${overlap} into the socket`);
  });
  const settled = readFrame({ frame: 150, input, themeName });
  assert.ok(settled.markup.includes(MARKS[0]), `${name}: no route in the hold`);
  [...way.map(prop("frame")), settled].forEach(({ ink, texts }) => {
    const marks = MARKS.flatMap((mark) => {
      return getInkWithData({ ink, name: mark });
    });
    texts.forEach((text) => {
      marks.forEach((mark) => {
        assert.ok(!isOverlapping(text, mark), `${name} ${text.label}`);
      });
    });
  });
}

testUnderEveryTheme(
  "one pulse goes through the model on one clock, clear of the rest,",
  (themeName) => {
    getNames(themeName).forEach((name) => {
      const way = _readWay({ name, themeName });
      _assertGoesFromPortToPort({ name, themeName, way });
      _assertRuleFollows({ name, themeName, way });
      _assertStaysClear({ name, themeName, way });
    });
  },
);

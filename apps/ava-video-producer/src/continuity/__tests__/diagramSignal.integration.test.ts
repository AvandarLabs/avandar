import assert from "node:assert/strict";
import test from "node:test";
import study from "../../../storyboards/explainers/study-causal-signal.json";
import { continuitySchema } from "../continuitySchema/continuitySchema";
import { diagramSchema } from "../continuitySchema/diagramSchemas/diagramSchemas";
import { ContinuityTimeline } from "../ContinuityTimeline/ContinuityTimeline";

type Changes = {
  overlay?: object;
  connector?: object;
  result?: object;
  payloadAt?: number;
  source?: null;
  pose?: undefined;
  clock?: undefined;
};

const [rows, sum] = study.shots[0].props.beats[1].content.diagrams!;
const { connector, result, overlay } = sum;

/** The sum of the study with some of its parts changed. */
function _change(changes: Readonly<Changes>): object {
  return {
    ...sum,
    ...changes,
    overlay: { ...overlay, ...changes.overlay },
    connector: { ...connector, ...changes.connector },
    result: { ...result, ...changes.result },
  };
}

function _listMessages(diagram: object): string[] {
  const parsed = diagramSchema.safeParse(diagram);
  return parsed.success
    ? []
    : parsed.error.issues.map(({ path, message }) => {
        return `${path.join(".")}: ${message}`;
      });
}

test("the study's diagrams are valid and keep what they author", () => {
  assert.deepEqual(diagramSchema.parse(sum), sum);
  assert.deepEqual(diagramSchema.parse(rows), rows);
});

test("only a still picture takes a signal, an answer, a result or a side label", () => {
  const { focusAt: _focusAt, ...traveling } = sum;
  const messages = _listMessages({
    ...traveling,
    labelSide: "left",
    pose: undefined,
    overlay: { ...overlay, until: 675 },
  });
  assert.deepEqual(
    messages,
    ["labelSide", "connector", "payloadAt", "result"].map((name) => {
      return `${name}: Only a still picture can have it`;
    }),
  );
});

test("a signal needs a source to leave", () => {
  const { focusAt: _focusAt, ...unmarked } = sum;
  assert.deepEqual(_listMessages({ ...unmarked, source: null }), [
    "connector: A diagram without a source sends no signal",
  ]);
});

test("a port stands across the left or right edge of its card", () => {
  const message =
    "connector.to: A port stands across the left or right edge of its card";
  const read = (port: object) => {
    return _listMessages(
      _change({ connector: { to: { ...connector!.to, ...port } } }),
    );
  };
  const { x, y, width, height } = overlay.target;
  assert.deepEqual(read({ x: x + width - 12 }), []);
  assert.deepEqual(read({ x }), [message]);
  assert.deepEqual(read({ x: x - 24 }), [message]);
  assert.deepEqual(read({ x: x + 300 }), [message]);
  assert.deepEqual(read({ y: y - 1 }), [message]);
  assert.deepEqual(read({ y: y + height - 24 }), []);
  assert.deepEqual(read({ y: y + height - 23 }), [message]);
});

test("a signal leaves when the card stands and takes time to arrive", () => {
  assert.deepEqual(_listMessages(_change({ connector: { at: 293 } })), []);
  assert.deepEqual(_listMessages(_change({ connector: { at: 292 } })), [
    "connector.at: A signal leaves once its picture's card stands",
  ]);
  assert.deepEqual(_listMessages(_change({ connector: { by: 294 } })), [
    "connector.by: A signal needs time to reach its port",
  ]);
});

test("the inputs answer the arrival, and the result follows them", () => {
  assert.deepEqual(_listMessages(_change({ payloadAt: 309 })), [
    "payloadAt: A picture answers once its card stands and the signal arrived",
  ]);
  assert.deepEqual(_listMessages(_change({ result: { at: 311 } })), []);
  assert.deepEqual(_listMessages(_change({ result: { at: 310 } })), [
    "result.at: A result comes after what it is calculated from",
  ]);
});

test("the finished picture stands long enough to be read", () => {
  // The exit takes eight frames, and the hold before it twelve.
  assert.deepEqual(_listMessages(_change({ overlay: { until: 337 } })), []);
  assert.deepEqual(_listMessages(_change({ overlay: { until: 336 } })), [
    "overlay.until: The finished picture needs a hold of 12 frames",
  ]);
});

test("a result authors its words, and never its number", () => {
  const read = (words: string) => {
    return _listMessages(_change({ result: { words } }));
  };
  assert.deepEqual(read("Total:"), []);
  assert.deepEqual(read("Total: 10"), [
    "result.words: The amount is calculated from the picture's data",
  ]);
  assert.equal(read(" ").length, 1);
  assert.deepEqual(read("w".repeat(40)), []);
  assert.equal(read("w".repeat(41)).length, 1);
});

test("a result stands on a tile of its own beside the card", () => {
  const read = (tile: object) => {
    return _listMessages(
      _change({ result: { tile: { ...result!.tile, ...tile } } }),
    );
  };
  assert.deepEqual(read({ x: 1165 }), []);
  assert.deepEqual(read({ x: 1164 }), [
    "result.tile: A result stands beside its picture's card",
  ]);
  const small = "result.tile: A result needs a tile of at least 200 by 48";
  assert.deepEqual(read({ width: 200, height: 48 }), []);
  assert.deepEqual(read({ width: 199 }), [small]);
  assert.deepEqual(read({ height: 47 }), [small]);
});

test("a picture that calculates nothing takes no result", () => {
  assert.deepEqual(_listMessages({ ...sum, request: rows.request }), [
    "result: This picture calculates no result",
  ]);
});

test("a held picture settles before its result says what it comes to", () => {
  const read = (settledAt: number) => {
    const numFrames = ContinuityTimeline.getStockSettleFrame({
      settleFrame: 150,
      clock: { holdFrame: 130, releaseAt: 0 },
    });
    const releaseAt = settledAt - sum.at - numFrames;
    return _listMessages({ ...sum, clock: { holdFrame: 130, releaseAt } });
  };
  assert.deepEqual(read(result!.at), []);
  assert.deepEqual(read(result!.at + 1), [
    "clock: A held diagram must settle while it is on the stage",
  ]);
});

test("a signal waits for the beat's own signal cue", () => {
  const plan = structuredClone(study.shots[0].props);
  assert.equal(continuitySchema.safeParse(plan).success, true);
  plan.beats[1].content.signalAt = connector!.at + 1;
  const parsed = continuitySchema.safeParse(plan);
  assert.equal(parsed.success, false);
  assert.match(
    JSON.stringify(parsed.error?.issues),
    /signal cannot leave before the beat's signal cue/,
  );
});

import assert from "node:assert/strict";
import test from "node:test";
import study from "../../../../storyboards/explainers/study-focus-handoff.json";
import { continuitySchema } from "../continuitySchema";
import { diagramSchema } from "./diagramSchemas";

const [join, sum] = study.shots[0].props.beats[1].content.diagrams!;
const { pose: _pose, clock: _clock, source: _source, ...bare } = join;
/** A diagram that sets none of the still picture's options. */
const TRAVELING = {
  ...bare,
  overlay: { at: 180, until: 258, target: join.overlay.target },
};

function _listMessages(diagram: object): string[] {
  const result = diagramSchema.safeParse(diagram);
  return result.success
    ? []
    : result.error.issues.map(({ path, message }) => {
        return `${path.join(".")}: ${message}`;
      });
}

test("a diagram without the new options keeps every one of them unset", () => {
  assert.deepEqual(diagramSchema.parse(TRAVELING), TRAVELING);
});

test("a still picture needs its fades and a short hold, not the time to travel", () => {
  const overlay = { ...TRAVELING.overlay, until: 216 };
  assert.deepEqual(_listMessages({ ...TRAVELING, overlay }), [
    "overlay: Overlay needs travel and a reading hold",
  ]);
  const still = { ...TRAVELING, pose: "still" };
  const fades = { entryFrames: 12, exitFrames: 12 };
  assert.deepEqual(
    _listMessages({ ...still, overlay: { ...overlay, ...fades } }),
    [],
  );
  assert.deepEqual(
    _listMessages({
      ...still,
      overlay: { ...overlay, ...fades, exitFrames: 13 },
    }),
    ["overlay: A still picture needs both fades and a hold of 12 frames"],
  );
  assert.deepEqual(_listMessages({ ...still, overlay }), [
    "overlay: A still picture needs both fades and a hold of 12 frames",
  ]);
});

test("a still picture takes its fades from the entry and exit alone", () => {
  assert.deepEqual(
    _listMessages({ ...join, overlay: { ...join.overlay, fadeFrames: 10 } }),
    [
      "overlay.fadeFrames: A still picture fades over entryFrames and exitFrames",
    ],
  );
});

test("a mark with its own frame comes before its picture and has a source", () => {
  assert.deepEqual(_listMessages(sum), []);
  assert.deepEqual(_listMessages({ ...sum, focusAt: sum.overlay.at }), [
    "focusAt: A mark with its own frame starts before its picture",
  ]);
  assert.deepEqual(_listMessages({ ...sum, source: null }), [
    "focusAt: A diagram without a source has nothing to mark",
  ]);
});

test("a clock shows a frame the reveal reaches while the picture is there", () => {
  const held = "clock: A diagram cannot be held past its settled frame";
  const late = "clock: A held diagram must settle while it is on the stage";
  const read = (clock: object) => {
    return _listMessages({ ...join, clock });
  };
  assert.deepEqual(read({ holdFrame: 150, releaseAt: 0 }), []);
  assert.deepEqual(read({ holdFrame: 151, releaseAt: 0 }), [held]);
  assert.deepEqual(read({ holdFrame: 65, releaseAt: 107 }), []);
  assert.deepEqual(read({ holdFrame: 65, releaseAt: 108 }), [late]);
});

test("a mark cannot start while the previous diagram's mark is still there", () => {
  const plan = structuredClone(study.shots[0].props);
  const [first, second] = plan.beats[1].content.diagrams!;
  second.focusAt = first.overlay.until - 1;
  // The first picture marks nothing, so its last frame is free.
  assert.equal(continuitySchema.safeParse(plan).success, true);
  Object.assign(first, { source: sum.source });
  assert.equal(continuitySchema.safeParse(plan).success, false);
  second.focusAt = first.overlay.until;
  assert.equal(continuitySchema.safeParse(plan).success, true);
});

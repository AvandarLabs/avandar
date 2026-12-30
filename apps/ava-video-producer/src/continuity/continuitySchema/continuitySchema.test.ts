import assert from "node:assert/strict";
import fs from "node:fs/promises";
import test from "node:test";
import productFilm from "../../../storyboards/explainers/film-ontology-to-product.json";
import film from "../../../storyboards/explainers/film-qetl-motion.json";
import morphStudy from "../../../storyboards/explainers/study-model-to-workspace.json";
import { storyboardSchema } from "../../storyboard/schema/schema";
import { continuitySchema, productSegmentSchema } from "./continuitySchema";

test("a shared-object handoff rejects changed identity", () => {
  const plan = structuredClone(film.shots[0].props);
  plan.beats[2].token!.label = "A different object";
  assert.equal(continuitySchema.safeParse(plan).success, false);
});
test("a product segment cannot outlive its adapter's authored state", () => {
  assert.equal(
    productSegmentSchema.safeParse({
      feature: "ontology",
      fromFrame: 0,
      toFrame: 700,
    }).success,
    false,
  );
});
test("native input is an explorer option that stays unset when omitted", () => {
  const segment = { feature: "explorer", mode: "query", toFrame: 329 };
  assert.equal("nativeInput" in productSegmentSchema.parse(segment), false);
  assert.equal(
    productSegmentSchema.parse({ ...segment, nativeInput: true }).nativeInput,
    true,
  );
  assert.equal(
    productSegmentSchema.safeParse({
      feature: "map",
      toFrame: 329,
      nativeInput: true,
    }).success,
    false,
  );
});
test("a continuity shot cannot truncate its last beat", () => {
  const plan = structuredClone(film);
  plan.shots[0].durationInFrames -= 1;
  assert.equal(storyboardSchema.safeParse(plan).success, false);
});
test("native-scale continuity products reject a different stage geometry", () => {
  const plan = structuredClone(productFilm);
  plan.width = 1920;
  plan.height = 1080;
  plan.delivery = { width: 1920, height: 1080 };
  assert.equal(storyboardSchema.safeParse(plan).success, false);
});

test("aperture reveals require an explicit origin inside the stage", () => {
  const plan = structuredClone(film.shots[0].props);
  plan.beats[1].transition = { kind: "aperture", frames: 24 };
  assert.equal(continuitySchema.safeParse(plan).success, false);
});

test("retiming an overlap moves downstream beat-relative narration with the picture", async () => {
  const { StoryboardTimeline: StoryboardTimelineFromImport } =
    await import("../../storyboard/schema/StoryboardTimeline");
  const plan = structuredClone(film);
  plan.narration = [
    {
      id: "relative",
      shotId: "explanation",
      beatId: "selection",
      startFrame: 40,
      endFrame: 140,
      text: "A question determines the required data.",
    },
  ];
  const original = storyboardSchema.parse(plan);
  plan.shots[0].props.beats[1].transition.frames += 6;
  plan.shots[0].durationInFrames -= 6;
  const changed = storyboardSchema.parse(plan);
  assert.equal(
    StoryboardTimelineFromImport.absoluteCues(changed)[0].startFrame,
    StoryboardTimelineFromImport.absoluteCues(original)[0].startFrame - 6,
  );
});

test("slower camera routes must fit the beat including their preserved holds", () => {
  const plan = continuitySchema.parse(film.shots[0].props);
  const content = plan.beats[1].content;
  assert.ok(content.kind === "stock");
  content.cameraOptions = { speed: 0.5, easing: "ease-in-out" };
  assert.equal(continuitySchema.safeParse(plan).success, false);
  plan.beats[1].duration += 100;
  assert.equal(continuitySchema.safeParse(plan).success, true);
});

test("transition presets shift beat-relative narration by their resolved overlap", async () => {
  const { StoryboardTimeline: StoryboardTimelineFromImport } =
    await import("../../storyboard/schema/StoryboardTimeline");
  const plan = storyboardSchema.parse(film);
  plan.narration = [
    {
      id: "relative",
      shotId: "explanation",
      beatId: "selection",
      startFrame: 40,
      endFrame: 140,
      text: "The question selects the data.",
    },
  ];
  const before = StoryboardTimelineFromImport.absoluteCues(plan)[0].startFrame;
  const shot = plan.shots[0];
  assert.ok(shot.scene === "continuity");
  shot.props.beats[1].transition.motion = { speed: 0.5 };
  shot.durationInFrames -= 24;
  const changed = storyboardSchema.parse(plan);
  assert.equal(
    StoryboardTimelineFromImport.absoluteCues(changed)[0].startFrame,
    before - 24,
  );
});

test("invalid camera speed returns validation errors instead of throwing", () => {
  const plan = continuitySchema.parse(film.shots[0].props);
  const content = plan.beats[1].content;
  assert.ok(content.kind === "stock");
  content.cameraOptions = { speed: 0 };
  assert.equal(continuitySchema.safeParse(plan).success, false);
});

test("invalid object speed returns validation errors instead of throwing", () => {
  const plan = continuitySchema.parse(film.shots[0].props);
  const content = plan.beats[1].content;
  assert.ok(content.kind === "stock");
  content.flight = {
    at: 20,
    duration: 24,
    dx: 300,
    dy: -60,
    rect: { x: 0, y: 0, width: 200, height: 100 },
    motion: { speed: 0 },
  };
  assert.equal(continuitySchema.safeParse(plan).success, false);
});

test("unordered camera keys return validation errors instead of throwing", () => {
  const plan = continuitySchema.parse(film.shots[0].props);
  const content = plan.beats[1].content;
  assert.ok(content.kind === "stock" && content.camera);
  content.camera[2].at = 1;
  assert.equal(continuitySchema.safeParse(plan).success, false);
});

test("a plan that still authors an accent is pointed at the theme", async () => {
  const plan = JSON.parse(
    await fs.readFile(
      new URL(
        "../../../storyboards/explainers/study-occlusion-wipe.json",
        import.meta.url,
      ),
      "utf8",
    ),
  );
  const props = { ...plan.shots[0].props, accent: "#f0ba83" };
  const result = continuitySchema.safeParse(props);
  assert.equal(result.success, false);
  assert.match(result.error?.issues[0]?.message ?? "", /theme/);
});

/** Fields to change on a two-beat study, by the part that holds them. */
type StudyPatch = Partial<
  Record<
    "plan" | "outgoing" | "outgoingToken" | "incoming" | "incomingToken",
    Record<string, unknown>
  >
>;
/** Parses the model-to-workspace study with its beats and plan patched. */
function _parseMorphStudy({
  plan = {},
  outgoing = {},
  outgoingToken = {},
  incoming = {},
  incomingToken = {},
}: Readonly<StudyPatch>) {
  const props = structuredClone(morphStudy.shots[0].props);
  const [first, second] = props.beats;
  return continuitySchema.safeParse({
    ...props,
    ...plan,
    beats: [
      {
        ...first,
        ...outgoing,
        token: { ...first.token, ...outgoingToken },
      },
      {
        ...second,
        ...incoming,
        token: { ...second.token, ...incomingToken },
      },
    ],
  });
}

/** A 30-frame morph played at a speed. */
function _makeSlowMorph(speed: number): Record<string, unknown> {
  return { transition: { kind: "morph", frames: 30, motion: { speed } } };
}

test("a slowed handoff keeps its outline clearance when the product still finishes", () => {
  const result = _parseMorphStudy({
    incoming: _makeSlowMorph(0.6),
    incomingToken: { outlineClearBy: 47 },
  });
  assert.ok(result.success, result.error?.message);
});

test("an invalid handoff speed is reported instead of thrown with an outline clearance", () => {
  const result = _parseMorphStudy({
    incoming: _makeSlowMorph(0),
    incomingToken: { outlineClearBy: 47 },
  });
  assert.equal(result.success, false);
});

test("a plan without presentation options leaves every one of them unset", () => {
  const plan = continuitySchema.parse(morphStudy.shots[0].props);
  assert.equal("evidenceRail" in plan, false);
  plan.beats.forEach((beat) => {
    assert.equal("titleClearBefore" in beat, false, beat.id);
    assert.equal("opensOn" in beat.transition, false, beat.id);
    assert.deepEqual(
      Object.keys(beat.token ?? {}).sort(),
      ["anchor", "appearance", "label"],
      beat.id,
    );
  });
});

test("a morph keeps its authored title, object and evidence clearances", () => {
  const evidenceRail = { x: 380, y: 11, width: 1160, height: 35 };
  const opensOn = { x: 250, y: 580, width: 1258, height: 63 };
  const result = _parseMorphStudy({
    plan: { evidenceRail },
    outgoing: { titleClearBefore: 6 },
    outgoingToken: {
      anchor: { x: 84, y: 258, width: 792, height: 40 },
      appearBefore: 60,
      followsCamera: true,
    },
    incoming: { transition: { kind: "morph", frames: 30, opensOn } },
    incomingToken: { labelFadeOutBy: 9, outlineClearBy: 47 },
  });
  assert.ok(result.success, result.error?.message);
  assert.deepEqual(result.data.evidenceRail, evidenceRail);
  const [outgoing, incoming] = result.data.beats;
  assert.equal(outgoing.titleClearBefore, 6);
  assert.equal(outgoing.token?.appearBefore, 60);
  assert.equal(outgoing.token?.followsCamera, true);
  assert.deepEqual(incoming.transition.opensOn, opensOn);
  assert.equal(incoming.token?.labelFadeOutBy, 9);
  assert.equal(incoming.token?.outlineClearBy, 47);
});

test("a filled label may clear, box and words, while its beat plays", () => {
  const clocks = { labelFadeOutBy: 90, outlineClearBy: 90 };
  const result = _parseMorphStudy({ outgoingToken: clocks });
  assert.ok(result.success, result.error?.message);
  const { token } = result.data.beats[0];
  assert.equal(token?.appearance, "label");
  assert.equal(token?.outlineClearBy, 90);
});

[
  {
    name: "a title clearance on a product beat is rejected because it draws no title",
    patch: { incoming: { titleClearBefore: 6 } },
    message: /draw no title/,
  },
  {
    name: "a title clearance longer than its beat is rejected",
    patch: { outgoing: { titleClearBefore: 215 } },
    message: /reading hold/,
  },
  {
    name: "an outline that clears before its handoff lands is rejected",
    patch: { incomingToken: { outlineClearBy: 30 } },
    message: /must land/,
  },
  {
    name: "a slowed handoff that leaves the product no time to finish is rejected",
    patch: {
      incoming: _makeSlowMorph(0.5),
      incomingToken: { outlineClearBy: 47 },
    },
    message: /declared final state/,
  },
  {
    name: "bounds that follow the camera are rejected outside the diagram",
    patch: {
      outgoingToken: {
        followsCamera: true,
        anchor: { x: 418.52, y: 440.54, width: 762.96, height: 38.53 },
      },
    },
    message: /fit the 960 by 600 diagram/,
  },
  {
    name: "only a morph can open on authored bounds",
    patch: {
      incoming: {
        transition: {
          kind: "handoff",
          frames: 30,
          opensOn: { x: 250, y: 580, width: 1258, height: 63 },
        },
      },
    },
    message: /Only a morph/,
  },
  {
    name: "an object cannot follow a camera on a product beat",
    patch: { incomingToken: { followsCamera: true } },
    message: /camera to follow/,
  },
  {
    name: "a label that clears before its handoff lands is rejected",
    patch: { incomingToken: { appearance: "label", outlineClearBy: 30 } },
    message: /must land/,
  },
  {
    name: "a label that clears after its beat is rejected",
    patch: { outgoingToken: { outlineClearBy: 241 } },
    message: /clear within its beat/,
  },
  {
    name: "an object carried in from the previous beat cannot appear late",
    patch: { incomingToken: { appearBefore: 60 } },
    message: /carried in/,
  },
  {
    name: "an object cannot start appearing before its own beat",
    patch: { outgoingToken: { appearBefore: 211 } },
    message: /before its beat/,
  },
  {
    name: "an evidence rail outside the stage is rejected",
    patch: {
      plan: { evidenceRail: { x: 900, y: 11, width: 800, height: 35 } },
    },
    message: /fit the stage/,
  },
].forEach(({ name, patch, message }) => {
  test(name, () => {
    const result = _parseMorphStudy(patch);
    assert.equal(result.success, false);
    assert.match(result.error.issues[0].message, message);
  });
});

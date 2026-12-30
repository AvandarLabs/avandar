/*
 * Which stock frame a beat draws, and when its camera leaves. A held diagram is
 * compared with the same beat without a clock, on the frame that samples the
 * same stock frame.
 */
import "../../../tests/helpers/registerRemotionTestHooks";
import assert from "node:assert/strict";
import test from "node:test";
import { prop } from "@avandar/utils";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import apertureStudy from "../../../storyboards/explainers/study-aperture-detail.json";
import type { ContinuityBeat } from "../continuitySchema/continuitySchema";
// Loaded after the hooks register, so every renderer gets the test Remotion.
const { continuitySchema } =
  await import("../continuitySchema/continuitySchema");
const { ContinuityBeatView } = await import("./ContinuityBeatView");
const { getReleasedContentFromBeat } =
  await import("./getReleasedContentFromBeat");
const { CameraTrack } =
  await import("../../motion-components/CameraTrack/CameraTrack");
const { VideoThemeScope } =
  await import("../../videoTheme/VideoThemeScope/VideoThemeScope");

type StockContent = Extract<ContinuityBeat["content"], { kind: "stock" }>;
type BeatOptions = {
  camera?: StockContent["camera"];
  cameraOptions?: StockContent["cameraOptions"];
  clock?: StockContent["clock"];
  transition?: Partial<ContinuityBeat["transition"]>;
};

/**
 * The study's mapping beat as a scene plays it, with a still camera unless the
 * test gives it a route, so only its clock moves it.
 */
function _makeMappingBeat({
  camera,
  cameraOptions,
  clock,
  transition = {},
}: Readonly<BeatOptions>): ContinuityBeat {
  const beat = continuitySchema.parse(
    structuredClone(apertureStudy.shots[0].props),
  ).beats[1];
  assert.ok(beat.content.kind === "stock");
  const played = {
    ...beat,
    transition: { ...beat.transition, ...transition },
    content: { ...beat.content, camera, cameraOptions, clock },
  };
  return { ...played, content: getReleasedContentFromBeat(played) };
}

/** The beat's diagram as drawn on one of its frames. */
function _drawDiagram(
  options: Readonly<BeatOptions & { frame: number }>,
): string {
  Object.assign(globalThis, { __testFrame: options.frame });
  const markup = renderToStaticMarkup(
    createElement(
      VideoThemeScope,
      { patches: [] },
      createElement(ContinuityBeatView, {
        beat: _makeMappingBeat(options),
        accent: "$color.accent",
      }),
    ),
  );
  return markup.slice(markup.indexOf("continuityContentGraphic"));
}

/** The frame on which a beat without a clock draws a stock frame. */
function _getUnheldFrame(stockFrame: number): number {
  return (stockFrame - 12) / 0.85;
}

const CLOCK = { holdFrame: 39, releaseAt: 24 };

test("a beat without a clock still draws the shared sample", () => {
  const drawn = _drawDiagram({ frame: 20 });
  assert.notEqual(drawn, _drawDiagram({ frame: 40 }));
  // A hold on the frame that the shared sample reaches draws the same still.
  const clock = { holdFrame: 29, releaseAt: 60 };
  assert.equal(drawn, _drawDiagram({ frame: 20, clock }));
});

test("a held diagram draws its hold through the overlap, then plays on", () => {
  const held = _drawDiagram({ frame: _getUnheldFrame(39) });
  [0, 11.5, 23, 24].forEach((frame) => {
    assert.equal(_drawDiagram({ frame, clock: CLOCK }), held, `f${frame}`);
  });
  assert.equal(
    _drawDiagram({ frame: 44, clock: CLOCK }),
    _drawDiagram({ frame: _getUnheldFrame(56) }),
  );
});

[
  { name: "a 36-frame", transition: { frames: 36 }, overlap: 36 },
  { name: "a half-speed", transition: { motion: { speed: 0.5 } }, overlap: 48 },
].forEach(({ name, transition, overlap }) => {
  test(`${name} overlap holds the diagram until it has finished`, () => {
    const held = _drawDiagram({ frame: _getUnheldFrame(39) });
    assert.equal(
      _drawDiagram({ frame: overlap, clock: CLOCK, transition }),
      held,
    );
    assert.equal(
      _drawDiagram({ frame: overlap + 20, clock: CLOCK, transition }),
      _drawDiagram({ frame: _getUnheldFrame(56) }),
    );
  });
});

test("a shorter overlap keeps the authored release", () => {
  const transition = { motion: { speed: 2 } };
  assert.equal(
    _drawDiagram({ frame: 24, clock: CLOCK, transition }),
    _drawDiagram({ frame: _getUnheldFrame(39) }),
  );
});

/** A move that leaves its first view on the frame the diagram is released. */
const CAMERA: NonNullable<StockContent["camera"]> = [
  { at: 0, x: 480, y: 300, zoom: 1, ease: "glide" },
  { at: 24, x: 480, y: 300, zoom: 1, ease: "glide" },
  { at: 54, x: 600, y: 340, zoom: 1.4, ease: "glide" },
];

[
  { name: "the authored", transition: {}, delay: 0 },
  { name: "a double-speed", transition: { motion: { speed: 2 } }, delay: 0 },
  { name: "a 36-frame", transition: { frames: 36 }, delay: 12 },
  { name: "a half-speed", transition: { motion: { speed: 0.5 } }, delay: 24 },
].forEach(({ name, transition, delay }) => {
  test(`${name} overlap delays a held diagram's camera ${delay} frames`, () => {
    const { content } = _makeMappingBeat({
      camera: CAMERA,
      clock: CLOCK,
      transition: { focus: undefined, ...transition },
    });
    assert.ok(content.kind === "stock");
    const getPlayedPose = (frame: number) => {
      return CameraTrack.getPose({ keys: content.camera, frame });
    };
    const getAuthoredPose = (frame: number) => {
      return CameraTrack.getPose({ keys: CAMERA, frame });
    };
    [0, 24, 30, 39, 54, 70].forEach((frame) => {
      assert.deepEqual(
        getPlayedPose(frame + delay),
        getAuthoredPose(frame),
        `f${frame}`,
      );
    });
    assert.deepEqual(getPlayedPose(delay / 2), getAuthoredPose(0));
  });
});

/** Views that a route holds or moves between, by their zoom. */
function _makeRoute(
  stops: ReadonlyArray<readonly [at: number, zoom: number]>,
): NonNullable<StockContent["camera"]> {
  return stops.map(([at, zoom]) => {
    return { at, x: 480, y: 300, zoom, ease: "glide" };
  });
}

/** A detail held to frame 10, widened by 24, held to 60, then a push. */
const WIDENING = _makeRoute([
  [0, 1.5],
  [10, 1.5],
  [24, 1.2],
  [60, 1.2],
  [90, 1.4],
]);

[
  { name: "as authored", transition: {}, stops: [0, 10, 24, 60, 90] },
  {
    name: "at double speed",
    transition: { motion: { speed: 2 } },
    stops: [0, 5, 12, 48, 78],
  },
  {
    name: "at half speed",
    transition: { motion: { speed: 0.5 } },
    stops: [0, 20, 48, 84, 114],
  },
  {
    name: "with 36 frames at 1.5 speed",
    transition: { frames: 36, motion: { speed: 1.5 } },
    stops: [0, 10, 24, 60, 90],
  },
  {
    name: "with a camera at half speed",
    transition: {},
    cameraOptions: { speed: 0.5 },
    stops: [0, 10, 24, 60, 120],
  },
  {
    name: "at double speed with a deliberate camera",
    transition: { motion: { speed: 2 } },
    cameraOptions: { preset: "deliberate" as const },
    stops: [0, 5, 12, 48, 168],
  },
  {
    name: "with a move across its end and a camera at half speed",
    camera: _makeRoute([
      [0, 1.5],
      [40, 1.2],
    ]),
    transition: { motion: { speed: 2 } },
    cameraOptions: { speed: 0.5 },
    stops: [0, 44],
  },
  {
    name: "with a hold across its end and a camera at half speed",
    camera: _makeRoute([
      [0, 1.5],
      [40, 1.5],
      [50, 1.2],
    ]),
    transition: { frames: 36 },
    cameraOptions: { speed: 0.5 },
    stops: [0, 52, 72],
  },
  {
    name: "at double speed before a later release",
    clock: { ...CLOCK, releaseAt: 40 },
    transition: { motion: { speed: 2 } },
    stops: [0, 5, 12, 48, 78],
  },
].forEach((testCase) => {
  const { name, camera = WIDENING, clock = CLOCK, stops } = testCase;
  const { cameraOptions, transition } = testCase;
  test(`a camera arrives with an aperture that pauses ${name}`, () => {
    const { content } = _makeMappingBeat({
      camera,
      cameraOptions,
      clock,
      transition,
    });
    assert.ok(content.kind === "stock" && content.camera);
    const played = CameraTrack.retime({
      keys: content.camera,
      options: content.cameraOptions,
    });
    assert.deepEqual(played.map(prop("at")), stops);
    assert.deepEqual(played.map(prop("zoom")), camera.map(prop("zoom")));
  });
});

test("a camera that arrives with an aperture keeps its easing and shutter", () => {
  const { content } = _makeMappingBeat({
    camera: WIDENING,
    cameraOptions: { easing: "linear", shutterAngle: 90, speed: 0.5 },
    clock: CLOCK,
  });
  assert.ok(content.kind === "stock");
  assert.deepEqual(content.cameraOptions, {
    easing: "linear",
    shutterAngle: 90,
    speed: 1,
  });
});

test("a camera keeps its first view while an unreleased aperture opens", () => {
  const { content } = _makeMappingBeat({
    camera: _makeRoute([
      [0, 1.5],
      [30, 1.2],
    ]),
    clock: { ...CLOCK, releaseAt: 0 },
  });
  assert.ok(content.kind === "stock");
  assert.deepEqual(content.camera!.map(prop("at")), [0, 24, 54]);
});

test("a diagram without a clock keeps its camera under a long overlap", () => {
  const { content } = _makeMappingBeat({
    camera: CAMERA,
    transition: { frames: 36 },
  });
  assert.ok(content.kind === "stock");
  assert.equal(content.camera, CAMERA);
});

/*
 * What the two body-only studies share: their clocks and captions, a title
 * swap without mixed glyphs, and frames that do not depend on the last seek.
 */
import "../../../../tests/helpers/registerRemotionTestHooks";
import "./registerPresentationHooks";
import assert from "node:assert/strict";
import test from "node:test";
import { propGt } from "@avandar/utils";
import { renderToStaticMarkup } from "react-dom/server";
import apertureStudy from "../../../../storyboards/explainers/study-aperture-detail.json";
import wipeStudy from "../../../../storyboards/explainers/study-occlusion-wipe.json";
import { mountInDom } from "../../../../tests/helpers/mountInDom/mountInDom";
import { parseThemedMarkup } from "../../../../tests/helpers/parseThemedMarkup/parseThemedMarkup";
import { listFrames } from "../../../__tests__/ContinuityToken.fixtures";
import type { StudyScene } from "./bodyTransitionStudies.fixtures";
// Loaded after the hooks register, so every renderer gets the test Remotion.
const { STUDY_OVERLAPS, makeSceneElement, makeStudyScene } =
  await import("./bodyTransitionStudies.fixtures");
const { getBeatClip, parseScene } = await import("./drawnStudyScene.fixtures");
const { ContinuityTimeline } =
  await import("../../ContinuityTimeline/ContinuityTimeline");
const { storyboardSchema, StoryboardTimeline } =
  await import("../../../storyboard/schema/schema");

const STUDIES = [
  { name: "aperture-detail", study: apertureStudy },
  { name: "occlusion-wipe", study: wipeStudy },
];

type Title = { text: string; opacity: number; inLane: boolean };

/** Every title a frame draws, and whether a transition can clip it. */
function _getTitles({
  scene,
  frame,
}: Readonly<{ scene: StudyScene; frame: number }>): Title[] {
  const document = parseThemedMarkup(
    renderToStaticMarkup(makeSceneElement({ scene, frame })),
  );
  return Array.from(document.querySelectorAll("header")).map((header) => {
    return {
      text: header.textContent!,
      opacity: Number(header.style.opacity || 1),
      inLane: header.closest("[data-continuity-beat]") === null,
    };
  });
}

/**
 * Never two titles, none a transition can cut, and only the whole words of
 * one beat, around the overlap.
 */
function _assertWholeTitles(scene: Readonly<StudyScene>): void {
  const [outgoing, incoming] = scene.plan.beats.map(({ title, subtitle }) => {
    return `${title}${subtitle}`;
  });
  const until = scene.start + scene.overlap;
  listFrames({ from: scene.start - 12, until: until + 13 }).forEach((frame) => {
    const visible = _getTitles({ scene, frame }).filter(propGt("opacity", 0));
    assert.ok(visible.length <= 1, `f${frame}: ${visible.length} titles`);
    const isOverlapping = frame >= scene.start && frame < until;
    visible.forEach(({ inLane, text }) => {
      assert.equal(inLane, isOverlapping, `f${frame}`);
      assert.equal(text, frame < scene.start ? outgoing : incoming);
    });
  });
}

/** Frames in the order a viewer might seek them: on, back, and around. */
const SEEK_FORWARD = [
  180, 198, 204, 216, 217, 222, 228, 234, 239, 240, 252, 300, 455,
];
const SEEKS = [
  ...SEEK_FORWARD,
  ...[...SEEK_FORWARD].reverse(),
  230,
  0,
  330,
  219,
];

STUDIES.forEach(({ name, study }) => {
  test(`${name} keeps its length, beat starts and caption windows`, () => {
    const storyboard = storyboardSchema.parse(structuredClone(study));
    const { plan } = makeStudyScene({ study });
    assert.equal(storyboard.id, name);
    assert.equal(StoryboardTimeline.durationInFrames(storyboard), 456);
    assert.deepEqual(ContinuityTimeline.getContinuityTimeline(plan.beats), [
      { start: 0, end: 240 },
      { start: 216, end: 456 },
    ]);
    const cues = StoryboardTimeline.absoluteCues(storyboard).map((cue) => {
      return [cue.startFrame, cue.endFrame];
    });
    assert.deepEqual(cues, [
      [15, 205],
      [255, 421],
    ]);
  });

  STUDY_OVERLAPS.forEach(({ name: length, transition, overlap }) => {
    [true, false].forEach((cameraMotion) => {
      const camera = cameraMotion ? "on" : "off";
      test(`${name} swaps whole titles at ${length}, camera ${camera}`, () => {
        const changes = { cameraMotion, transition };
        _assertWholeTitles(makeStudyScene({ study, overlap, changes }));
      });
    });
  });

  test(`${name} draws the same frame however it is reached`, async (context) => {
    const scene = makeStudyScene({ study });
    const { draw, drawFresh } = mountInDom(context);
    const reportError = context.mock.method(console, "error");
    for (const frame of SEEKS) {
      const element = makeSceneElement({ scene, frame });
      // One tree is seeked, so its draws have to follow each other.
      // react-doctor-disable-next-line async-await-in-loop
      const seeked = await draw(element);
      assert.equal(seeked, await drawFresh(element), `f${frame}`);
      // The tree that is seeked draws the transition's clip, not only beats.
      if (frame >= scene.start) {
        const drawn = parseScene({ scene, markup: seeked });
        const clip = getBeatClip({ drawn, beatIndex: 1 });
        assert.match(clip, /^(?:circle|inset)\(/, `f${frame}`);
      }
    }
    assert.equal(reportError.mock.callCount(), 0);
  });
});

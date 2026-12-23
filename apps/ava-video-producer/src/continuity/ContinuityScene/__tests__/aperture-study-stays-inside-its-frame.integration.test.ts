/*
 * The aperture study's framing: the area a theme leaves for the diagrams shows
 * the whole network until the circle opens, the circle cuts no label of the
 * mapping while it pauses, and the whole mapping is there as the overlap ends.
 */
import "../../../../tests/helpers/registerRemotionTestHooks";
import "./registerPresentationHooks";
import assert from "node:assert/strict";
import test from "node:test";
import { listFrames } from "../../ContinuityToken/ContinuityToken.fixtures";
import type { Bounds, StudyScene } from "./bodyTransitionStudies.fixtures";
// Loaded after the hooks register, so every renderer gets the test Remotion.
const { getBodyBounds, getStagePaint, isWithin } =
  await import("./bodyTransitionStudies.fixtures");
const { getDistances } = await import("./drawnStudyScene.fixtures");
const { THEMED_SCENES, VARIANT_SCENES, listOpenings } =
  await import("./apertureStudy.fixtures");
const { getReleasedContentFromBeat } =
  await import("../../ContinuityBeatView/getReleasedContentFromBeat");

/** Every label and box of a beat's frame is inside the diagrams' area. */
function _assertWhole(
  options: Readonly<{
    scene: StudyScene;
    beatIndex: number;
    beatFrame: number;
  }>,
): void {
  const { labels, boxes } = getStagePaint(options);
  const outer = getBodyBounds(options.scene);
  assert.ok(labels.length > 0 && boxes.length > 0, "nothing is drawn");
  const marks: ReadonlyArray<Bounds & { label?: string }> = [
    ...labels,
    ...boxes,
  ];
  marks.forEach((inner) => {
    assert.ok(
      isWithin({ inner, outer }),
      `f${options.beatFrame}: ${JSON.stringify(inner)}`,
    );
  });
}

/** The beat frame from which the mapping is traced. */
function _getReleaseFrame({ plan }: StudyScene): number {
  const content = getReleasedContentFromBeat(plan.beats[1]);
  assert.ok(content.kind === "stock" && content.clock);
  return content.clock.releaseAt;
}

/** The overlap's frames on which the circle holds one radius. */
function _listHeldFrames(scene: StudyScene): number[] {
  const { from, until } = scene.plan.beats[1].transition.focus!;
  const frames = listFrames({ from: 0, until: scene.overlap });
  return frames.filter((frame) => {
    const part = frame / scene.overlap;
    return part >= from && part <= until;
  });
}

[...VARIANT_SCENES, ...THEMED_SCENES].forEach(({ name, scene }) => {
  test(`the whole network is in the frame until the circle opens ${name}`, () => {
    [...listFrames({ from: 0, until: scene.start }), scene.start]
      .filter((frame) => {
        return frame % 12 === 0 || frame >= scene.start - 1;
      })
      .forEach((beatFrame) => {
        _assertWhole({ scene, beatIndex: 0, beatFrame });
      });
  });

  test(`the whole mapping is in the frame once the overlap ends ${name}`, () => {
    const from = scene.overlap;
    listFrames({ from, until: 240 })
      .filter((frame) => {
        return frame < from + 3 || frame % 12 === 0;
      })
      .forEach((beatFrame) => {
        _assertWhole({ scene, beatIndex: 1, beatFrame });
      });
    // Authored for an overlap of 24 frames, and later for a longer one.
    assert.equal(_getReleaseFrame(scene), Math.max(24, from));
  });

  test(`the pausing circle cuts no label of the mapping ${name}`, () => {
    const openings = listOpenings(scene);
    const held = _listHeldFrames(scene);
    assert.ok(held.length >= 4, `${held.length} frames`);
    held.forEach((beatFrame) => {
      const { radius, ...from } = openings[beatFrame];
      const { labels } = getStagePaint({ scene, beatIndex: 1, beatFrame });
      labels.forEach(({ label, ...to }) => {
        const { nearest, farthest } = getDistances({ from, to });
        assert.ok(
          nearest >= radius || farthest <= radius,
          `f${beatFrame}: ${label} from ${nearest} to ${farthest}, r ${radius}`,
        );
      });
    });
  });
});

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
import type { StudyScene } from "./bodyTransitionStudies.fixtures";
// Loaded after the hooks register, so every renderer gets the test Remotion.
const {
  THEMED_SCENES,
  VARIANT_SCENES,
  assertMappingIsWhole,
  assertPauseCutsNoLabel,
  assertWhole,
} = await import("./apertureStudy.fixtures");
const { getReleasedContentFromBeat } =
  await import("../../ContinuityBeatView/getReleasedContentFromBeat");

/** The beat frame from which the mapping is traced. */
function _getReleaseFrame({ plan }: Readonly<StudyScene>): number {
  const content = getReleasedContentFromBeat(plan.beats[1]);
  assert.ok(content.kind === "stock" && content.clock);
  return content.clock.releaseAt;
}

[...VARIANT_SCENES, ...THEMED_SCENES].forEach(({ name, scene }) => {
  test(`the whole network is in the frame until the circle opens ${name}`, () => {
    [...listFrames({ from: 0, until: scene.start }), scene.start]
      .filter((frame) => {
        return frame % 12 === 0 || frame >= scene.start - 1;
      })
      .forEach((beatFrame) => {
        assertWhole({ scene, beatIndex: 0, beatFrame });
      });
  });

  test(`the whole mapping is in the frame once the overlap ends ${name}`, () => {
    assertMappingIsWhole(scene);
    // Authored for an overlap of 24 frames, and later for a longer one.
    assert.equal(_getReleaseFrame(scene), Math.max(24, scene.overlap));
  });

  test(`the pausing circle cuts no label of the mapping ${name}`, () => {
    assertPauseCutsNoLabel(scene);
  });
});

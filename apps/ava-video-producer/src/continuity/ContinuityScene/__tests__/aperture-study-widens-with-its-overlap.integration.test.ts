/*
 * The aperture study's pull-back: however fast a theme moves its cameras and
 * its transitions, the mapping holds its detail while the circle pauses, and
 * all of it is in the frame from the end of the overlap on.
 */
import "../../../../tests/helpers/registerRemotionTestHooks";
import "./registerPresentationHooks";
import test from "node:test";
// Loaded after the hooks register, so every renderer gets the test Remotion.
const { assertMappingIsWhole, assertPauseCutsNoLabel, makeCameraScenes } =
  await import("./apertureStudy.fixtures");

makeCameraScenes().forEach(({ name, scene }) => {
  test(`the whole mapping is in the frame once the overlap ends ${name}`, () => {
    assertMappingIsWhole(scene);
  });

  test(`the pausing circle cuts no label of the mapping ${name}`, () => {
    assertPauseCutsNoLabel(scene);
  });
});

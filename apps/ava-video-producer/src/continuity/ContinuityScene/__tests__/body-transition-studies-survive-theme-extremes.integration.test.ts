/*
 * The two body-only studies whose edge crosses the diagrams, an aperture and a
 * wipe, at the edges of what a theme may set.
 */
import "../../../../tests/helpers/registerRemotionTestHooks";
import apertureStudy from "../../../../storyboards/explainers/study-aperture-detail.json";
import wipeStudy from "../../../../storyboards/explainers/study-occlusion-wipe.json";
// Loaded after the hooks register, so every renderer gets the test Remotion.
const { testStudiesUnderThemeExtremes } =
  await import("./testStudiesUnderThemeExtremes");

testStudiesUnderThemeExtremes([apertureStudy, wipeStudy]);

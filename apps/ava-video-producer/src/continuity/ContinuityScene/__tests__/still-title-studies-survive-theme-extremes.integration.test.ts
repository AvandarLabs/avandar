/*
 * The two body-only studies whose diagrams move or dissolve whole, at the edges
 * of what a theme may set.
 */
import "../../../../tests/helpers/registerRemotionTestHooks";
import dissolveStudy from "../../../../storyboards/explainers/study-graphic-match.json";
import spatialStudy from "../../../../storyboards/explainers/study-spatial-continuation.json";
// Loaded after the hooks register, so every renderer gets the test Remotion.
const { testStudiesUnderThemeExtremes } =
  await import("./testStudiesUnderThemeExtremes");

testStudiesUnderThemeExtremes([spatialStudy, dissolveStudy]);

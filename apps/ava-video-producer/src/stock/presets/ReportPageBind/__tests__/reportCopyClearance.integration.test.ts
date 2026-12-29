/** Every word stays inside its own paper and clear of whatever paints later. */
import test from "node:test";
import { assertClearCopy } from "./assertClearCopy";
import { canDraw, getFrames, getReportFrame, INPUTS } from "./reportStage";

const BUILT_IN_THEMES = [
  "classic",
  "avandar",
  "figtree-studio",
  "inter-studio",
];

BUILT_IN_THEMES.forEach((themeName) => {
  test(`every word is inside its own paper from first paint under ${themeName}`, () => {
    Object.entries(INPUTS).forEach(([name, input]) => {
      if (!canDraw({ themeName, inputName: name })) {
        return;
      }
      getFrames({ from: 12, to: 166, step: 2 }).forEach((frame) => {
        const report = getReportFrame({ input, frame, themeName });
        assertClearCopy({ report, context: `${name} f${frame}` });
      });
    });
  });
});

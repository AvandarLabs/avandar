/** Seeking inside one mounted report matches drawing each frame alone. */
import assert from "node:assert/strict";
import test from "node:test";
import { mountReportInDom } from "./mountReportInDom";
import { INPUTS, makeReportElement, type ThemeName } from "./reportStage";

/** Forward, backward and scattered seeks across every cue. */
const SEEKS = [
  12, 22, 43, 60.5, 73, 81, 91, 110.25, 132, 150, 167, 131, 90, 72, 42, 21, 11,
  140, 30, 118, 66, 132, 80, 0, 179,
];

test("one mounted report seeks to the same picture as a fresh drawing", async (context) => {
  const report = mountReportInDom(context);
  const visits = (["classic", "slow", "figtree-studio"] as ThemeName[]).flatMap(
    (themeName) => {
      return ["default", "dense", "changed"].flatMap((inputName) => {
        return SEEKS.map((frame) => {
          return { themeName, inputName, frame };
        });
      });
    },
  );
  await visits.reduce(async (previous, { themeName, inputName, frame }) => {
    await previous;
    const element = makeReportElement({
      frame,
      input: INPUTS[inputName],
      themeName,
    });
    assert.equal(
      await report.draw(element),
      await report.drawFresh(element),
      `${inputName} f${frame} under ${themeName}`,
    );
  }, Promise.resolve());
});

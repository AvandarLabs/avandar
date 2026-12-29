/** Seeking inside one mounted scene matches drawing each frame alone. */
import assert from "node:assert/strict";
import test from "node:test";
import { mountReportInDom } from "../../ReportPageBind/__tests__/mountReportInDom";
import { INPUTS, makeBallotsElement } from "./ballotStage";

/** Forward, backward and scattered seeks across every cue. */
const SEEKS = [
  12, 20, 36, 43.5, 50, 71, 76, 80, 91.25, 104, 117, 122, 139.5, 145, 167, 144,
  121, 100, 84, 70, 38, 19, 0, 130, 45, 113, 60, 150, 77, 179,
];

test("one mounted count seeks to the same picture as a fresh drawing", async (context) => {
  const stage = mountReportInDom(context);
  const visits = (
    [
      ["classic", "default"],
      ["classic", "mixed"],
      ["slow-tempo", "dense"],
      ["wildest-lines", "changed"],
    ] as const
  ).flatMap(([themeName, inputName]) => {
    return SEEKS.map((frame) => {
      return { themeName, inputName, frame };
    });
  });
  await visits.reduce(async (previous, { themeName, inputName, frame }) => {
    await previous;
    const element = makeBallotsElement({
      frame,
      input: INPUTS[inputName],
      themeName,
    });
    assert.equal(
      await stage.draw(element),
      await stage.drawFresh(element),
      `${inputName} f${frame} under ${themeName}`,
    );
  }, Promise.resolve());
});

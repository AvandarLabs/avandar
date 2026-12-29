/** Seeking inside one mounted clip matches drawing each frame alone. */
import assert from "node:assert/strict";
import test from "node:test";
import { mountSedimentInDom } from "./mountSedimentInDom";
import { INPUTS, makeSedimentElement } from "./sedimentStage";

/** Forward, backward and scattered seeks across every cue. */
const SEEKS = [
  0, 28, 41.5, 55, 56, 58.25, 70, 79, 83, 84, 94, 102, 111, 112, 150, 167, 111,
  101, 83, 70, 55, 54, 28, 0, 140, 62, 98, 33, 112, 76.75, 179,
];

test("one mounted clip seeks to the same picture as a fresh drawing", async (context) => {
  const clip = mountSedimentInDom(context);
  const visits = ["classic", "slow-tempo", "wildest-lines"].flatMap(
    (themeName) => {
      return ["default", "stone-bund-0-false", "dense"].flatMap((inputName) => {
        return SEEKS.map((frame) => {
          return { themeName, inputName, frame };
        });
      });
    },
  );
  await visits.reduce(async (previous, { themeName, inputName, frame }) => {
    await previous;
    const element = makeSedimentElement({
      frame,
      input: INPUTS[inputName],
      themeName,
    });
    assert.equal(
      await clip.draw(element),
      await clip.drawFresh(element),
      `${inputName} f${frame} under ${themeName}`,
    );
  }, Promise.resolve());
});

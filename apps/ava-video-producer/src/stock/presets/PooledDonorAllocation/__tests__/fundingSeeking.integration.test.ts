/** A frame looks the same however a player got there. */
import assert from "node:assert/strict";
import test from "node:test";
import { mountSessionInDom } from "../../VaccinationSessionBalance/__tests__/VaccinationSessionBalance.test/mountSessionInDom";
import { INPUTS } from "./fundingInputs";
import { makeElement } from "./fundingStage";

/** Every step of the clip, in the order it is played in. */
const FORWARD = [
  0, 12, 32, 33, 36, 42.5, 48, 53, 58, 62, 66, 68, 74, 78, 80, 86, 90, 101, 106,
  112, 127, 150, 179,
];
const SCRAMBLED = [101, 12, 150, 36, 78, 53, 127, 68, 0, 62];

["default", "three requests"].forEach((name) => {
  test(`one mounted tree draws what a new one draws, in any order: ${name}`, async (context) => {
    const mounted = mountSessionInDom(context);
    const played = new Map<number, string>();
    const frames = [...FORWARD, ...[...FORWARD].reverse(), ...SCRAMBLED];
    await frames.reduce(async (earlier, frame) => {
      await earlier;
      const element = makeElement({ frame, input: INPUTS[name] });
      const retained = await mounted.draw(element);
      assert.equal(retained, await mounted.drawFresh(element), `f${frame}`);
      const first = played.get(frame) ?? retained;
      assert.equal(retained, first, `f${frame} looks different after seeking`);
      played.set(frame, first);
    }, Promise.resolve());
  });
});

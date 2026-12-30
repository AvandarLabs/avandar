/** A frame looks the same however a player got there. */
import assert from "node:assert/strict";
import test from "node:test";
import { mountSessionInDom } from "../../VaccinationSessionBalance/__tests__/VaccinationSessionBalance.test/mountSessionInDom";
import { NAMED_INPUTS, serviceStage } from "./servicePaint/serviceStage";

/** Every step of the clip, in the order it is played in. */
const FORWARD = [
  0, 12, 24, 28, 30, 37, 43, 44, 49, 56, 70, 77, 78, 86, 92, 98, 104, 110, 115,
  116, 150, 179,
];
const SCRAMBLED = [104, 12, 150, 30, 77, 56, 116, 24, 86, 0, 43];

["default", "changed"].forEach((name) => {
  test(`one mounted tree draws what a new one draws, in any order: ${name}`, async (context) => {
    const mounted = mountSessionInDom(context);
    const played = new Map<number, string>();
    const frames = [...FORWARD, ...[...FORWARD].reverse(), ...SCRAMBLED];
    await frames.reduce(async (earlier, frame) => {
      await earlier;
      const input = NAMED_INPUTS[name];
      const element = serviceStage.makeElement({ frame, input });
      const retained = await mounted.draw(element);
      assert.equal(retained, await mounted.drawFresh(element), `f${frame}`);
      // What a component keeps outside of itself is the same for both trees,
      // so each frame also has to look as it did when it was first played.
      const first = played.get(frame) ?? retained;
      assert.equal(retained, first, `f${frame} looks different after seeking`);
      played.set(frame, first);
    }, Promise.resolve());
  });
});

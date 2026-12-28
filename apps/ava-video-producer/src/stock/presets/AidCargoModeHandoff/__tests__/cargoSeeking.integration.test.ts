/** A frame looks the same however a player got there. */
import assert from "node:assert/strict";
import test from "node:test";
import { mountSessionInDom } from "../../VaccinationSessionBalance/__tests__/VaccinationSessionBalance.test/mountSessionInDom";
import { INPUTS } from "./cargoInputs";
import { makeElement } from "./cargoStage";

/** Every step of the clip, in the order it is played in. */
const FORWARD = [
  0, 12, 32, 33, 36, 42, 48, 53, 58, 62, 74, 84, 85, 90, 100, 112, 117, 130,
  140, 150, 179,
];
const SCRAMBLED = [112, 12, 150, 36, 100, 53, 140, 85, 0, 62];

["default", "changed"].forEach((name) => {
  test(`one mounted tree draws what a new one draws, in any order: ${name}`, async (context) => {
    const mounted = mountSessionInDom(context);
    const played = new Map<number, string>();
    const frames = [...FORWARD, ...[...FORWARD].reverse(), ...SCRAMBLED];
    await frames.reduce(async (earlier, frame) => {
      await earlier;
      const element = makeElement({ frame, input: INPUTS[name] });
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

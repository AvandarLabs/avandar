/** A frame looks the same however a player got there. */
import assert from "node:assert/strict";
import test from "node:test";
import { mountSessionInDom } from "../../VaccinationSessionBalance/__tests__/VaccinationSessionBalance.test/mountSessionInDom";
import { INPUTS } from "./clinicInputs";
import { makeElement } from "./clinicStage";

/** Every step of the clip, in the order it is played in. */
const FORWARD = [
  0, 12, 20, 41, 46, 50, 60, 84, 85, 95, 103, 118, 133, 150, 179,
];
const SCRAMBLED = [118, 12, 150, 60, 103, 46, 133, 84, 0, 95];

test("one mounted tree draws what a new one draws, in any order", async (context) => {
  const mounted = mountSessionInDom(context);
  const played = new Map<number, string>();
  const frames = [...FORWARD, ...[...FORWARD].reverse(), ...SCRAMBLED];
  await frames.reduce(async (earlier, frame) => {
    await earlier;
    const element = makeElement({ frame, input: INPUTS["globe-default"] });
    const retained = await mounted.draw(element);
    assert.equal(retained, await mounted.drawFresh(element), `f${frame}`);
    // What a component keeps outside of itself is the same for both trees, so
    // each frame also has to look as it did when the clip was first played.
    const first = played.get(frame) ?? retained;
    assert.equal(retained, first, `f${frame} looks different after seeking`);
    played.set(frame, first);
  }, Promise.resolve());
});

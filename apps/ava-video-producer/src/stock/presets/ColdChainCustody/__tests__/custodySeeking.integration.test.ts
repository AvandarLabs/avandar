/** A frame looks the same however a player got there. */
import assert from "node:assert/strict";
import test from "node:test";
import { mountSessionInDom } from "../../VaccinationSessionBalance/__tests__/VaccinationSessionBalance.test/mountSessionInDom";
import { INPUTS, makeElement } from "./custodyStage";

const FORWARD = [0, 20, 35, 50, 63, 64, 90, 107, 115, 116, 120, 128, 133, 179];
const SCRAMBLED = [128, 12, 150, 64, 110, 36, 124, 63, 0, 133];

test("one mounted tree draws what a new one draws, in any order", async (context) => {
  const mounted = mountSessionInDom(context);
  const frames = [...FORWARD, ...[...FORWARD].reverse(), ...SCRAMBLED];
  await frames.reduce(async (earlier, frame) => {
    await earlier;
    const element = makeElement({ frame, input: INPUTS.changed });
    const retained = await mounted.draw(element);
    assert.equal(retained, await mounted.drawFresh(element), `f${frame}`);
  }, Promise.resolve());
});

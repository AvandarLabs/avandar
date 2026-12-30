/** A frame looks the same however a player got there. */
import assert from "node:assert/strict";
import test from "node:test";
import { mountSessionInDom } from "../../VaccinationSessionBalance/__tests__/VaccinationSessionBalance.test/mountSessionInDom";
import { INPUTS, makeElement } from "./chartStage";

const FORWARD = [0, 12, 20, 36, 45, 46, 58, 66, 72, 73, 80, 106, 150, 179];
const SCRAMBLED = [106, 12, 150, 60, 73, 36, 72, 80, 0, 46];

test("one mounted tree draws what a new one draws, in any order", async (context) => {
  const mounted = mountSessionInDom(context);
  const frames = [...FORWARD, ...[...FORWARD].reverse(), ...SCRAMBLED];
  await frames.reduce(async (earlier, frame) => {
    await earlier;
    const element = makeElement({ frame, input: INPUTS["long-rows"] });
    const retained = await mounted.draw(element);
    assert.equal(retained, await mounted.drawFresh(element), `f${frame}`);
  }, Promise.resolve());
});

/** The whole swept sediment stays on the hill and off everything else. */
import test from "node:test";
import { prop } from "@avandar/utils";
import { fixtures } from "../ContourSedimentRetention.fixtures";
import { assertClearSediment } from "./assertClearSediment";
import { getFrames, getSedimentFacts, INPUTS } from "./sedimentStage";

[
  ...fixtures.map(prop("id")),
  "a very small retained share",
  "a very small exported share",
].forEach((name) => {
  test(`sediment never enters the hill, the treatment or the steward: ${name}`, () => {
    const input = INPUTS[name];
    [
      ...getFrames({ from: 0, to: 52, step: 4 }),
      ...getFrames({ from: 54, to: 113, step: 0.25 }),
      ...getFrames({ from: 116, to: 168, step: 4 }),
    ].forEach((frame) => {
      assertClearSediment({
        facts: getSedimentFacts({ frame, input }),
        context: `${name} f${frame}`,
      });
    });
  });
});

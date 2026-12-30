import test from "node:test";
import { assertSeeksMatchFreshPlayer } from "./assertSeeksMatchFreshPlayer";
import { ATTRIBUTION_INPUTS, attributionStage } from "./attributionStage";

test("seeking in one mounted player matches a fresh player", async (context) => {
  await assertSeeksMatchFreshPlayer({
    context,
    makeElement: (frame) => {
      const { swapped: input } = ATTRIBUTION_INPUTS;
      return attributionStage.makeElement({ input, frame });
    },
    frames: [
      0, 14, 20, 26.5, 32, 33, 50, 57, 70.25, 84, 93, 102, 110, 138, 150,
    ],
  });
});

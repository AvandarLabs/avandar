import test from "node:test";
import { assertCornersFollowTheme } from "../../ActorAttributionSplit/__tests__/assertCornersFollowTheme";
import { assertSeeksMatchFreshPlayer } from "../../ActorAttributionSplit/__tests__/assertSeeksMatchFreshPlayer";
import { assertFollowsSentinelTheme } from "../../PrivateCaseConversation/__tests__/assertFollowsSentinelTheme";
import { ExpectationOverlayCheck } from "../ExpectationOverlayCheck";
import { inputSchema } from "../ExpectationOverlayCheck.schema";
import { EXPECTATION_INPUTS, expectationStage } from "./expectationStage";

test("seeking in one mounted player matches a fresh player", async (context) => {
  await assertSeeksMatchFreshPlayer({
    context,
    makeElement: (frame) => {
      const { threeHinged: input } = EXPECTATION_INPUTS;
      return expectationStage.makeElement({ input, frame });
    },
    frames: [0, 12, 21, 30.5, 42, 50, 66.25, 80, 88, 95, 108, 109, 150],
  });
});

test("slots, outlines and marks follow the theme", () => {
  const { three, threeHinged } = EXPECTATION_INPUTS;
  [three, threeHinged].forEach((input) => {
    assertFollowsSentinelTheme({
      request: { preset: "expectation-overlay-check", input },
      frames: [14, 42, 66, 88, 98, 109, 150],
      marks: [
        "data-expected-slot",
        "data-observed-slot",
        "data-observed-frame",
        "data-expected-sheet",
        "data-state-glyph",
      ],
    });
  });
});

test("slots and outlines are as round as the theme wants", () => {
  assertCornersFollowTheme({
    presetId: "expectation-overlay-check",
    Preset: ExpectationOverlayCheck,
    inputSchema,
    input: EXPECTATION_INPUTS.default,
    frame: 88,
    marks: ["data-expected-slot", "data-observed-slot", "data-expected-sheet"],
  });
});

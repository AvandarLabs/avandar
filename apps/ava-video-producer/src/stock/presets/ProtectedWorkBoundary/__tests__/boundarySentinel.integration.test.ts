import test from "node:test";
import { assertCornersFollowTheme } from "../../ActorAttributionSplit/__tests__/assertCornersFollowTheme";
import { assertSeeksMatchFreshPlayer } from "../../ActorAttributionSplit/__tests__/assertSeeksMatchFreshPlayer";
import { assertFollowsSentinelTheme } from "../../PrivateCaseConversation/__tests__/assertFollowsSentinelTheme";
import { ProtectedWorkBoundary } from "../ProtectedWorkBoundary";
import { inputSchema } from "../ProtectedWorkBoundary.schema";
import { BOUNDARY_INPUTS, boundaryStage } from "./boundaryStage";

test("seeking in one mounted player matches a fresh player", async (context) => {
  await assertSeeksMatchFreshPlayer({
    context,
    makeElement: (frame) => {
      const { rescheduledHatch: input } = BOUNDARY_INPUTS;
      return boundaryStage.makeElement({ input, frame });
    },
    frames: [
      0, 12, 24, 37, 38, 50.5, 62, 70, 74, 85.25, 96, 104, 118, 119, 150,
    ],
  });
});

test("blocks, cards and lines follow the theme", () => {
  const { default: usual, rescheduledHatch } = BOUNDARY_INPUTS;
  [usual, rescheduledHatch].forEach((input) => {
    assertFollowsSentinelTheme({
      request: { preset: "protected-work-boundary", input },
      frames: [14, 37, 50, 70, 85, 104, 119, 150],
      marks: [
        "data-slot-body",
        "data-commitment-card",
        "data-protected-group",
        "data-request-rail",
        "data-boundary-answer",
        "data-request-body",
        "data-worker-arm",
        "data-disposition-link",
      ],
    });
  });
});

test("the request and the waiting place are as round as the theme wants", () => {
  assertCornersFollowTheme({
    presetId: "protected-work-boundary",
    Preset: ProtectedWorkBoundary,
    inputSchema,
    input: BOUNDARY_INPUTS.default,
    frame: 150,
    marks: ["data-request=", "data-waiting-place"],
  });
});

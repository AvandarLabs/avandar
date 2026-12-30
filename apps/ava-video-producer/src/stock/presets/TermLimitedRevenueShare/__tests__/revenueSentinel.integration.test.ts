import test from "node:test";
import { assertSeeksMatchFreshPlayer } from "../../ActorAttributionSplit/__tests__/assertSeeksMatchFreshPlayer";
import { assertFollowsSentinelTheme } from "../../PrivateCaseConversation/__tests__/assertFollowsSentinelTheme";
import { REVENUE_INPUTS, revenueStage } from "./revenueStage";

test("seeking in one mounted player matches a fresh player", async (context) => {
  await assertSeeksMatchFreshPlayer({
    context,
    makeElement: (frame) => {
      const { stacked: input } = REVENUE_INPUTS;
      return revenueStage.makeElement({ input, frame });
    },
    frames: [0, 14, 30.5, 45, 52, 53, 60, 66.25, 78, 84, 86, 100, 118, 150],
  });
});

test("bars, scales and the sign follow the theme", () => {
  const { default: usual, stacked } = REVENUE_INPUTS;
  [usual, stacked].forEach((input) => {
    assertFollowsSentinelTheme({
      request: { preset: "term-limited-revenue-share", input },
      frames: [14, 30, 52, 55, 66, 84, 100, 150],
      marks: [
        "data-bar",
        "data-portion",
        "data-period-scale",
        "data-term-turn",
        "data-amount",
      ],
    });
  });
});

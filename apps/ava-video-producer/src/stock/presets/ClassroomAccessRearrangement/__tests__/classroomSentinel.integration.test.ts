import test from "node:test";
import { assertFollowsSentinelTheme } from "../../PrivateCaseConversation/__tests__/assertFollowsSentinelTheme";
import { CLASSROOM_INPUTS } from "./classroomStage";

test("the opening floor, the approach and the learners follow the theme", () => {
  const { default: usual, changed, wheeledLastOfSix } = CLASSROOM_INPUTS;
  [usual, changed, wheeledLastOfSix].forEach((input) => {
    assertFollowsSentinelTheme({
      request: { preset: "classroom-access-rearrangement", input },
      frames: [14, 44, 56, 63, 71.5, 76, 90, 104, 150],
      marks: [
        "data-common-activity",
        "data-desks",
        "data-shared-table",
        "data-board-adaptation",
        'data-mobility="wheeled"',
        ...(input.showApproachTrace ? ["data-approach-trace"] : []),
      ],
    });
  });
});

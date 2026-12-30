import test from "node:test";
import { assertFollowsSentinelTheme } from "../../PrivateCaseConversation/__tests__/assertFollowsSentinelTheme";
import { MATERIAL_INPUTS } from "./materialStage";

test("the lid, the cradle and the closing shell follow the theme", () => {
  const { default: usual, allRepaired, fourAssembled } = MATERIAL_INPUTS;
  [usual, allRepaired, fourAssembled].forEach((input) => {
    assertFollowsSentinelTheme({
      request: { preset: "component-material-return", input },
      frames: [14, 19, 32, 35.5, 47, 51, 90, 112],
      marks: [
        "data-returned-lid",
        "data-repair-cradle",
        "data-output-shell",
        "data-mass-total",
      ],
    });
  });
});

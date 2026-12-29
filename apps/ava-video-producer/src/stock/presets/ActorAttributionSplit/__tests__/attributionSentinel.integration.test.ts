import test from "node:test";
import { assertFollowsSentinelTheme } from "../../PrivateCaseConversation/__tests__/assertFollowsSentinelTheme";
import { ActorAttributionSplit } from "../ActorAttributionSplit";
import { inputSchema } from "../ActorAttributionSplit.schema";
import { assertCornersFollowTheme } from "./assertCornersFollowTheme";
import { ATTRIBUTION_INPUTS } from "./attributionStage";

test("stamps, guides, marks and the record follow the theme", () => {
  const { default: usual, swapped } = ATTRIBUTION_INPUTS;
  [usual, swapped].forEach((input) => {
    assertFollowsSentinelTheme({
      request: { preset: "actor-attribution-split", input },
      frames: [14, 26, 50, 70, 84, 102, 124, 150],
      marks: [
        "data-shared-stamp",
        "data-own-stamp",
        "data-record-mark",
        "data-action-guide",
        "data-history-divider",
      ],
    });
  });
});

test("stamps are as round as the theme wants", () => {
  assertCornersFollowTheme({
    presetId: "actor-attribution-split",
    Preset: ActorAttributionSplit,
    inputSchema,
    input: ATTRIBUTION_INPUTS.default,
    frame: 84,
    marks: ["data-own-stamp", "data-stamp-event"],
  });
});

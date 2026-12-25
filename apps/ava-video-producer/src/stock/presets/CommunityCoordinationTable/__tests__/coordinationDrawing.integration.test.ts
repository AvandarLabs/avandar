import test from "node:test";
import { assertFollowsSentinelTheme } from "../../PrivateCaseConversation/__tests__/assertFollowsSentinelTheme";
import { COORDINATION_INPUTS } from "./coordinationStage";

/** Before the tap, the prompt, the marker in the air, and the result. */
const FRAMES = [24, 33, 40, 48, 49, 77, 104, 105, 108, 150];

["default", "dense", "changed"].forEach((id) => {
  test(`no part of the ${id} table keeps a value of Classic under another theme`, () => {
    const input = COORDINATION_INPUTS.find((entry) => {
      return entry.id === id;
    })?.input;
    assertFollowsSentinelTheme({
      request: {
        preset: "community-coordination-table",
        schemaVersion: 1,
        input: input!,
      },
      frames: FRAMES,
      marks: [
        "data-map-key",
        "data-prompt-light",
        "data-team-rod",
        "data-transit-sign",
        ...(id === "changed" ? [] : ["data-open-place-key"]),
      ],
    });
  });
});

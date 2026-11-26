/** Community Coordination Table slot inventory and shipped fixture matrix. */

import assert from "node:assert/strict";
import test from "node:test";
import { DEFAULT_VIDEO_THEME_SOURCE } from "../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import {
  CHANGED_INPUT,
  DEFAULT_INPUT,
  fixtures,
} from "../presets/CommunityCoordinationTable/CommunityCoordinationTable.fixtures";
import { CommunityMaterialComputeContactFixtures as harness } from "./CommunityMaterialComputeContactFixtures";

const PRESET = "community-coordination-table";

test("community-coordination-table declares every plan, open-request, place, team, and context slot", () => {
  const defaultIds = harness.slots(PRESET, DEFAULT_INPUT).map((slot) => {
    return slot.slotId;
  });
  assert.deepEqual(defaultIds, [
    "planLabels.initial",
    "planLabels.agreed",
    "openRequests.2.key",
    "openRequests.2.label",
    "communityLabel",
    "scenarioCaption",
    "places.0.key",
    "places.0.label",
    "places.0.requestLabel",
    "places.1.key",
    "places.1.label",
    "places.1.requestLabel",
    "places.2.key",
    "places.2.label",
    "places.2.requestLabel",
    "teams.0.legendKey",
    "teams.0.assignmentKey",
    "teams.0.label",
    "teams.0.serviceLabel",
    "teams.0.ordinal",
    "teams.1.legendKey",
    "teams.1.initialAssignmentKey",
    "teams.1.assignmentKey",
    "teams.1.label",
    "teams.1.serviceLabel",
    "teams.1.ordinal",
  ]);
  const hiddenOpenIds = harness.slots(PRESET, CHANGED_INPUT).map((slot) => {
    return slot.slotId;
  });
  assert.equal(
    hiddenOpenIds.some((slotId) => {
      return slotId.startsWith("openRequests.");
    }),
    false,
  );
  assert.ok(hiddenOpenIds.includes("teams.0.initialAssignmentKey"));
});

test("community-coordination-table classifies shipped fixtures across Classic and curated faces", () => {
  const curatedFaces = ["figtreeStudio", "inter", "jetbrainsMono"] as const;
  fixtures.forEach((fixture) => {
    assert.equal(
      harness.report(PRESET, fixture.input, DEFAULT_VIDEO_THEME_SOURCE).ok,
      true,
      `classic/${fixture.id}`,
    );
    curatedFaces.forEach((font) => {
      const source = harness.theme(font);
      const checked = harness.report(PRESET, fixture.input, source);
      if (fixture.id === "default" || fixture.id === "minimum") {
        assert.equal(
          checked.ok,
          true,
          `${fixture.id}/${font}:${JSON.stringify(checked.issues)}`,
        );
        return;
      }
      assert.equal(
        checked.ok,
        false,
        `${fixture.id}/${font} must flag overlap`,
      );
      assert.ok(
        checked.issues.some((issue) => {
          return (
            issue.slotId.endsWith(".ordinal") &&
            (issue.reason === "word-overflow" ||
              issue.reason === "height-overflow")
          );
        }),
        `${fixture.id}/${font}:${JSON.stringify(checked.issues)}`,
      );
    });
  });
});

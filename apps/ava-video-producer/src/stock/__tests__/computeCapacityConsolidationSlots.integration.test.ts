/** Compute Capacity Consolidation slot inventory and fixture matrix. */

import assert from "node:assert/strict";
import test from "node:test";
import { DEFAULT_VIDEO_THEME_SOURCE } from "../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import {
  DEFAULT_INPUT,
  fixtures,
} from "../presets/ComputeCapacityConsolidation/ComputeCapacityConsolidation.fixtures";
import { CommunityMaterialComputeContactFixtures as harness } from "./CommunityMaterialComputeContactFixtures";

const PRESET = "compute-capacity-consolidation";

test("compute-capacity-consolidation declares every header, legend, summary, and host slot", () => {
  const defaultIds = harness.slots(PRESET, DEFAULT_INPUT).map((slot) => {
    return slot.slotId;
  });
  assert.deepEqual(defaultIds, [
    "windowLabel",
    "copy.before",
    "copy.after",
    "decision.actorLabel",
    "decision.actionLabel",
    "jobs.0.label",
    "jobs.1.label",
    "jobs.2.label",
    "summary.work",
    "summary.occupied",
    "copy.disclaimer",
    "hosts.0.label",
    "hosts.0.capacity",
    "hosts.1.label",
    "hosts.1.capacity",
    "hosts.2.label",
    "hosts.2.capacity",
    "hosts.2.emptyState",
  ]);
  const swapIds = harness.slots(PRESET, fixtures[4].input).map((slot) => {
    return slot.slotId;
  });
  assert.equal(
    swapIds.some((slotId) => {
      return slotId.endsWith(".emptyState");
    }),
    false,
  );
});

test("compute-capacity-consolidation classifies shipped fixtures across Classic and curated faces", () => {
  const curatedFaces = ["figtreeStudio", "inter", "jetbrainsMono"] as const;
  const clearIds = new Set([
    "minimum",
    "swap-full-hosts",
    "unchanged-all-occupied",
  ]);
  fixtures.forEach((fixture) => {
    assert.equal(
      harness.report(PRESET, fixture.input, DEFAULT_VIDEO_THEME_SOURCE).ok,
      true,
      `classic/${fixture.id}`,
    );
    curatedFaces.forEach((font) => {
      const checked = harness.report(
        PRESET,
        fixture.input,
        harness.theme(font),
      );
      if (clearIds.has(fixture.id)) {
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
        `${fixture.id}/${font} must flag folded-bay collision`,
      );
      assert.ok(
        checked.issues.some((issue) => {
          return (
            issue.slotId.endsWith(".capacity") &&
            issue.reason === "height-overflow"
          );
        }),
        `${fixture.id}/${font}:${JSON.stringify(checked.issues)}`,
      );
    });
  });
});

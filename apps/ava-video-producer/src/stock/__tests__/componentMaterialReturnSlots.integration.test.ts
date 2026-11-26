/** Component Material Return slot inventory and shipped fixture matrix. */

import assert from "node:assert/strict";
import test from "node:test";
import { DEFAULT_VIDEO_THEME_SOURCE } from "../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import {
  DEFAULT_INPUT,
  fixtures,
} from "../presets/ComponentMaterialReturn/ComponentMaterialReturn.fixtures";
import { CommunityMaterialComputeContactFixtures as harness } from "./CommunityMaterialComputeContactFixtures";

const PRESET = "component-material-return";

test("component-material-return declares every decision, caption, legend, part, quantity, and footer slot", () => {
  const defaultIds = harness.slots(PRESET, DEFAULT_INPUT).map((slot) => {
    return slot.slotId;
  });
  assert.deepEqual(defaultIds, [
    "decision.actorLabel",
    "decision.actionLabel",
    "copy.returned",
    "copy.output",
    "copy.reuse",
    "copy.repair",
    "copy.recycle",
    "copy.residue",
    "copy.replacement",
    "legend.0",
    "legend.1",
    "legend.2",
    "legend.3",
    "legend.4",
    "massEquation",
    "copy.disclaimer",
    "items.0.ordinal",
    "items.1.ordinal",
    "items.2.ordinal",
    "items.3.ordinal",
    "items.4.ordinal",
    "quantities.returned",
    "quantities.replacement",
    "quantities.assembled",
    "quantities.recycle",
    "quantities.residue",
  ]);
  const hiddenEquationIds = harness
    .slots(PRESET, { ...DEFAULT_INPUT, showMassEquation: false })
    .map((slot) => {
      return slot.slotId;
    });
  assert.equal(hiddenEquationIds.includes("massEquation"), false);
});

test("component-material-return classifies shipped fixtures across Classic and curated faces", () => {
  const curatedFaces = ["figtreeStudio", "inter", "jetbrainsMono"] as const;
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
      if (fixture.input.assemblyShape === "appliance") {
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
        `${fixture.id}/${font} must flag module foot overlap`,
      );
      assert.ok(
        checked.issues.some((issue) => {
          return (
            issue.slotId === "quantities.returned" &&
            issue.reason === "height-overflow"
          );
        }),
        `${fixture.id}/${font}:${JSON.stringify(checked.issues)}`,
      );
    });
  });
});

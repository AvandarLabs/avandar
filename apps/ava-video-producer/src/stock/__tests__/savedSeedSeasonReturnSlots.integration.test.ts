/** Saved Seed Season Return slot inventory and shipped fixture outcomes. */

import assert from "node:assert/strict";
import test from "node:test";
import { DEFAULT_VIDEO_THEME_SOURCE } from "../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { stockContracts } from "../registry/stockContracts";
import { SeedSchoolWorkshopShelterFixtures as fixtures } from "./SeedSchoolWorkshopShelterFixtures";

const preset = "saved-seed-season-return";
const CURATED_FACES = ["figtreeStudio", "inter", "jetbrainsMono"] as const;

test("saved-seed-season-return declares header, season, balance, and optional quantity slots", () => {
  const defaultInput = stockContracts[preset].defaultInput;
  const withQuantities = fixtures.slots(preset, defaultInput).map((slot) => {
    return slot.slotId;
  });
  assert.deepEqual(withQuantities, [
    "evidenceLabel",
    "crop.label",
    "crop.unitLabel",
    "cultivator.label",
    "cultivator.choiceLabel",
    "seasons.harvestLabel",
    "balanceLabels.currentUse",
    "balanceLabels.reserved",
    "balanceLabels.storageLoss",
    "balanceLabels.sown",
    "quantities.0",
    "quantities.1",
    "quantities.2",
    "quantities.3",
  ]);
  const withoutQuantities = fixtures
    .slots(preset, { ...defaultInput, showQuantities: false })
    .map((slot) => {
      return slot.slotId;
    });
  assert.deepEqual(withoutQuantities, withQuantities.slice(0, 10));
});

test("saved-seed-season-return certifies every shipped fixture across Classic and curated faces", () => {
  stockContracts[preset].fixtures.forEach((fixture) => {
    assert.equal(
      fixtures.report(preset, fixture.input, DEFAULT_VIDEO_THEME_SOURCE).ok,
      true,
      `classic/${fixture.id} must fit`,
    );
    CURATED_FACES.forEach((font) => {
      const report = fixtures.report(
        preset,
        fixture.input,
        fixtures.theme(font),
      );
      if (fixture.id === "dense") {
        assert.equal(report.ok, false, `${font}/dense must reject CJK glyphs`);
        assert.ok(
          report.issues.some((issue) => {
            return issue.reason === "unsupported-sequence";
          }),
        );
      } else {
        assert.equal(
          report.ok,
          true,
          `${font}/${fixture.id}: ${JSON.stringify(report.issues)}`,
        );
      }
    });
  });
});

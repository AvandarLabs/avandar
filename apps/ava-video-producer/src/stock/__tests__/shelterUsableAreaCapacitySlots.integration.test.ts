/** Shelter Usable Area Capacity slot inventory and shipped fixture outcomes. */

import assert from "node:assert/strict";
import test from "node:test";
import { DEFAULT_VIDEO_THEME_SOURCE } from "../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { stockContracts } from "../registry/stockContracts";
import { SeedSchoolWorkshopShelterFixtures as fixtures } from "./SeedSchoolWorkshopShelterFixtures";

const preset = "shelter-usable-area-capacity";
const CURATED_FACES = ["figtreeStudio", "inter", "jetbrainsMono"] as const;

const EXPECTED_DEFAULT_IDS = [
  "copy.context",
  "copy.gross",
  "values.gross",
  "roleLegend.sleeping.index",
  "copy.sleeping",
  "roleLegend.sleeping.area",
  "roleLegend.circulation.index",
  "copy.circulation",
  "roleLegend.circulation.area",
  "roleLegend.storage.index",
  "copy.storage",
  "roleLegend.storage.area",
  "roleLegend.closed.index",
  "copy.closed",
  "roleLegend.closed.area",
  "copy.usable",
  "values.usable",
  "copy.benchmark",
  "illustrativeAreaPerPlace",
  "copy.areaUnit",
  "copy.capacity",
  "values.equivalents",
  "copy.demand",
  "registeredPeople",
  "copy.shortfall",
  "values.shortfall",
  "copy.spare",
  "values.spare",
  "floorTiles.2.roleNumber",
  "floorTiles.4.roleNumber",
  "floorTiles.5.roleNumber",
];

test("shelter-usable-area-capacity declares accounting, legend, measures, summary, and tile slots", () => {
  const defaultInput = stockContracts[preset].defaultInput;
  const defaultIds = fixtures.slots(preset, defaultInput).map((slot) => {
    return slot.slotId;
  });
  assert.deepEqual(defaultIds, EXPECTED_DEFAULT_IDS);
  const allSleepingIds = fixtures
    .slots(preset, {
      ...defaultInput,
      floorTiles: defaultInput.floorTiles.map((tile) => {
        return { ...tile, role: "sleeping" as const };
      }),
    })
    .map((slot) => {
      return slot.slotId;
    });
  assert.deepEqual(allSleepingIds, EXPECTED_DEFAULT_IDS.slice(0, 28));
});

test("shelter-usable-area-capacity passes every shipped fixture across Classic and curated faces", () => {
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
      assert.equal(
        report.ok,
        true,
        `${font}/${fixture.id}: ${JSON.stringify(report.issues)}`,
      );
    });
  });
});

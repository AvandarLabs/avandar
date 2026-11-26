/** Shared Workshop Booking slot inventory and shipped fixture outcomes. */

import assert from "node:assert/strict";
import test from "node:test";
import { DEFAULT_VIDEO_THEME_SOURCE } from "../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { stockContracts } from "../registry/stockContracts";
import { SeedSchoolWorkshopShelterFixtures as fixtures } from "./SeedSchoolWorkshopShelterFixtures";

const preset = "shared-workshop-booking";
const CURATED_FACES = ["figtreeStudio", "inter", "jetbrainsMono"] as const;

test("shared-workshop-booking declares captions, ruler, machine, and per-request slots", () => {
  const defaultInput = stockContracts[preset].defaultInput;
  const resolvedIds = fixtures.slots(preset, defaultInput).map((slot) => {
    return slot.slotId;
  });
  assert.deepEqual(resolvedIds, [
    "labels.example",
    "labels.requested",
    "labels.agreed",
    "timeSlots.0.label",
    "timeSlots.1.label",
    "timeSlots.2.label",
    "machine.label",
    "requests.0.stripNumber",
    "requests.0.legendNumber",
    "requests.0.participant",
    "requests.0.personNumber",
    "requests.1.stripNumber",
    "requests.1.legendNumber",
    "requests.1.participant",
    "requests.1.personNumber",
  ]);
  const unresolvedIds = new Set(
    fixtures
      .slots(preset, stockContracts[preset].fixtures[4].input)
      .map((slot) => {
        return slot.slotId;
      }),
  );
  assert.ok(unresolvedIds.has("labels.unresolved"));
});

test("shared-workshop-booking classifies shipped fixtures honestly across Classic and curated faces", () => {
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
      if (fixture.id === "all-unresolved") {
        assert.equal(
          report.ok,
          true,
          `${font}/all-unresolved: ${JSON.stringify(report.issues)}`,
        );
      } else if (fixture.id === "dense") {
        assert.equal(report.ok, false);
        assert.ok(
          report.issues.some((issue) => {
            return issue.reason === "unsupported-sequence";
          }),
        );
      } else {
        assert.equal(
          report.ok,
          false,
          `${font}/${fixture.id} must report cross`,
        );
      }
    });
  });
});

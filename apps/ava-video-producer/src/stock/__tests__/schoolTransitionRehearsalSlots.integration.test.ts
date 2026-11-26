/** School Transition Rehearsal slot inventory and shipped fixture outcomes. */

import assert from "node:assert/strict";
import test from "node:test";
import { DEFAULT_VIDEO_THEME_SOURCE } from "../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { stockContracts } from "../registry/stockContracts";
import { SeedSchoolWorkshopShelterFixtures as fixtures } from "./SeedSchoolWorkshopShelterFixtures";

const preset = "school-transition-rehearsal";
const CURATED_FACES = ["figtreeStudio", "inter", "jetbrainsMono"] as const;

test("school-transition-rehearsal declares header, stop, people, and optional strip slots", () => {
  const defaultInput = stockContracts[preset].defaultInput;
  const withStrip = fixtures.slots(preset, defaultInput).map((slot) => {
    return slot.slotId;
  });
  assert.deepEqual(withStrip, [
    "labels.example",
    "labels.setting",
    "labels.practice",
    "labels.choice",
    "stops.0.label",
    "stops.1.label",
    "people.learner",
    "people.companion",
    "stops.0.actionLabel",
    "stops.1.actionLabel",
  ]);
  const withoutStrip = fixtures
    .slots(preset, { ...defaultInput, showPracticeStrip: false })
    .map((slot) => {
      return slot.slotId;
    });
  assert.deepEqual(withoutStrip, withStrip.slice(0, 8));
});

test("school-transition-rehearsal classifies shipped fixtures honestly across Classic and curated faces", () => {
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
      if (fixture.id === "minimum") {
        assert.equal(
          report.ok,
          true,
          `${font}/minimum: ${JSON.stringify(report.issues)}`,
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
          `${font}/${fixture.id} must detect guide`,
        );
        assert.ok(
          report.issues.some((issue) => {
            return (
              issue.slotId === "stops.0.actionLabel" &&
              issue.reason === "word-overflow"
            );
          }),
          `${font}/${fixture.id}: ${JSON.stringify(report.issues)}`,
        );
      }
    });
  });
});

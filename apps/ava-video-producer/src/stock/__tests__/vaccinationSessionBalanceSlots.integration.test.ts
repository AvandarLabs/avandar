/** Vaccination Session Balance slot inventory and shipped fixture outcomes. */

import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { SurveillanceTravelVaccinationReunionFixtures as fixtures } from "./SurveillanceTravelVaccinationReunionFixtures";

const preset = "vaccination-session-balance";
const CURATED_FACES = ["figtreeStudio", "inter", "jetbrainsMono"] as const;

function _getSlotIds(input: unknown): string[] {
  return fixtures.slots(preset, input, fixtures.theme()).map((slot) => {
    return slot.slotId;
  });
}

test("vaccination session balance declares headings, recipients, and conditional totals", () => {
  const defaultInput = stockContracts[preset].defaultInput;
  assert.deepEqual(_getSlotIds(defaultInput), [
    "sceneLabel",
    "copy.opening",
    "copy.administered",
    "copy.remaining",
    "copy.discarded",
    "recipients.0.label",
    "recipients.1.label",
    "recipients.2.label",
    "copy.unit",
    "totals.equation",
    "copy.people",
    "totals.people",
  ]);
  const togglesInput = stockContracts[preset].fixtures[4].input;
  assert.deepEqual(_getSlotIds(togglesInput), [
    "sceneLabel",
    "copy.opening",
    "copy.administered",
    "copy.remaining",
    "copy.discarded",
    "recipients.0.label",
    "recipients.1.label",
  ]);
});

test("vaccination session balance classifies shipped fixtures across Classic and curated faces", () => {
  stockContracts[preset].fixtures.forEach((fixture) => {
    const classic = fixtures.theme("arial");
    assert.equal(fixtures.report(preset, fixture.input, classic).ok, true);
    [0, 58, 112, 150].forEach((frame) => {
      assert.doesNotThrow(() => {
        return fixtures.render(preset, fixture.input, classic, frame);
      });
    });
    CURATED_FACES.forEach((font) => {
      const source = fixtures.theme(font);
      const report = fixtures.report(preset, fixture.input, source);
      if (fixture.id === "dense") {
        assert.equal(report.ok, false);
        assert.ok(
          report.issues.some((issue) => {
            return (
              issue.slotId === "sceneLabel" &&
              issue.reason === "unsupported-sequence"
            );
          }),
          `${fixture.id}/${font}:${JSON.stringify(report.issues)}`,
        );
        assert.throws(() => {
          return fixtures.render(preset, fixture.input, source, 150);
        });
        return;
      }
      assert.equal(
        report.ok,
        true,
        `${fixture.id}/${font}:${JSON.stringify(report.issues)}`,
      );
      [0, 58, 150].forEach((frame) => {
        assert.doesNotThrow(() => {
          return fixtures.render(preset, fixture.input, source, frame);
        });
      });
    });
  });
});

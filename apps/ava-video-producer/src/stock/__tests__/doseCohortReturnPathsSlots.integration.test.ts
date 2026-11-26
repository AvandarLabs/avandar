/** Dose Cohort Return Paths slot inventory and shipped fixture outcomes. */

import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { ContourDoseObservationGlobeFixtures as fixtures } from "./ContourDoseObservationGlobeFixtures";

const preset = "dose-cohort-return-paths";

function _getSlotIds(input: unknown): string[] {
  return fixtures.slots(preset, input, fixtures.theme()).map((slot) => {
    return slot.slotId;
  });
}

test("dose cohort return paths declares conditional fraction and retained slots cleanly", () => {
  const contract = stockContracts[preset];
  assert.equal(contract.textLayout?.structuralSchema, contract.inputSchema);
  assert.deepEqual(_getSlotIds(contract.defaultInput), [
    "sceneLabel",
    "copy.baseline",
    "baselineCount",
    "visits.0.label",
    "visits.0.fraction",
    "visits.1.label",
    "visits.1.fraction",
    "visits.2.label",
    "visits.2.fraction",
    "participants.0.label",
    "participants.1.label",
    "participants.2.label",
    "participants.3.label",
    "participants.4.label",
    "participants.5.label",
    "copy.recorded",
    "copy.missed",
    "copy.notDue",
    "copy.unknown",
    "copy.retained",
  ]);
  const toggledIds = _getSlotIds(contract.fixtures[4].input);
  assert.ok(!toggledIds.includes("visits.0.fraction"));
  assert.ok(!toggledIds.includes("copy.retained"));
});

test("dose cohort return paths classifies shipped fixtures across Classic and curated faces", () => {
  const curatedFaces = ["figtreeStudio", "inter", "jetbrainsMono"] as const;
  stockContracts[preset].fixtures.forEach((fixture) => {
    const classic = fixtures.theme("arial");
    assert.equal(fixtures.report(preset, fixture.input, classic).ok, true);
    [18, 48, 150].forEach((frame) => {
      assert.doesNotThrow(() => {
        return fixtures.render(preset, fixture.input, classic, frame);
      });
    });

    curatedFaces.forEach((font) => {
      const source = fixtures.theme(font);
      const report = fixtures.report(preset, fixture.input, source);
      if (fixture.id === "dense") {
        assert.equal(report.ok, false);
        assert.ok(
          report.issues.some((issue) => {
            return issue.reason === "unsupported-sequence";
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
      [18, 48, 150].forEach((frame) => {
        assert.doesNotThrow(() => {
          return fixtures.render(preset, fixture.input, source, frame);
        });
      });
    });
  });
});

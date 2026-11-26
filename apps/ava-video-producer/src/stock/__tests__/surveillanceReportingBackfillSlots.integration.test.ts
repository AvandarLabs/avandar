/** Surveillance Reporting Backfill slot inventory and fixture outcomes. */

import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { SurveillanceTravelVaccinationReunionFixtures as fixtures } from "./SurveillanceTravelVaccinationReunionFixtures";

const preset = "surveillance-reporting-backfill";
const CURATED_FACES = ["figtreeStudio", "inter", "jetbrainsMono"] as const;

function _getSlotIds(input: unknown): string[] {
  return fixtures.slots(preset, input, fixtures.theme()).map((slot) => {
    return slot.slotId;
  });
}

test("surveillance reporting backfill declares headers, legend rows, bins, and token keys", () => {
  const defaultInput = stockContracts[preset].defaultInput;
  assert.deepEqual(_getSlotIds(defaultInput), [
    "copy.context",
    "copy.earlier",
    "copy.revised",
    "snapshots.0.label",
    "snapshots.1.label",
    "totals.earlier",
    "totals.revised",
    "copy.newReports",
    "copy.axis",
    "copy.unit",
    "records.0.key",
    "records.0.label",
    "records.1.key",
    "records.1.label",
    "records.2.key",
    "records.2.label",
    "records.3.key",
    "records.3.label",
    "records.4.key",
    "records.4.label",
    "eventBins.0.label",
    "eventBins.1.label",
    "eventBins.2.label",
    "tokens.0.key",
    "tokens.1.key",
    "tokens.2.key",
    "tokens.3.key",
    "tokens.4.key",
  ]);
  assert.equal(
    _getSlotIds(stockContracts[preset].fixtures[1].input).length,
    22,
  );
});

test("surveillance reporting backfill classifies shipped fixtures across Classic and curated faces", () => {
  stockContracts[preset].fixtures.forEach((fixture) => {
    const classic = fixtures.theme("arial");
    assert.equal(fixtures.report(preset, fixture.input, classic).ok, true);
    [0, 36, 54, 150].forEach((frame) => {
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
            return issue.slotId === "tokens.11.key";
          }),
          `${fixture.id}/${font}:${JSON.stringify(report.issues)}`,
        );
        assert.throws(() => {
          return fixtures.render(preset, fixture.input, source, 54);
        });
        return;
      }
      assert.equal(
        report.ok,
        true,
        `${fixture.id}/${font}:${JSON.stringify(report.issues)}`,
      );
      [0, 54, 150].forEach((frame) => {
        assert.doesNotThrow(() => {
          return fixtures.render(preset, fixture.input, source, frame);
        });
      });
    });
  });
});

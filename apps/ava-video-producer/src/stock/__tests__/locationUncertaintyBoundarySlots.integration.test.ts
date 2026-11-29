/** Location Uncertainty Boundary slot inventory and shipped fixtures. */

import assert from "node:assert/strict";
import test from "node:test";
import { prop } from "@avandar/utils";
import { stockContracts } from "../registry/stockContracts";
import { GrievanceHabitatDialogueLocationFixtures as fixtures } from "./GrievanceHabitatDialogueLocationFixtures";

const preset = "location-uncertainty-boundary";

function _getSlotIds(input: unknown): string[] {
  return fixtures.slots(preset, input, fixtures.theme()).map(prop("slotId"));
}

test("location uncertainty boundary declares summary, district, pin, and row slots", () => {
  assert.deepEqual(_getSlotIds(stockContracts[preset].defaultInput), [
    "copy.context",
    "copy.nominal",
    "copy.possible",
    "copy.unit",
    "copy.definite",
    "summary.definite",
    "copy.unresolved",
    "summary.unresolved",
    "copy.total",
    "summary.total",
    "districts.0.index",
    "districts.0.label",
    "districts.1.index",
    "districts.1.label",
    "locations.0.pinIndex",
    "assignments.0.rowIndex",
    "assignments.0.label",
    "assignments.0.district",
    "locations.1.pinIndex",
    "assignments.1.rowIndex",
    "assignments.1.label",
    "assignments.1.district",
    "locations.2.pinIndex",
    "assignments.2.rowIndex",
    "assignments.2.label",
    "assignments.2.district",
  ]);
  assert.equal(
    _getSlotIds(stockContracts[preset].fixtures[1].input).length,
    22,
  );
  assert.equal(
    _getSlotIds(stockContracts[preset].fixtures[2].input).length,
    42,
  );
});

test("location uncertainty boundary admits every shipped fixture across Classic and curated faces", () => {
  const faces = ["arial", "figtreeStudio", "inter", "jetbrainsMono"] as const;
  stockContracts[preset].fixtures.forEach((fixture) => {
    faces.forEach((font) => {
      const source = fixtures.theme(font);
      const report = fixtures.report(preset, fixture.input, source);
      assert.equal(
        report.ok,
        true,
        `${fixture.id}/${font}:${JSON.stringify(report.issues)}`,
      );
      [0, 54, 78, 150].forEach((frame) => {
        assert.doesNotThrow(() => {
          return fixtures.render(preset, fixture.input, source, frame);
        });
      });
    });
  });
});

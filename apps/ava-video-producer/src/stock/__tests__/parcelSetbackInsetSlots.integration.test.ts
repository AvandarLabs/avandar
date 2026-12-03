/** Parcel Setback Inset slot inventory and shipped fixture outcomes. */

import assert from "node:assert/strict";
import test from "node:test";
import { prop } from "@avandar/utils";
import { stockContracts } from "../registry/stockContracts";
import { ParcelPopulationConversationWorksFixtures as fixtures } from "./ParcelPopulationConversationWorksFixtures";

const preset = "parcel-setback-inset";

function _getSlotIds(input: unknown): string[] {
  return fixtures.slots(preset, input, fixtures.theme()).map(prop("slotId"));
}

test("parcel setback inset declares copy, structure, and conditional parcel ledger slots", () => {
  const defaultInput = stockContracts[preset].defaultInput;
  assert.deepEqual(_getSlotIds(defaultInput), [
    "copy.context",
    "copy.parcel",
    "copy.envelope",
    "copy.clearance",
    "structure.label",
    "setback",
    "copy.unit",
    "structure.dimensions",
    "parcels.0.label",
    "parcels.0.originalDimensions",
    "parcels.0.insetDimensions",
    "parcels.1.label",
    "parcels.1.originalDimensions",
    "parcels.1.insetDimensions",
  ]);
  const changedInput = stockContracts[preset].fixtures[3].input;
  assert.deepEqual(_getSlotIds(changedInput), [
    "copy.context",
    "copy.parcel",
    "copy.envelope",
    "copy.clearance",
    "structure.label",
    "setback",
    "copy.unit",
    "parcels.0.label",
    "parcels.0.empty",
    "parcels.1.label",
  ]);
});

test("parcel setback inset admits every shipped fixture across Classic and curated faces", () => {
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
      [0, 36, 78, 84, 108, 150, 179].forEach((frame) => {
        assert.doesNotThrow(() => {
          return fixtures.render(preset, fixture.input, source, frame);
        });
      });
    });
  });
});

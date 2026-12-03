/** Contour Sediment Retention slot inventory and shipped fixture outcomes. */

import assert from "node:assert/strict";
import test from "node:test";
import { prop } from "@avandar/utils";
import { stockContracts } from "../registry/stockContracts";
import { ContourDoseObservationGlobeFixtures as fixtures } from "./ContourDoseObservationGlobeFixtures";

const preset = "contour-sediment-retention";

function _getSlotIds(input: unknown): string[] {
  return fixtures.slots(preset, input, fixtures.theme()).map(prop("slotId"));
}

test("contour sediment retention declares all fourteen slope, decision, intervention, quantity, and disclaimer slots", () => {
  const contract = stockContracts[preset];
  assert.equal(contract.textLayout?.structuralSchema, contract.inputSchema);
  assert.deepEqual(_getSlotIds(contract.defaultInput), [
    "boundary.slopeLabel",
    "boundary.periodLabel",
    "decision.actorLabel",
    "decision.actionLabel",
    "intervention.label",
    "copy.boundary",
    "copy.mobilized",
    "sediment.mobilizedValue",
    "copy.retained",
    "sediment.retainedValue",
    "copy.exported",
    "sediment.exportedValue",
    "sediment.balance",
    "copy.disclaimer",
  ]);
});

test("contour sediment retention admits all shipped fixtures across Classic and curated faces", () => {
  const curatedFaces = ["figtreeStudio", "inter", "jetbrainsMono"] as const;
  stockContracts[preset].fixtures.forEach((fixture) => {
    const classic = fixtures.theme("arial");
    assert.equal(fixtures.report(preset, fixture.input, classic).ok, true);
    [24, 65, 150].forEach((frame) => {
      assert.doesNotThrow(() => {
        return fixtures.render(preset, fixture.input, classic, frame);
      });
    });

    curatedFaces.forEach((font) => {
      const source = fixtures.theme(font);
      const report = fixtures.report(preset, fixture.input, source);
      assert.equal(
        report.ok,
        true,
        `${fixture.id}/${font}:${JSON.stringify(report.issues)}`,
      );
      [24, 65, 150].forEach((frame) => {
        assert.doesNotThrow(() => {
          return fixtures.render(preset, fixture.input, source, frame);
        });
      });
    });
  });
});

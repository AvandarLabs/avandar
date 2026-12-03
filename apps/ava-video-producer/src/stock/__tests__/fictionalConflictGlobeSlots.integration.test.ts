/** Fictional Conflict Globe slot inventory and shipped fixture outcomes. */

import assert from "node:assert/strict";
import test from "node:test";
import { prop } from "@avandar/utils";
import { stockContracts } from "../registry/stockContracts";
import { ContourDoseObservationGlobeFixtures as fixtures } from "./ContourDoseObservationGlobeFixtures";

const preset = "fictional-conflict-globe";

function _getSlotIds(input: unknown): string[] {
  return fixtures.slots(preset, input, fixtures.theme()).map(prop("slotId"));
}

test("fictional conflict globe declares conditional incident callout slots cleanly", () => {
  const contract = stockContracts[preset];
  assert.equal(contract.textLayout?.structuralSchema, contract.inputSchema);
  assert.deepEqual(_getSlotIds(contract.defaultInput), [
    "scenarioCaption",
    "markerMeaning",
    "incidents.count",
    "incidents.0.index",
    "incidents.0.label",
    "incidents.1.index",
    "incidents.1.label",
    "incidents.2.index",
    "incidents.2.label",
  ]);
  assert.deepEqual(_getSlotIds(contract.fixtures[4].input), [
    "scenarioCaption",
    "markerMeaning",
    "incidents.count",
  ]);
});

test("fictional conflict globe admits all shipped fixtures across Classic and curated faces", () => {
  const curatedFaces = ["figtreeStudio", "inter", "jetbrainsMono"] as const;
  stockContracts[preset].fixtures.forEach((fixture) => {
    const classic = fixtures.theme("arial");
    assert.equal(fixtures.report(preset, fixture.input, classic).ok, true);
    [24, 72, 150].forEach((frame) => {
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
      [24, 72, 150].forEach((frame) => {
        assert.doesNotThrow(() => {
          return fixtures.render(preset, fixture.input, source, frame);
        });
      });
    });
  });
});

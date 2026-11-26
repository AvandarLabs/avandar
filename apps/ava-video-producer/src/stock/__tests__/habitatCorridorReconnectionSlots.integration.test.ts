/** Habitat Corridor Reconnection slot inventory and shipped fixtures. */

import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { GrievanceHabitatDialogueLocationFixtures as fixtures } from "./GrievanceHabitatDialogueLocationFixtures";

const preset = "habitat-corridor-reconnection";
const CJK_FIXTURE_IDS = new Set(["dense", "proposal-dense"]);

function _getSlotIds(input: unknown): string[] {
  return fixtures.slots(preset, input, fixtures.theme()).map((slot) => {
    return slot.slotId;
  });
}

test("habitat corridor reconnection declares only active stage, traversal, and land-balance slots", () => {
  const defaultInput = stockContracts[preset].defaultInput;
  assert.deepEqual(_getSlotIds(defaultInput), [
    "copy.map",
    "copy.proposal",
    "corridor.label",
    "corridor.dimensions",
    "copy.lengthUnit",
    "copy.crossing",
    "copy.barrier",
    "copy.disclaimer",
    "decision.actorLabel",
    "decision.actionLabel",
    "patches.0.label",
    "patches.0.areaHa",
    "patches.1.label",
    "patches.1.areaHa",
    "copy.habitat",
    "landBalance.habitat",
    "copy.otherLand",
    "landBalance.otherLand",
    "copy.areaUnit",
    "landBoundaryHa",
  ]);
  const minimumIds = _getSlotIds(stockContracts[preset].fixtures[1].input);
  assert.ok(
    minimumIds.includes("copy.areaUnit") &&
      !minimumIds.includes("copy.habitat") &&
      !minimumIds.includes("copy.traversal"),
  );
  const changedIds = _getSlotIds(stockContracts[preset].fixtures[3].input);
  assert.ok(changedIds.includes("copy.traversal"));
  const implementedIds = _getSlotIds({
    ...defaultInput,
    decision: { ...defaultInput.decision, stage: "implemented" },
  });
  assert.ok(
    implementedIds.includes("copy.implemented") &&
      !implementedIds.includes("copy.proposal"),
  );
});

test("habitat corridor reconnection classifies shipped fixtures honestly across Classic and curated faces", () => {
  const curatedFaces = ["figtreeStudio", "inter", "jetbrainsMono"] as const;
  stockContracts[preset].fixtures.forEach((fixture) => {
    const classic = fixtures.theme("arial");
    assert.equal(fixtures.report(preset, fixture.input, classic).ok, true);
    [24, 78, 150].forEach((frame) => {
      assert.doesNotThrow(() => {
        return fixtures.render(preset, fixture.input, classic, frame);
      });
    });

    curatedFaces.forEach((font) => {
      const source = fixtures.theme(font);
      const report = fixtures.report(preset, fixture.input, source);
      if (CJK_FIXTURE_IDS.has(fixture.id)) {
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
      [24, 78, 150].forEach((frame) => {
        assert.doesNotThrow(() => {
          return fixtures.render(preset, fixture.input, source, frame);
        });
      });
    });
  });
});

/** Grievance Remedy Retest slot inventory and shipped fixture outcomes. */

import assert from "node:assert/strict";
import test from "node:test";
import { prop } from "@avandar/utils";
import { stockContracts } from "../registry/stockContracts";
import { GrievanceHabitatDialogueLocationFixtures as fixtures } from "./GrievanceHabitatDialogueLocationFixtures";

const preset = "grievance-remedy-retest";

function _getSlotIds(input: unknown): string[] {
  return fixtures.slots(preset, input, fixtures.theme()).map(prop("slotId"));
}

test("grievance remedy retest declares only slots mounted on at least one loop frame", () => {
  assert.deepEqual(_getSlotIds(stockContracts[preset].defaultInput), [
    "labels.example",
    "people.participant",
    "people.worker",
    "object.label",
    "labels.issue",
    "labels.repair",
    "labels.test",
    "labels.pending",
    "labels.accepted",
  ]);
  assert.deepEqual(_getSlotIds(stockContracts[preset].fixtures[1].input), [
    "labels.example",
    "people.participant",
    "people.worker",
    "object.label",
    "labels.issue",
    "labels.repair",
    "labels.pending",
  ]);
  assert.deepEqual(_getSlotIds(stockContracts[preset].fixtures[3].input), [
    "labels.example",
    "people.participant",
    "people.worker",
    "object.label",
    "labels.issue",
    "labels.repair",
    "labels.test",
    "labels.pending",
    "labels.notAccepted",
  ]);
});

test("grievance remedy retest admits every shipped fixture across Classic and curated faces", () => {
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
      [20, 60, 104, 150].forEach((frame) => {
        assert.doesNotThrow(() => {
          return fixtures.render(preset, fixture.input, source, frame);
        });
      });
    });
  });
});

/** Voluntary Family Reunion slot inventory and shipped fixture outcomes. */

import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { SurveillanceTravelVaccinationReunionFixtures as fixtures } from "./SurveillanceTravelVaccinationReunionFixtures";

const preset = "voluntary-family-reunion";
const CURATED_FACES = ["figtreeStudio", "inter", "jetbrainsMono"] as const;

function _getSlotIds(input: unknown): string[] {
  return fixtures.slots(preset, input, fixtures.theme()).map((slot) => {
    return slot.slotId;
  });
}

test("voluntary family reunion declares meeting, group, invitation, scenario, and optional member slots", () => {
  const defaultInput = stockContracts[preset].defaultInput;
  assert.deepEqual(_getSlotIds(defaultInput), [
    "meetingLabel",
    "groups.0.label",
    "groups.1.label",
    "invitations.0.heading",
    "invitations.0.acceptance",
    "invitations.1.heading",
    "invitations.1.acceptance",
    "scenarioCaption",
  ]);
  const shownMembers = stockContracts[preset].fixtures[3].input;
  assert.deepEqual(_getSlotIds(shownMembers), [
    "meetingLabel",
    "groups.0.label",
    "groups.1.label",
    "invitations.0.heading",
    "invitations.0.acceptance",
    "invitations.1.heading",
    "invitations.1.acceptance",
    "groups.0.members.0.label",
    "groups.0.members.1.label",
    "groups.0.members.2.label",
    "groups.1.members.0.label",
    "scenarioCaption",
  ]);
});

function _assertCuratedFixtureOutcome(
  fixtureId: string,
  input: unknown,
  font: (typeof CURATED_FACES)[number],
): void {
  const source = fixtures.theme(font);
  const report = fixtures.report(preset, input, source);
  if (fixtureId === "dense") {
    assert.equal(report.ok, false);
    assert.ok(
      report.issues.some((issue) => {
        return issue.slotId === "invitations.0.acceptance";
      }),
      `${fixtureId}/${font}:${JSON.stringify(report.issues)}`,
    );
    assert.throws(() => {
      return fixtures.render(preset, input, source, 150);
    });
    return;
  }
  assert.equal(
    report.ok,
    true,
    `${fixtureId}/${font}:${JSON.stringify(report.issues)}`,
  );
  [0, 36, 54, 84, 150].forEach((frame) => {
    assert.doesNotThrow(() => {
      return fixtures.render(preset, input, source, frame);
    });
  });
}

test("voluntary family reunion classifies shipped fixtures across Classic and curated faces", () => {
  const classic = fixtures.classic();
  stockContracts[preset].fixtures.forEach((fixture) => {
    assert.equal(fixtures.report(preset, fixture.input, classic).ok, true);
    [0, 36, 54, 84, 150].forEach((frame) => {
      assert.doesNotThrow(() => {
        return fixtures.render(preset, fixture.input, classic, frame);
      });
    });
    CURATED_FACES.forEach((font) => {
      _assertCuratedFixtureOutcome(fixture.id, fixture.input, font);
    });
  });
});

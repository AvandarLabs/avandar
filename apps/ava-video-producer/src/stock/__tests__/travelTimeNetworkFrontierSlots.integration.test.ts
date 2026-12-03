/** Travel Time Network Frontier slot inventory and shipped fixture outcomes. */

import assert from "node:assert/strict";
import test from "node:test";
import { prop } from "@avandar/utils";
import { stockContracts } from "../registry/stockContracts";
import { SurveillanceTravelVaccinationReunionFixtures as fixtures } from "./SurveillanceTravelVaccinationReunionFixtures";

const preset = "travel-time-network-frontier";
const CURATED_FACES = ["figtreeStudio", "inter", "jetbrainsMono"] as const;

function _getSlotIds(input: unknown): string[] {
  return fixtures.slots(preset, input, fixtures.theme()).map(prop("slotId"));
}

test("travel time network frontier declares headers, markers, ledger rows, and conditional costs", () => {
  const defaultInput = stockContracts[preset].defaultInput;
  assert.deepEqual(_getSlotIds(defaultInput), [
    "modeLabel",
    "budgetMinutes",
    "nodes.0.marker",
    "nodes.0.index",
    "nodes.0.label",
    "nodes.0.cost",
    "nodes.1.marker",
    "nodes.1.index",
    "nodes.1.label",
    "nodes.1.cost",
    "nodes.2.marker",
    "nodes.2.index",
    "nodes.2.label",
    "nodes.2.cost",
    "nodes.3.marker",
    "nodes.3.index",
    "nodes.3.label",
    "nodes.3.cost",
    "roads.0.id",
    "roads.0.minutes",
    "roads.1.id",
    "roads.1.minutes",
    "roads.2.id",
    "roads.2.minutes",
  ]);
  const hiddenCostsIds = _getSlotIds({ ...defaultInput, showCosts: false });
  assert.ok(
    hiddenCostsIds.every((id) => {
      return !id.endsWith(".cost") && !id.startsWith("roads.");
    }),
  );
  assert.equal(hiddenCostsIds.length, 14);
});

function _assertCuratedFixtureOutcome(
  fixtureId: string,
  input: unknown,
  font: (typeof CURATED_FACES)[number],
): void {
  const source = fixtures.theme(font);
  const report = fixtures.report(preset, input, source);
  if (fixtureId === "minimum") {
    assert.equal(report.ok, false);
    assert.ok(
      report.issues.some((issue) => {
        return (
          issue.slotId === "roads.1.id" &&
          issue.reason === "unsupported-sequence"
        );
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
  [0, 68, 150].forEach((frame) => {
    assert.doesNotThrow(() => {
      return fixtures.render(preset, input, source, frame);
    });
  });
}

test("travel time network frontier classifies shipped fixtures across Classic and curated faces", () => {
  const classic = fixtures.classic();
  stockContracts[preset].fixtures.forEach((fixture) => {
    assert.equal(fixtures.report(preset, fixture.input, classic).ok, true);
    [0, 68, 150].forEach((frame) => {
      assert.doesNotThrow(() => {
        return fixtures.render(preset, fixture.input, classic, frame);
      });
    });
    CURATED_FACES.forEach((font) => {
      _assertCuratedFixtureOutcome(fixture.id, fixture.input, font);
    });
  });
});

/** Missed Visit Reconnect slot inventory and shipped fixture outcomes. */

import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { SuppressionReconnectClinicRevisitsFixtures as fixtures } from "./SuppressionReconnectClinicRevisitsFixtures";
import type { Input } from "../presets/MissedVisitReconnect/MissedVisitReconnect.schema";

const preset = "missed-visit-reconnect";

function _getSlotIds(input: Readonly<Input>): string[] {
  return fixtures.slots(preset, input, fixtures.theme()).map((slot) => {
    return slot.slotId;
  });
}

test("missed visit reconnect declares setting, case, and conditional ledger slots only when mounted", () => {
  const defaultInput = stockContracts[preset].defaultInput;
  assert.deepEqual(_getSlotIds(defaultInput), [
    "sceneLabel",
    "places.homeLabel",
    "places.calendarLabel",
    "places.clinicLabel",
    "cases.0.label",
    "cases.1.label",
    "cases.2.label",
    "cases.3.label",
    "outcomes.unreached.count",
    "copy.unreached",
    "outcomes.contacted.count",
    "copy.contacted",
    "outcomes.booked.count",
    "copy.booked",
    "outcomes.attended.count",
    "copy.attended",
    "copy.group",
    "ledger.groupTotal",
    "copy.attempts",
    "ledger.attemptTotal",
  ]);
  const toggledIds = new Set(
    _getSlotIds({
      ...defaultInput,
      showOutcomeLedger: false,
      showAttemptCount: false,
    }),
  );
  assert.equal(toggledIds.has("outcomes.unreached.count"), false);
  assert.equal(toggledIds.has("copy.attempts"), false);
  assert.equal(toggledIds.has("ledger.attemptTotal"), false);
  assert.equal(toggledIds.has("copy.group"), true);
  assert.equal(toggledIds.has("ledger.groupTotal"), true);
});

test("missed visit reconnect classifies shipped fixtures honestly across Classic and curated faces", () => {
  const curatedPass = new Set(["default", "minimum", "changed", "toggles"]);
  const sources = [
    ["classic", fixtures.classic(), true],
    ["figtreeStudio", fixtures.theme("figtreeStudio"), false],
    ["inter", fixtures.theme("inter"), false],
    ["jetbrainsMono", fixtures.theme("jetbrainsMono"), false],
  ] as const;
  sources.forEach(([label, source, isClassic]) => {
    stockContracts[preset].fixtures.forEach((fixture) => {
      const report = fixtures.report(preset, fixture.input, source);
      const shouldPass = isClassic || curatedPass.has(fixture.id);
      assert.equal(
        report.ok,
        shouldPass,
        `${fixture.id}/${label}:${JSON.stringify(report.issues)}`,
      );
      if (shouldPass) {
        [30, 96, 150].forEach((frame) => {
          assert.doesNotThrow(() => {
            return fixtures.render(preset, fixture.input, source, frame);
          });
        });
      } else {
        assert.ok(
          report.issues.some((issue) => {
            return issue.reason === "unsupported-sequence";
          }),
          `${fixture.id}/${label}:${JSON.stringify(report.issues)}`,
        );
      }
    });
  });
});

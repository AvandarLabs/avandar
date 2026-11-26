/** Mobile Clinic Relocation slot inventory and shipped fixture outcomes. */

import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { SuppressionReconnectClinicRevisitsFixtures as fixtures } from "./SuppressionReconnectClinicRevisitsFixtures";
import type { Input } from "../presets/MobileClinicRelocation/MobileClinicRelocation.schema";

const preset = "mobile-clinic-relocation";

function _getSlotIds(input: Readonly<Input>): string[] {
  return fixtures.slots(preset, input, fixtures.theme()).map((slot) => {
    return slot.slotId;
  });
}

test("mobile clinic relocation declares map, site, slot, people, and conditional ledger slots", () => {
  const defaultInput = stockContracts[preset].defaultInput;
  assert.deepEqual(_getSlotIds(defaultInput), [
    "sceneLabel",
    "copy.map",
    "copy.clinic",
    "sites.0.label",
    "sites.1.label",
    "slots.0.label",
    "slots.1.label",
    "slots.2.label",
    "slots.3.label",
    "people.0.label",
    "people.1.label",
    "people.2.label",
    "people.3.label",
    "people.4.label",
    "ledger.people.value",
    "copy.people",
    "ledger.booked.value",
    "copy.booked",
    "ledger.unbooked.value",
    "copy.unbooked",
    "ledger.slots.value",
    "copy.slots",
    "ledger.open.value",
    "copy.open",
  ]);
  const hiddenIds = new Set(
    _getSlotIds({ ...defaultInput, showSlotLedger: false }),
  );
  assert.equal(hiddenIds.has("ledger.slots.value"), false);
  assert.equal(hiddenIds.has("copy.open"), false);
  assert.equal(hiddenIds.has("ledger.people.value"), true);
});

test("mobile clinic relocation classifies shipped fixtures across Classic and curated faces", () => {
  const curatedPass = new Set([
    "default",
    "minimum",
    "dense",
    "changed",
    "toggled",
  ]);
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
        [30, 72, 150].forEach((frame) => {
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

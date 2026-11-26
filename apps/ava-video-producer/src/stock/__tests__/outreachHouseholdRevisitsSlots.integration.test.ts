/** Outreach Household Revisits slot inventory and shipped fixture outcomes. */

import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { SuppressionReconnectClinicRevisitsFixtures as fixtures } from "./SuppressionReconnectClinicRevisitsFixtures";
import type { Input } from "../presets/OutreachHouseholdRevisits/OutreachHouseholdRevisits.schema";

const preset = "outreach-household-revisits";

function _getSlotIds(input: Readonly<Input>): string[] {
  return fixtures.slots(preset, input, fixtures.theme()).map((slot) => {
    return slot.slotId;
  });
}

test("outreach household revisits declares map, household, and conditional ledger slots with envelopes", () => {
  const defaultInput = stockContracts[preset].defaultInput;
  const defaultSlots = fixtures.slots(preset, defaultInput, fixtures.theme());
  const defaultIds = new Set(
    defaultSlots.map((slot) => {
      return slot.slotId;
    }),
  );
  assert.equal(defaultIds.has("sceneLabel"), true);
  assert.equal(defaultIds.has("copy.map"), true);
  assert.equal(defaultIds.has("households.0.mapIndex"), true);
  assert.equal(defaultIds.has("households.5.label"), true);
  assert.equal(defaultIds.has("ledger.visits.value"), true);
  assert.deepEqual(
    defaultSlots.find((slot) => {
      return slot.slotId === "ledger.visits.value";
    })?.envelopeTexts,
    ["0", "1", "2", "3", "4", "5"],
  );
  const toggledIds = new Set(
    _getSlotIds({ ...defaultInput, showUniqueLedger: false }),
  );
  assert.equal(toggledIds.has("ledger.visits.value"), false);
  assert.equal(toggledIds.has("copy.visited"), false);
  assert.equal(toggledIds.has("ledger.contacted.value"), true);
});

test("outreach household revisits classifies shipped fixtures honestly across Classic and curated faces", () => {
  const curatedPass = new Set(["minimum", "changed"]);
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
        [24, 72, 150].forEach((frame) => {
          assert.doesNotThrow(() => {
            return fixtures.render(preset, fixture.input, source, frame);
          });
        });
      } else {
        assert.ok(
          report.issues.some((issue) => {
            return /^households\.[01]\.mapIndex$/.test(issue.slotId);
          }),
          `${fixture.id}/${label}:${JSON.stringify(report.issues)}`,
        );
      }
    });
  });
});

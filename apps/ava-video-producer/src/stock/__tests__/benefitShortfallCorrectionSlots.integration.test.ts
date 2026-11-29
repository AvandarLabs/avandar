/** Benefit Shortfall Correction slot inventory and shipped fixture outcomes. */

import assert from "node:assert/strict";
import test from "node:test";
import { prop } from "@avandar/utils";
import { stockContracts } from "../registry/stockContracts";
import { AidAquiferBatteryBenefitFixtures as fixtures } from "./AidAquiferBatteryBenefitFixtures";
import type { Input } from "../presets/BenefitShortfallCorrection/BenefitShortfallCorrection.schema";

const preset = "benefit-shortfall-correction";

function _getSlotIds(input: Input): string[] {
  return fixtures.slots(preset, input, fixtures.theme()).map(prop("slotId"));
}

test("benefit shortfall correction declares totals slots only when showTotals is enabled", () => {
  const defaultInput = stockContracts[preset].defaultInput;
  assert.deepEqual(_getSlotIds(defaultInput), [
    "exampleLabel",
    "people.participant",
    "people.worker",
    "unitLabel",
    "payments.0.label",
    "labels.stated",
    "totals.stated",
    "labels.received",
    "totals.received",
    "labels.correction",
    "totals.correction",
    "labels.unresolved",
    "totals.unresolved",
  ]);

  const hiddenTotalsIds = _getSlotIds({ ...defaultInput, showTotals: false });
  assert.deepEqual(hiddenTotalsIds, [
    "exampleLabel",
    "people.participant",
    "people.worker",
    "unitLabel",
    "payments.0.label",
    "labels.stated",
    "labels.received",
    "labels.correction",
    "labels.unresolved",
  ]);
});

test("benefit shortfall correction admits every shipped fixture across Classic and curated faces", () => {
  (["arial", "figtreeStudio", "inter", "jetbrainsMono"] as const).forEach(
    (font) => {
      const source = fixtures.theme(font);
      stockContracts[preset].fixtures.forEach((fixture) => {
        const report = fixtures.report(preset, fixture.input, source);
        assert.equal(
          report.ok,
          true,
          `${fixture.id}/${font}:${JSON.stringify(report.issues)}`,
        );
        [20, 65, 90, 150].forEach((frame) => {
          assert.doesNotThrow(() => {
            return fixtures.render(preset, fixture.input, source, frame);
          });
        });
      });
    },
  );
});

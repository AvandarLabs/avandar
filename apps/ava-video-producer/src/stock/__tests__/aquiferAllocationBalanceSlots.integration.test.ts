/** Aquifer Allocation Balance slot inventory and shipped fixture outcomes. */

import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { AidAquiferBatteryBenefitFixtures as fixtures } from "./AidAquiferBatteryBenefitFixtures";
import type { Input } from "../presets/AquiferAllocationBalance/AquiferAllocationBalance.schema";

const preset = "aquifer-allocation-balance";

function _getSlotIds(input: Input): string[] {
  return fixtures.slots(preset, input, fixtures.theme()).map((slot) => {
    return slot.slotId;
  });
}

test("aquifer allocation balance declares unallocated flow key and budget slots only when shown", () => {
  const defaultInput = stockContracts[preset].defaultInput;
  const defaultIds = _getSlotIds(defaultInput);
  assert.ok(defaultIds.includes("flowKeys.unallocated"));
  assert.ok(defaultIds.includes("budget.unallocated.key"));
  assert.ok(defaultIds.includes("budget.unallocated.label"));
  assert.ok(defaultIds.includes("budget.unallocated.value"));
  assert.equal(defaultIds.length, 30);

  const hiddenIds = _getSlotIds({
    ...defaultInput,
    showUnallocatedRequest: false,
  });
  assert.equal(hiddenIds.includes("flowKeys.unallocated"), false);
  assert.equal(hiddenIds.includes("budget.unallocated.key"), false);
  assert.equal(hiddenIds.includes("budget.unallocated.label"), false);
  assert.equal(hiddenIds.includes("budget.unallocated.value"), false);
  assert.equal(hiddenIds.length, 26);
});

test("aquifer allocation balance classifies shipped fixtures honestly across Classic and curated faces", () => {
  (["arial", "figtreeStudio", "inter", "jetbrainsMono"] as const).forEach(
    (font) => {
      const source = fixtures.theme(font);
      stockContracts[preset].fixtures.forEach((fixture) => {
        const report = fixtures.report(preset, fixture.input, source);
        const shouldPass = font === "arial" || fixture.id !== "dense";
        assert.equal(
          report.ok,
          shouldPass,
          `${fixture.id}/${font}:${JSON.stringify(report.issues)}`,
        );
        if (shouldPass) {
          [24, 90, 150].forEach((frame) => {
            assert.doesNotThrow(() => {
              return fixtures.render(preset, fixture.input, source, frame);
            });
          });
        } else {
          assert.ok(
            report.issues.some((issue) => {
              return issue.reason === "unsupported-sequence";
            }),
            `${fixture.id}/${font}:${JSON.stringify(report.issues)}`,
          );
        }
      });
    },
  );
});

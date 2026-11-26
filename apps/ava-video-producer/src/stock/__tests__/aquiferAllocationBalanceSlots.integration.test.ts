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
  const defaultIds = new Set(_getSlotIds(defaultInput));
  assert.ok(defaultIds.has("flowKeys.unallocated"));
  assert.ok(defaultIds.has("budget.unallocated.key"));
  assert.ok(defaultIds.has("budget.unallocated.label"));
  assert.ok(defaultIds.has("budget.unallocated.value"));
  assert.equal(defaultIds.size, 30);

  const hiddenIds = new Set(
    _getSlotIds({
      ...defaultInput,
      showUnallocatedRequest: false,
    }),
  );
  assert.equal(hiddenIds.has("flowKeys.unallocated"), false);
  assert.equal(hiddenIds.has("budget.unallocated.key"), false);
  assert.equal(hiddenIds.has("budget.unallocated.label"), false);
  assert.equal(hiddenIds.has("budget.unallocated.value"), false);
  assert.equal(hiddenIds.size, 26);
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

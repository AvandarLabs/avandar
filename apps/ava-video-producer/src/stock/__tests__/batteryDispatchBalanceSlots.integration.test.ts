/** Battery Dispatch Balance slot inventory and shipped fixture outcomes. */

import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { AidAquiferBatteryBenefitFixtures as fixtures } from "./AidAquiferBatteryBenefitFixtures";
import type { Input } from "../presets/BatteryDispatchBalance/BatteryDispatchBalance.schema";

const preset = "battery-dispatch-balance";

function _getSlotIds(input: Input): string[] {
  return fixtures.slots(preset, input, fixtures.theme()).map((slot) => {
    return slot.slotId;
  });
}

test("battery dispatch balance declares window, decision, equation, and operator slots in both orientations", () => {
  const defaultInput = stockContracts[preset].defaultInput;
  const horizontalSlots = fixtures.slots(
    preset,
    defaultInput,
    fixtures.theme(),
  );
  const verticalSlots = fixtures.slots(
    preset,
    { ...defaultInput, orientation: "vertical" },
    fixtures.theme(),
  );
  assert.equal(horizontalSlots.length, 28);
  assert.deepEqual(_getSlotIds(defaultInput), [
    ...verticalSlots.map((slot) => {
      return slot.slotId;
    }),
  ]);
  const horizontalCap = horizontalSlots.find((slot) => {
    return slot.slotId === "copy.capacity";
  });
  const verticalCap = verticalSlots.find((slot) => {
    return slot.slotId === "copy.capacity";
  });
  assert.equal(horizontalCap?.x, 310);
  assert.equal(verticalCap?.x, 500);
});

test("battery dispatch balance classifies shipped fixtures honestly across Classic and curated faces", () => {
  (["arial", "figtreeStudio", "inter", "jetbrainsMono"] as const).forEach(
    (font) => {
      const source = fixtures.theme(font);
      stockContracts[preset].fixtures.forEach((fixture) => {
        const report = fixtures.report(preset, fixture.input, source);
        const isDense =
          fixture.id === "dense" || fixture.id === "vertical-dense";
        const shouldPass = font === "arial" || !isDense;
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

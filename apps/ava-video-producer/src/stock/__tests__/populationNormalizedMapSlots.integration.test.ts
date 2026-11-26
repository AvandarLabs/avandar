/** Population Normalized Map slot inventory and shipped fixture outcomes. */

import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { ParcelPopulationConversationWorksFixtures as fixtures } from "./ParcelPopulationConversationWorksFixtures";

const preset = "population-normalized-map";

function _getSlotIds(input: unknown): string[] {
  return fixtures.slots(preset, input, fixtures.theme()).map((slot) => {
    return slot.slotId;
  });
}

test("population normalized map declares legend, envelope, and per-zone fraction slots", () => {
  const defaultInput = stockContracts[preset].defaultInput;
  assert.deepEqual(_getSlotIds(defaultInput), [
    "copy.context",
    "copy.legend",
    "colorDomains.range",
    "copy.records",
    "copy.population",
    "copy.per",
    "periodLabel",
    "rateBase",
    "rateBase.normalized",
    "zones.0.label",
    "zones.0.records",
    "zones.0.population",
    "zones.0.value",
    "zones.1.label",
    "zones.1.records",
    "zones.1.population",
    "zones.1.value",
  ]);
  const slots = fixtures.slots(preset, defaultInput, fixtures.theme());
  const legendSlot = slots.find((slot) => {
    return slot.slotId === "copy.legend";
  });
  const valueSlot = slots.find((slot) => {
    return slot.slotId === "zones.0.value";
  });
  assert.deepEqual(legendSlot?.envelopeTexts, [
    defaultInput.copy.normalizedLegend,
  ]);
  assert.deepEqual(valueSlot?.envelopeTexts, ["10"]);
});

test("population normalized map admits every shipped fixture across Classic and curated faces", () => {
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
      [0, 36, 72, 108, 150, 179].forEach((frame) => {
        assert.doesNotThrow(() => {
          return fixtures.render(preset, fixture.input, source, frame);
        });
      });
    });
  });
});

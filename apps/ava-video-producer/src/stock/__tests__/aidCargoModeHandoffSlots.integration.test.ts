/** Aid Cargo Mode Handoff slot inventory and shipped fixture outcomes. */

import assert from "node:assert/strict";
import test from "node:test";
import { prop } from "@avandar/utils";
import { stockContracts } from "../registry/stockContracts";
import { AidAquiferBatteryBenefitFixtures as fixtures } from "./AidAquiferBatteryBenefitFixtures";
import type { Input } from "../presets/AidCargoModeHandoff/AidCargoModeHandoff.schema";

const preset = "aid-cargo-mode-handoff";

function _getSlotIds(input: Input): string[] {
  return fixtures.slots(preset, input, fixtures.theme()).map(prop("slotId"));
}

test("aid cargo mode handoff declares parcel legend slots only when parcel labels are enabled", () => {
  const defaultInput = stockContracts[preset].defaultInput;
  assert.deepEqual(_getSlotIds(defaultInput), [
    "scenarioCaption",
    "receivingLabel",
    "carriers.0.handoffLabel",
    "carriers.1.handoffLabel",
    "carriers.2.handoffLabel",
    "parcels.0.legendOrdinal",
    "parcels.0.label",
    "parcels.1.legendOrdinal",
    "parcels.1.label",
    "parcels.0.ordinal",
    "parcels.1.ordinal",
  ]);

  const hiddenLabelsInput: Input = {
    ...defaultInput,
    showParcelLabels: false,
  };
  assert.deepEqual(_getSlotIds(hiddenLabelsInput), [
    "scenarioCaption",
    "receivingLabel",
    "carriers.0.handoffLabel",
    "carriers.1.handoffLabel",
    "carriers.2.handoffLabel",
    "parcels.0.ordinal",
    "parcels.1.ordinal",
  ]);
});

test("aid cargo mode handoff classifies shipped fixtures honestly across Classic and curated faces", () => {
  (["arial", "figtreeStudio", "inter", "jetbrainsMono"] as const).forEach(
    (font) => {
      const source = fixtures.theme(font);
      stockContracts[preset].fixtures.forEach((fixture) => {
        const report = fixtures.report(preset, fixture.input, source);
        const shouldPass = font === "arial" || fixture.id === "minimum";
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
              return (
                issue.slotId === "parcels.0.ordinal" &&
                (issue.reason === "word-overflow" ||
                  issue.reason === "height-overflow")
              );
            }),
            `${fixture.id}/${font}:${JSON.stringify(report.issues)}`,
          );
        }
      });
    },
  );
});

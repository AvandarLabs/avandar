/** Chosen Service Access slot inventory and shipped fixture outcomes. */

import assert from "node:assert/strict";
import test from "node:test";
import { prop } from "@avandar/utils";
import { stockContracts } from "../registry/stockContracts";
import { ChosenClassroomClusterColdChainFixtures as fixtures } from "./ChosenClassroomClusterColdChainFixtures";
import type { Input } from "../presets/ChosenServiceAccess/ChosenServiceAccess.schema";

const preset = "chosen-service-access";

function _getSlotIds(input: Input): string[] {
  return fixtures.slots(preset, input, fixtures.theme()).map(prop("slotId"));
}

test("chosen service access declares service, choice, actor, and caption slots only when mounted", () => {
  const defaultInput = stockContracts[preset].defaultInput;
  assert.deepEqual(_getSlotIds(defaultInput), [
    "services.0.label",
    "services.1.label",
    "labels.choice",
    "labels.participant",
    "labels.staff",
    "scenarioCaption",
  ]);

  const hiddenChoiceInput: Input = {
    ...defaultInput,
    showChoiceLabel: false,
  };
  assert.deepEqual(_getSlotIds(hiddenChoiceInput), [
    "services.0.label",
    "services.1.label",
    "labels.participant",
    "labels.staff",
    "scenarioCaption",
  ]);

  const denseInput = stockContracts[preset].fixtures[2].input;
  assert.deepEqual(_getSlotIds(denseInput), [
    "services.0.label",
    "services.1.label",
    "services.2.label",
    "labels.choice",
    "labels.participant",
    "labels.staff",
    "scenarioCaption",
  ]);
});

test("chosen service access admits all shipped fixtures across Classic and curated faces", () => {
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
        [18, 60, 150].forEach((frame) => {
          assert.doesNotThrow(() => {
            return fixtures.render(preset, fixture.input, source, frame);
          });
        });
      });
    },
  );
});

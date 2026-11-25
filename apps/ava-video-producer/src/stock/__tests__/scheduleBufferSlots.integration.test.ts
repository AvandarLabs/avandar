/** Schedule Buffer slot inventory and shipped fixture outcomes. */
import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { PriorityRejectRevisionScheduleFixtures as fixtures } from "./PriorityRejectRevisionScheduleFixtures";

const preset = "schedule-buffer";

test("schedule buffer declares backdrop and external card slots with conditional duration and unit labels", () => {
  const defaultInput = stockContracts[preset].defaultInput;
  assert.deepEqual(
    fixtures.slots(preset, defaultInput, fixtures.theme()).map((slot) => {
      return slot.slotId;
    }),
    [
      "resultLabel",
      "scheduleLabels.deadline",
      "tasks.0.label",
      "tasks.0.duration",
      "tasks.0.unitLabel",
      "tasks.1.label",
      "tasks.1.duration",
      "tasks.1.unitLabel",
      "tasks.2.label",
      "tasks.2.duration",
      "tasks.2.unitLabel",
      "scheduleLabels.reserve",
      "reserve.remaining",
      "reserve.unitLabel",
      "interruption.label",
      "interruption.duration",
      "interruption.unitLabel",
    ],
  );

  const hiddenValuesInput = stockContracts[preset].fixtures[3].input;
  assert.deepEqual(
    fixtures.slots(preset, hiddenValuesInput, fixtures.theme()).map((slot) => {
      return slot.slotId;
    }),
    [
      "resultLabel",
      "scheduleLabels.deadline",
      "tasks.0.label",
      "tasks.1.label",
      "tasks.2.label",
      "scheduleLabels.reserve",
      "interruption.label",
    ],
  );
});

test("schedule buffer admits every shipped fixture across Classic and curated faces", () => {
  stockContracts[preset].fixtures.forEach((fixture) => {
    (["arial", "figtreeStudio", "inter", "jetbrainsMono"] as const).forEach(
      (font) => {
        const source = fixtures.theme(font);
        const report = fixtures.report(preset, fixture.input, source);
        assert.equal(
          report.ok,
          true,
          `${fixture.id}/${font}:${JSON.stringify(report.issues)}`,
        );
        [0, 44, 74, 96, 118, 150, 179].forEach((frame) => {
          assert.doesNotThrow(() => {
            return fixtures.render(preset, fixture.input, source, frame);
          });
        });
      },
    );
  });
});

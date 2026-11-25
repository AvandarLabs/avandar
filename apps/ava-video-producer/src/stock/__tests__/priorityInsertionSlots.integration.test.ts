/** Priority Insertion slot inventory and shipped fixture outcomes. */
import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { PriorityRejectRevisionScheduleFixtures as fixtures } from "./PriorityRejectRevisionScheduleFixtures";

const preset = "priority-insertion";

test("priority insertion declares headings, position indices, queue labels, and incoming item", () => {
  const defaultInput = stockContracts[preset].defaultInput;
  assert.deepEqual(
    fixtures.slots(preset, defaultInput, fixtures.theme()).map((slot) => {
      return slot.slotId;
    }),
    [
      "serviceLabel",
      "priorityLabel",
      "positions.0",
      "positions.1",
      "positions.2",
      "positions.3",
      "positions.4",
      "queue.0.label",
      "queue.1.label",
      "queue.2.label",
      "queue.3.label",
      "incomingItem.label",
    ],
  );

  const minimumInput = stockContracts[preset].fixtures[1].input;
  assert.deepEqual(
    fixtures.slots(preset, minimumInput, fixtures.theme()).map((slot) => {
      return slot.slotId;
    }),
    [
      "serviceLabel",
      "priorityLabel",
      "positions.0",
      "positions.1",
      "positions.2",
      "positions.3",
      "queue.0.label",
      "queue.1.label",
      "queue.2.label",
      "incomingItem.label",
    ],
  );
});

test("priority insertion admits every shipped fixture across Classic and curated faces", () => {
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
        [0, 38, 64, 108, 120, 150, 179].forEach((frame) => {
          assert.doesNotThrow(() => {
            return fixtures.render(preset, fixture.input, source, frame);
          });
        });
      },
    );
  });
});

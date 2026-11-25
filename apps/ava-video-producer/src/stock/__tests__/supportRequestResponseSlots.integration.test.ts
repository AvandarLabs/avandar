/** Support Request Response checked slot inventory and fixture outcomes. */
import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { RevenueBoundaryApertureSupportFixtures as fixtures } from "./RevenueBoundaryApertureSupportFixtures";

const preset = "support-request-response";

test("support request response declares bubbles, task, participants, conditional shared, and footer slots", () => {
  const defaultInput = stockContracts[preset].defaultInput;
  assert.deepEqual(
    fixtures.slots(preset, defaultInput, fixtures.theme()).map((slot) => {
      return slot.slotId;
    }),
    [
      "requestText",
      "response.text",
      "task.label",
      "people.colleague",
      "people.requester",
      "labels.ownedBy",
      "labels.open",
      "labels.shared",
      "labels.example",
    ],
  );

  const declinedInput = stockContracts[preset].fixtures[1].input;
  const declinedIds = fixtures
    .slots(preset, declinedInput, fixtures.theme())
    .map((slot) => {
      return slot.slotId;
    });
  assert.ok(
    !declinedIds.includes("labels.shared"),
    "declines omits labels.shared",
  );
  assert.equal(declinedIds.length, 8);
});

test("support request response admits all shipped fixtures across Classic and all three curated faces", () => {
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
        [0, 12, 43, 89, 105, 131, 150, 179].forEach((frame) => {
          assert.doesNotThrow(() => {
            return fixtures.render(preset, fixture.input, source, frame);
          });
        });
      },
    );
  });
});

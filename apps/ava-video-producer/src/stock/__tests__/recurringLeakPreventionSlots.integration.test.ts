/** Recurring Leak Prevention slot inventory and fixture outcomes. */
import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { PluginTransferSnapshotLeakFixtures as fixtures } from "./PluginTransferSnapshotLeakFixtures";

const preset = "recurring-leak-prevention";

test("recurring leak prevention declares example, fixture, worker, phase, repair, and observation slots", () => {
  const defaultInput = stockContracts[preset].defaultInput;
  assert.deepEqual(
    fixtures.slots(preset, defaultInput, fixtures.theme()).map((slot) => {
      return slot.slotId;
    }),
    [
      "labels.example",
      "fixtureLabel",
      "workerLabel",
      "labels.containment",
      "labels.repair",
      "labels.test",
      "repair.label",
      "labels.stopped",
    ],
  );

  const minimumInput = stockContracts[preset].fixtures[1].input;
  assert.deepEqual(
    fixtures.slots(preset, minimumInput, fixtures.theme()).map((slot) => {
      return slot.slotId;
    }),
    [
      "labels.example",
      "fixtureLabel",
      "workerLabel",
      "repair.label",
      "labels.untested",
    ],
  );

  const untestedWithCaptions = {
    ...defaultInput,
    retest: "not-tested" as const,
    showPhaseCaptions: true,
  };
  assert.deepEqual(
    fixtures
      .slots(preset, untestedWithCaptions, fixtures.theme())
      .map((slot) => {
        return slot.slotId;
      }),
    [
      "labels.example",
      "fixtureLabel",
      "workerLabel",
      "labels.containment",
      "labels.repair",
      "repair.label",
      "labels.untested",
    ],
  );
});

test("recurring leak prevention classifies shipped fixtures honestly across Classic and curated faces", () => {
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
        [0, 12, 39, 55, 63, 90, 107, 150, 179].forEach((frame) => {
          assert.doesNotThrow(() => {
            return fixtures.render(preset, fixture.input, source, frame);
          });
        });
      },
    );
  });
});

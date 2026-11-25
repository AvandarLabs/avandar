/** Serviceable Panel Swap slot inventory and shipped fixture outcomes. */
import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { PanelJigTableWeaveFixtures as fixtures } from "./PanelJigTableWeaveFixtures";

const preset = "serviceable-panel-swap";

test("serviceable panel swap declares captions, worker, module, and replacement slots", () => {
  const defaultInput = stockContracts[preset].defaultInput;
  assert.deepEqual(
    fixtures.slots(preset, defaultInput, fixtures.theme()).map((slot) => {
      return slot.slotId;
    }),
    [
      "labels.whole",
      "labels.retained",
      "labels.example",
      "workerLabel",
      "labels.changed",
      "labels.removed",
      "modules.0.label",
      "modules.1.label",
      "modules.2.label",
      "replacement.label",
    ],
  );

  const minimumInput = stockContracts[preset].fixtures[1].input;
  assert.deepEqual(
    fixtures.slots(preset, minimumInput, fixtures.theme()).map((slot) => {
      return slot.slotId;
    }),
    [
      "labels.whole",
      "labels.retained",
      "labels.example",
      "workerLabel",
      "labels.changed",
      "labels.removed",
      "modules.0.label",
      "modules.1.label",
      "replacement.label",
    ],
  );
});

test("serviceable panel swap classifies shipped fixtures honestly across Classic and curated faces", () => {
  stockContracts[preset].fixtures.forEach((fixture) => {
    (["arial", "figtreeStudio", "inter", "jetbrainsMono"] as const).forEach(
      (font) => {
        const source = fixtures.theme(font);
        const report = fixtures.report(preset, fixture.input, source);
        if (fixture.id === "dense" && font !== "arial") {
          assert.equal(report.ok, false);
          assert.ok(
            report.issues.some((issue) => {
              return issue.slotId === "modules.3.label";
            }) &&
              report.issues.some((issue) => {
                return issue.slotId === "replacement.label";
              }),
            `${fixture.id}/${font}:${JSON.stringify(report.issues)}`,
          );
          assert.throws(() => {
            return fixtures.render(preset, fixture.input, source, 86);
          });
          return;
        }
        assert.equal(
          report.ok,
          true,
          `${fixture.id}/${font}:${JSON.stringify(report.issues)}`,
        );
        [0, 45, 78, 88, 100, 117, 150, 179].forEach((frame) => {
          assert.doesNotThrow(() => {
            return fixtures.render(preset, fixture.input, source, frame);
          });
        });
      },
    );
  });
});

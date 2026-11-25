/** Plugin Capability Install slot inventory and fixture outcomes. */
import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { PluginTransferSnapshotLeakFixtures as fixtures } from "./PluginTransferSnapshotLeakFixtures";

const preset = "plugin-capability-install";

test("plugin capability install declares static, record, utility, socket status, and conditional tally slots", () => {
  const defaultInput = stockContracts[preset].defaultInput;
  assert.deepEqual(
    fixtures.slots(preset, defaultInput, fixtures.theme()).map((slot) => {
      return slot.slotId;
    }),
    [
      "copy.workspace",
      "copy.records",
      "utility.fieldLabel",
      "copy.example",
      "records.0.id",
      "records.0.categoryLabel",
      "records.1.id",
      "records.1.categoryLabel",
      "records.2.id",
      "records.2.categoryLabel",
      "records.3.id",
      "records.3.categoryLabel",
      "utility.label",
      "utility.operationLabel",
      "copy.emptySocket",
      "copy.installed",
      "installation.decisionLabel",
      "copy.result",
      "categories.0.label",
      "categories.0.count",
      "categories.1.label",
      "categories.1.count",
    ],
  );

  const minimumInput = stockContracts[preset].fixtures[1].input;
  assert.deepEqual(
    fixtures.slots(preset, minimumInput, fixtures.theme()).map((slot) => {
      return slot.slotId;
    }),
    [
      "copy.workspace",
      "copy.records",
      "utility.fieldLabel",
      "copy.example",
      "records.0.categoryLabel",
      "utility.label",
      "utility.operationLabel",
      "copy.emptySocket",
      "copy.deferred",
      "installation.decisionLabel",
      "categories.0.label",
      "categories.1.label",
    ],
  );
});

test("plugin capability install admits shipped fixtures across Classic and curated faces", () => {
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
        [0, 12, 36, 60, 91, 150, 179].forEach((frame) => {
          assert.doesNotThrow(() => {
            return fixtures.render(preset, fixture.input, source, frame);
          });
        });
      },
    );
  });
});

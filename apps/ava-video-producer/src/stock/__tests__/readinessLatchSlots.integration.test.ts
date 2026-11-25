/** Readiness Latch checked text slot inventory and fixture outcomes. */
import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { ConflictLatchBlocksReportFixtures as fixtures } from "./ConflictLatchBlocksReportFixtures";

const preset = "readiness-latch";

test("readiness latch declares conditional ribbon, result, and caption slots", () => {
  const defaultInput = stockContracts[preset].defaultInput;
  assert.deepEqual(
    fixtures.slots(preset, defaultInput, fixtures.theme()).map((slot) => {
      return slot.slotId;
    }),
    [
      "participants.0.label",
      "participants.0.waiting",
      "participants.0.ready",
      "participants.1.label",
      "participants.1.waiting",
      "participants.1.ready",
      "participants.2.label",
      "participants.2.waiting",
      "participants.2.ready",
      "sharedAction",
      "copy.held",
      "copy.released",
      "copy.example",
    ],
  );

  const minimumInput = stockContracts[preset].fixtures[1].input;
  assert.deepEqual(fixtures.slots(preset, minimumInput, fixtures.theme()), []);

  const changedInput = stockContracts[preset].fixtures[3].input;
  assert.deepEqual(
    fixtures.slots(preset, changedInput, fixtures.theme()).map((slot) => {
      return slot.slotId;
    }),
    [
      "participants.0.label",
      "participants.0.waiting",
      "participants.0.ready",
      "participants.0.workUnits",
      "participants.0.unitLabel",
      "participants.1.label",
      "participants.1.waiting",
      "participants.1.workUnits",
      "participants.1.unitLabel",
      "sharedAction",
      "copy.held",
      "copy.example",
    ],
  );
});

test("readiness latch classifies all shipped fixtures honestly across Classic and curated faces", () => {
  stockContracts[preset].fixtures.forEach((fixture) => {
    const classicSource = fixtures.theme("arial");
    const classicReport = fixtures.report(preset, fixture.input, classicSource);
    assert.equal(
      classicReport.ok,
      true,
      `${fixture.id}/arial:${JSON.stringify(classicReport.issues)}`,
    );
    [0, 24, 60, 112, 122, 138, 150, 179].forEach((frame) => {
      assert.doesNotThrow(() => {
        return fixtures.render(preset, fixture.input, classicSource, frame);
      });
    });

    (["figtreeStudio", "inter", "jetbrainsMono"] as const).forEach((font) => {
      const source = fixtures.theme(font);
      const report = fixtures.report(preset, fixture.input, source);
      assert.equal(
        report.ok,
        true,
        `${fixture.id}/${font}:${JSON.stringify(report.issues)}`,
      );
      assert.doesNotThrow(() => {
        return fixtures.render(preset, fixture.input, source, 150);
      });
    });
  });
});

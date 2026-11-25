/** Field Conflict Choice checked text slot inventory and fixture checks. */
import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { getChartSource } from "./chartSlots.fixtures";
import { LockRefreshConflictFixtures as fixtures } from "./LockRefreshConflictFixtures";

const preset = "field-conflict-choice";

test("field conflict choice declares title, field labels, status captions, and candidate slots across resolved and unresolved branches", () => {
  const input = stockContracts[preset].defaultInput;
  assert.deepEqual(
    fixtures.slots(preset, input).map((slot) => {
      return slot.slotId;
    }),
    [
      "recordTitle",
      "fields.0.label",
      "fields.0.status",
      "fields.0.candidates.0.heading",
      "fields.0.candidates.0.sourceLabel",
      "fields.0.candidates.0.value",
      "fields.0.candidates.1.heading",
      "fields.0.candidates.1.sourceLabel",
      "fields.0.candidates.1.value",
      "fields.1.label",
      "fields.1.status",
      "fields.1.candidates.0.sourceLabel",
      "fields.1.candidates.0.value",
      "fields.1.candidates.1.sourceLabel",
      "fields.1.candidates.1.value",
    ],
  );
  const allResolved = stockContracts[preset].fixtures[3].input;
  assert.deepEqual(
    fixtures.slots(preset, allResolved).map((slot) => {
      return slot.slotId;
    }),
    [
      "recordTitle",
      "fields.0.label",
      "fields.0.status",
      "fields.0.candidates.0.heading",
      "fields.0.candidates.0.sourceLabel",
      "fields.0.candidates.0.value",
      "fields.0.candidates.1.heading",
      "fields.0.candidates.1.sourceLabel",
      "fields.0.candidates.1.value",
      "fields.1.label",
      "fields.1.status",
      "fields.1.candidates.0.heading",
      "fields.1.candidates.0.sourceLabel",
      "fields.1.candidates.0.value",
      "fields.1.candidates.1.heading",
      "fields.1.candidates.1.sourceLabel",
      "fields.1.candidates.1.value",
    ],
  );
});

test("field conflict choice classifies all shipped fixtures honestly across Classic and curated faces", () => {
  const curatedFonts = ["figtreeStudio", "inter", "jetbrainsMono"] as const;
  stockContracts[preset].fixtures.forEach((fixture) => {
    const classicSource = getChartSource("arial");
    const classicReport = fixtures.report(preset, fixture.input, classicSource);
    assert.equal(
      classicReport.ok,
      true,
      `${fixture.id}/arial:${JSON.stringify(classicReport.issues)}`,
    );
    [0, 24, 42, 77, 112, 150, 179].forEach((frame) => {
      assert.doesNotThrow(() => {
        return fixtures.render(preset, fixture.input, classicSource, frame);
      });
    });
    curatedFonts.forEach((font) => {
      const source = getChartSource(font);
      const report = fixtures.report(preset, fixture.input, source);
      assert.equal(
        report.ok,
        true,
        `${fixture.id}/${font}:${JSON.stringify(report.issues)}`,
      );
      const markup = fixtures.render(preset, fixture.input, source, 150);
      assert.ok(markup.includes("<text"));
    });
  });
});

/** Duplicate Review Stack checked text slot inventory and fixture checks. */
import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { getChartSource } from "./chartSlots.fixtures";
import { ReviewSpineSubscriptionFixtures as fixtures } from "./ReviewSpineSubscriptionFixtures";

const preset = "duplicate-review-stack";

test("duplicate review stack declares title, comparison label, group headings, decision labels, records, and pair roles", () => {
  const defaultInput = stockContracts[preset].defaultInput;
  assert.deepEqual(
    fixtures.slots(preset, defaultInput).map((slot) => {
      return slot.slotId;
    }),
    [
      "title",
      "comparisonFieldLabel",
      "groups.0.label",
      "groups.0.decision",
      "groups.0.alternatives",
      "groups.0.records.0.label",
      "groups.0.records.0.comparisonValue",
      "groups.0.records.0.id",
      "groups.0.records.1.label",
      "groups.0.records.1.comparisonValue",
      "groups.0.records.1.id",
      "groups.1.label",
      "groups.1.decision",
      "groups.1.records.0.label",
      "groups.1.records.0.comparisonValue",
      "groups.1.records.0.id",
      "groups.1.records.1.label",
      "groups.1.records.1.comparisonValue",
      "groups.1.records.1.id",
    ],
  );
  const pairInput = stockContracts[preset].fixtures[3].input;
  assert.deepEqual(
    fixtures.slots(preset, pairInput).map((slot) => {
      return slot.slotId;
    }),
    [
      "title",
      "comparisonFieldLabel",
      "groups.0.label",
      "groups.0.records.0.label",
      "groups.0.records.0.comparisonValue",
      "groups.0.records.0.id",
      "groups.0.records.0.role",
      "groups.0.records.1.label",
      "groups.0.records.1.comparisonValue",
      "groups.0.records.1.id",
      "groups.0.records.1.role",
      "groups.1.label",
      "groups.1.records.0.label",
      "groups.1.records.0.comparisonValue",
      "groups.1.records.0.id",
      "groups.1.records.0.role",
      "groups.1.records.1.label",
      "groups.1.records.1.comparisonValue",
      "groups.1.records.1.id",
      "groups.1.records.1.role",
    ],
  );
  const minimumInput = stockContracts[preset].fixtures[1].input;
  assert.deepEqual(
    fixtures.slots(preset, minimumInput).map((slot) => {
      return slot.slotId;
    }),
    [
      "title",
      "comparisonFieldLabel",
      "groups.0.label",
      "groups.0.decision",
      "groups.0.alternatives",
      "groups.0.records.0.label",
      "groups.0.records.0.comparisonValue",
      "groups.0.records.1.label",
      "groups.0.records.1.comparisonValue",
    ],
  );
});

test("duplicate review stack classifies all shipped fixtures honestly across Classic and curated faces", () => {
  const curatedFonts = ["figtreeStudio", "inter", "jetbrainsMono"] as const;
  stockContracts[preset].fixtures.forEach((fixture) => {
    const classicSource = getChartSource("arial");
    const classicReport = fixtures.report(preset, fixture.input, classicSource);
    assert.equal(
      classicReport.ok,
      true,
      `${fixture.id}/arial:${JSON.stringify(classicReport.issues)}`,
    );
    [0, 36, 70, 85, 100, 150, 179].forEach((frame) => {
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

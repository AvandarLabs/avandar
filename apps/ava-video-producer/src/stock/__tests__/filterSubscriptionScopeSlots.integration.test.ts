/** Filter Subscription Scope checked text slot inventory and fixtures. */
import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { getChartSource } from "./chartSlots.fixtures";
import { ReviewSpineSubscriptionFixtures as fixtures } from "./ReviewSpineSubscriptionFixtures";

const preset = "filter-subscription-scope";

test("filter subscription scope declares copy, metric, socket category, and per-view labels, rows, and totals", () => {
  const defaultInput = stockContracts[preset].defaultInput;
  assert.deepEqual(
    fixtures.slots(preset, defaultInput).map((slot) => {
      return slot.slotId;
    }),
    [
      "copy.context",
      "copy.source",
      "copy.result",
      "metric.valueLabel",
      "selectedCategory",
      "views.0.label",
      "views.0.records.0.index",
      "views.0.records.0.category",
      "views.0.records.0.value",
      "views.0.records.1.index",
      "views.0.records.1.category",
      "views.0.records.1.value",
      "views.0.records.2.index",
      "views.0.records.2.category",
      "views.0.records.2.value",
      "views.0.totalValue",
      "views.0.totalCount",
      "views.1.label",
      "views.1.records.0.index",
      "views.1.records.0.category",
      "views.1.records.0.value",
      "views.1.records.1.index",
      "views.1.records.1.category",
      "views.1.records.1.value",
      "views.1.records.2.index",
      "views.1.records.2.category",
      "views.1.records.2.value",
      "views.1.totalValue",
      "views.1.totalCount",
      "views.2.label",
      "views.2.records.0.index",
      "views.2.records.0.category",
      "views.2.records.0.value",
      "views.2.records.1.index",
      "views.2.records.1.category",
      "views.2.records.1.value",
      "views.2.records.2.index",
      "views.2.records.2.category",
      "views.2.records.2.value",
      "views.2.totalValue",
      "views.2.totalCount",
    ],
  );
  const minimumInput = stockContracts[preset].fixtures[1].input;
  assert.equal(
    fixtures.slots(preset, minimumInput).length,
    5 + 2 * (1 + 2 * 3 + 2),
  );
});

test("filter subscription scope classifies all shipped fixtures honestly across Classic and curated faces", () => {
  const curatedFonts = ["figtreeStudio", "inter", "jetbrainsMono"] as const;
  stockContracts[preset].fixtures.forEach((fixture) => {
    const classicSource = getChartSource("arial");
    const classicReport = fixtures.report(preset, fixture.input, classicSource);
    assert.equal(
      classicReport.ok,
      true,
      `${fixture.id}/arial:${JSON.stringify(classicReport.issues)}`,
    );
    [0, 40, 70, 98, 115, 139, 150, 179].forEach((frame) => {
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

/** Predicate Pushdown Boundary checked text slot inventory and fixtures. */
import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { getChartSource } from "./chartSlots.fixtures";
import { ReviewPushdownCachePlanFixtures as fixtures } from "./ReviewPushdownCachePlanFixtures";

const preset = "predicate-pushdown-boundary";

test("predicate pushdown boundary declares copy, predicate, rows, transfers, and ledger slots", () => {
  const defaultInput = stockContracts[preset].defaultInput;
  assert.deepEqual(
    fixtures.slots(preset, defaultInput).map((slot) => {
      return slot.slotId;
    }),
    [
      "copy.context",
      "copy.source",
      "copy.result",
      "labels.source",
      "labels.destination",
      "predicate.label",
      "predicate.expression",
      "predicate.unit",
      "labels.condition",
      "sourceRows.0.id",
      "sourceRows.0.value",
      "sourceRows.1.id",
      "sourceRows.1.value",
      "sourceRows.2.id",
      "sourceRows.2.value",
      "sourceRows.3.id",
      "sourceRows.3.value",
      "transferRows.0.id",
      "transferRows.0.value",
      "transferRows.1.id",
      "transferRows.1.value",
      "ledger.source.label",
      "ledger.source.total",
      "ledger.excluded.label",
      "ledger.excluded.total",
      "ledger.transferred.label",
      "ledger.transferred.total",
    ],
  );

  const minimumInput = stockContracts[preset].fixtures[1].input;
  assert.deepEqual(
    fixtures.slots(preset, minimumInput).map((slot) => {
      return slot.slotId;
    }),
    [
      "copy.context",
      "copy.source",
      "copy.result",
      "labels.source",
      "labels.destination",
      "predicate.label",
      "predicate.expression",
      "predicate.unit",
      "labels.condition",
      "sourceRows.0.id",
      "sourceRows.0.value",
      "sourceRows.1.id",
      "sourceRows.1.value",
      "transferRows.0.id",
      "transferRows.0.value",
      "ledger.source.label",
      "ledger.excluded.label",
      "ledger.transferred.label",
    ],
  );
});

test("predicate pushdown boundary classifies all shipped fixtures honestly across Classic and curated faces", () => {
  stockContracts[preset].fixtures.forEach((fixture) => {
    const classicSource = getChartSource("arial");
    const classicReport = fixtures.report(preset, fixture.input, classicSource);
    assert.equal(
      classicReport.ok,
      true,
      `${fixture.id}/arial:${JSON.stringify(classicReport.issues)}`,
    );
    [0, 13, 30, 50, 95, 110, 139, 150, 179].forEach((frame) => {
      assert.doesNotThrow(() => {
        return fixtures.render(preset, fixture.input, classicSource, frame);
      });
    });

    (["figtreeStudio", "inter", "jetbrainsMono"] as const).forEach((font) => {
      const source = getChartSource(font);
      const report = fixtures.report(preset, fixture.input, source);
      assert.equal(
        report.ok,
        true,
        `${fixture.id}/${font}:${JSON.stringify(report.issues)}`,
      );
      assert.ok(
        fixtures.render(preset, fixture.input, source, 150).includes("<text"),
      );
    });
  });
});

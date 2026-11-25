/** PDF Nearest Label Review checked text slot inventory and fixtures. */
import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { getChartSource } from "./chartSlots.fixtures";
import { ReviewPushdownCachePlanFixtures as fixtures } from "./ReviewPushdownCachePlanFixtures";

const preset = "pdf-nearest-label-review";

test("pdf nearest label review declares copy, source figure, candidate rails, extraction row, and conditional status slots", () => {
  const defaultInput = stockContracts[preset].defaultInput;
  assert.deepEqual(
    fixtures.slots(preset, defaultInput).map((slot) => {
      return slot.slotId;
    }),
    [
      "copy.context",
      "copy.source",
      "copy.result",
      "figure.text",
      "labels.0.index",
      "labels.0.text",
      "labels.0.distance",
      "labels.1.index",
      "labels.1.text",
      "labels.1.distance",
      "extraction.label",
      "extraction.figure",
      "extraction.coordinates",
      "status.ratioLabel",
      "status.ratioValue",
      "status.ambiguity",
    ],
  );

  const changedInput = stockContracts[preset].fixtures[3].input;
  assert.deepEqual(
    fixtures.slots(preset, changedInput).map((slot) => {
      return slot.slotId;
    }),
    [
      "copy.context",
      "copy.source",
      "copy.result",
      "figure.text",
      "labels.0.index",
      "labels.0.text",
      "labels.1.index",
      "labels.1.text",
      "extraction.label",
      "extraction.figure",
      "extraction.coordinates",
      "status.ambiguity",
    ],
  );

  const unresolvedInput = stockContracts[preset].fixtures[4].input;
  assert.deepEqual(
    fixtures.slots(preset, unresolvedInput).map((slot) => {
      return slot.slotId;
    }),
    [
      "copy.context",
      "copy.source",
      "copy.result",
      "figure.text",
      "labels.0.index",
      "labels.0.text",
      "labels.0.distance",
      "labels.1.index",
      "labels.1.text",
      "labels.1.distance",
      "extraction.label",
      "extraction.figure",
      "extraction.coordinates",
      "status.ratioLabel",
      "status.ratioValue",
      "status.ambiguity",
      "status.unresolved",
    ],
  );
});

test("pdf nearest label review classifies all shipped fixtures honestly across Classic and curated faces", () => {
  stockContracts[preset].fixtures.forEach((fixture) => {
    const classicSource = getChartSource("arial");
    const classicReport = fixtures.report(preset, fixture.input, classicSource);
    assert.equal(
      classicReport.ok,
      true,
      `${fixture.id}/arial:${JSON.stringify(classicReport.issues)}`,
    );
    [0, 24, 51, 95, 96, 114, 150, 179].forEach((frame) => {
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

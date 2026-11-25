/** Schema Plan Local Execution checked text slot inventory and fixtures. */
import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { ReviewPushdownCachePlanFixtures as fixtures } from "./ReviewPushdownCachePlanFixtures";

const preset = "schema-plan-local-execution";

test("schema plan local execution declares captions, local rows, exchange cards, and local query result slots", () => {
  const defaultInput = stockContracts[preset].defaultInput;
  assert.deepEqual(
    fixtures.slots(preset, defaultInput, fixtures.theme()).map((slot) => {
      return slot.slotId;
    }),
    [
      "boundaryLabels.local",
      "boundaryLabels.remote",
      "copy.context",
      "copy.before",
      "copy.after",
      "boundaryLabels.outbound",
      "boundaryLabels.inbound",
      "localRows.categoryHeader",
      "localRows.measureHeader",
      "localRows.0.category",
      "localRows.0.value",
      "localRows.1.category",
      "localRows.1.value",
      "localRows.2.category",
      "localRows.2.value",
      "outbound.question",
      "outbound.category",
      "outbound.measure",
      "inbound.planLabel",
      "boundaryLabels.result",
      "localResult.value",
      "localResult.equals",
      "localResult.category",
    ],
  );

  const minimumInput = stockContracts[preset].fixtures[1].input;
  assert.deepEqual(
    fixtures.slots(preset, minimumInput, fixtures.theme()).map((slot) => {
      return slot.slotId;
    }),
    [
      "boundaryLabels.local",
      "boundaryLabels.remote",
      "copy.context",
      "copy.before",
      "copy.after",
      "boundaryLabels.outbound",
      "boundaryLabels.inbound",
      "localRows.categoryHeader",
      "localRows.measureHeader",
      "outbound.question",
      "outbound.category",
      "outbound.measure",
      "inbound.planLabel",
      "boundaryLabels.result",
      "localResult.value",
      "localResult.equals",
      "localResult.category",
    ],
  );
});

test("schema plan local execution classifies all shipped fixtures honestly across Classic and curated faces", () => {
  stockContracts[preset].fixtures.forEach((fixture) => {
    const classicSource = fixtures.theme("arial");
    const classicReport = fixtures.report(preset, fixture.input, classicSource);
    assert.equal(
      classicReport.ok,
      true,
      `${fixture.id}/arial:${JSON.stringify(classicReport.issues)}`,
    );
    [0, 13, 30, 55, 56, 80, 110, 139, 150, 179].forEach((frame) => {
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
      assert.ok(
        fixtures.render(preset, fixture.input, source, 150).includes("<text"),
      );
    });
  });
});

/** Ordered Lock Acquisition checked text slot inventory and fixture checks. */
import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { getChartSource } from "./chartSlots.fixtures";
import { LockRefreshConflictFixtures as fixtures } from "./LockRefreshConflictFixtures";

const preset = "ordered-lock-acquisition";

test("ordered lock acquisition declares captions, trays, operations, request tiles, and original-order slots across toggles", () => {
  const input = stockContracts[preset].defaultInput;
  assert.deepEqual(
    fixtures.slots(preset, input).map((slot) => {
      return slot.slotId;
    }),
    [
      "copy.before",
      "copy.after",
      "copy.context",
      "resources.0.label",
      "resources.0.id",
      "resources.1.label",
      "resources.1.id",
      "operations.0.label",
      "operations.0.originalOrder.0",
      "operations.0.originalOrder.1",
      "operations.0.requests.0.label",
      "operations.0.requests.0.id",
      "operations.0.requests.1.label",
      "operations.0.requests.1.id",
      "operations.1.label",
      "operations.1.originalOrder.0",
      "operations.1.originalOrder.1",
      "operations.1.requests.0.label",
      "operations.1.requests.0.id",
      "operations.1.requests.1.label",
      "operations.1.requests.1.id",
    ],
  );
  const withoutOriginalOrder = { ...input, showOriginalOrder: false };
  assert.deepEqual(
    fixtures.slots(preset, withoutOriginalOrder).map((slot) => {
      return slot.slotId;
    }),
    [
      "copy.before",
      "copy.after",
      "copy.context",
      "resources.0.label",
      "resources.0.id",
      "resources.1.label",
      "resources.1.id",
      "operations.0.label",
      "operations.0.requests.0.label",
      "operations.0.requests.0.id",
      "operations.0.requests.1.label",
      "operations.0.requests.1.id",
      "operations.1.label",
      "operations.1.requests.0.label",
      "operations.1.requests.0.id",
      "operations.1.requests.1.label",
      "operations.1.requests.1.id",
    ],
  );
});

test("ordered lock acquisition classifies all shipped fixtures honestly across Classic and curated faces", () => {
  const curatedFonts = ["figtreeStudio", "inter", "jetbrainsMono"] as const;
  stockContracts[preset].fixtures.forEach((fixture) => {
    const classicSource = getChartSource("arial");
    const classicReport = fixtures.report(preset, fixture.input, classicSource);
    assert.equal(
      classicReport.ok,
      true,
      `${fixture.id}/arial:${JSON.stringify(classicReport.issues)}`,
    );
    [0, 36, 60, 72, 96, 150, 179].forEach((frame) => {
      assert.doesNotThrow(() => {
        return fixtures.render(preset, fixture.input, classicSource, frame);
      });
    });
    const expectsCuratedGlyphFailure =
      fixture.id === "minimum" || fixture.id === "dense";
    curatedFonts.forEach((font) => {
      const source = getChartSource(font);
      const report = fixtures.report(preset, fixture.input, source);
      if (expectsCuratedGlyphFailure) {
        assert.equal(report.ok, false, `${fixture.id}/${font}`);
        assert.ok(
          report.issues.every((issue) => {
            return issue.reason === "unsupported-sequence";
          }),
          `${fixture.id}/${font}:${JSON.stringify(report.issues)}`,
        );
        assert.throws(() => {
          return fixtures.render(preset, fixture.input, source, 150);
        });
      } else {
        assert.equal(
          report.ok,
          true,
          `${fixture.id}/${font}:${JSON.stringify(report.issues)}`,
        );
        const markup = fixtures.render(preset, fixture.input, source, 150);
        assert.ok(markup.includes("<text"));
      }
    });
  });
});

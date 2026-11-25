/** Entity Spine Assembly checked text slot inventory and fixture checks. */
import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { getChartSource } from "./chartSlots.fixtures";
import { ReviewSpineSubscriptionFixtures as fixtures } from "./ReviewSpineSubscriptionFixtures";

const preset = "entity-spine-assembly";

test("entity spine assembly declares copy, field, optional observation cards, spine rows, foreground groups, contributions, and sums", () => {
  const defaultInput = stockContracts[preset].defaultInput;
  assert.deepEqual(
    fixtures.slots(preset, defaultInput).map((slot) => {
      return slot.slotId;
    }),
    [
      "copy.context",
      "copy.before",
      "copy.after",
      "field.label",
      "field.unit",
      "observations.0.id",
      "observations.0.entityId",
      "observations.0.value",
      "observations.1.id",
      "observations.1.entityId",
      "observations.1.value",
      "observations.2.id",
      "observations.2.entityId",
      "observations.2.value",
      "entities.0.label",
      "entities.0.id",
      "entities.0.result",
      "entities.1.label",
      "entities.1.id",
      "entities.1.result",
      "entities.2.label",
      "entities.2.id",
      "entities.2.result",
      "groups.0.entityId",
      "groups.1.entityId",
      "contributions.0.value",
      "contributions.1.value",
      "contributions.2.value",
      "sums.0.value",
      "sums.1.value",
    ],
  );
  const minimumInput = stockContracts[preset].fixtures[1].input;
  assert.deepEqual(
    fixtures.slots(preset, minimumInput).map((slot) => {
      return slot.slotId;
    }),
    [
      "copy.context",
      "copy.before",
      "copy.after",
      "field.label",
      "field.unit",
      "entities.0.label",
      "entities.0.id",
      "entities.0.result",
      "entities.1.label",
      "entities.1.id",
      "entities.1.result",
      "groups.0.entityId",
      "contributions.0.value",
      "sums.0.value",
    ],
  );
});

test("entity spine assembly classifies all shipped fixtures honestly across Classic and curated faces", () => {
  const curatedFonts = ["figtreeStudio", "inter", "jetbrainsMono"] as const;
  stockContracts[preset].fixtures.forEach((fixture) => {
    const classicSource = getChartSource("arial");
    const classicReport = fixtures.report(preset, fixture.input, classicSource);
    assert.equal(
      classicReport.ok,
      true,
      `${fixture.id}/arial:${JSON.stringify(classicReport.issues)}`,
    );
    [0, 30, 49, 82, 105, 120, 150, 179].forEach((frame) => {
      assert.doesNotThrow(() => {
        return fixtures.render(preset, fixture.input, classicSource, frame);
      });
    });
    curatedFonts.forEach((font) => {
      const source = getChartSource(font);
      const report = fixtures.report(preset, fixture.input, source);
      if (fixture.id === "dense") {
        assert.equal(report.ok, false, `dense/${font} must reject CJK glyphs`);
        assert.ok(
          report.issues.some((issue) => {
            return issue.reason === "unsupported-sequence";
          }),
          JSON.stringify(report.issues),
        );
        assert.throws(() => {
          return fixtures.render(preset, fixture.input, source, 150);
        });
        return;
      }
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

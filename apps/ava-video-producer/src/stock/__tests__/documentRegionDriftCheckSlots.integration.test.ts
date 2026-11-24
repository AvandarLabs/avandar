/** Document Region Drift Check checked text slot inventory and fixtures. */
import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { getChartSource } from "./chartSlots.fixtures";
import { OutboxCacheDriftFixtures as fixtures } from "./OutboxCacheDriftFixtures";

const preset = "document-region-drift-check";

test("document region drift check declares captions, page, ordinal, comparison tags, and review status slots across branches", () => {
  const input = stockContracts[preset].defaultInput;
  assert.deepEqual(
    fixtures.slots(preset, input).map((slot) => {
      return slot.slotId;
    }),
    [
      "copy.context",
      "copy.source",
      "copy.result",
      "labels.saved",
      "labels.current",
      "labels.geometry",
      "saved.page",
      "current.detectorOrdinal",
      "saved.header",
      "current.header",
      "saved.fingerprint",
      "current.fingerprint",
      "labels.review",
    ],
  );
  const matchedNoOrdinal = stockContracts[preset].fixtures[3].input;
  assert.deepEqual(
    fixtures.slots(preset, matchedNoOrdinal).map((slot) => {
      return slot.slotId;
    }),
    [
      "copy.context",
      "copy.source",
      "copy.result",
      "labels.saved",
      "labels.current",
      "labels.geometry",
      "saved.page",
      "saved.header",
      "current.header",
      "saved.fingerprint",
      "current.fingerprint",
      "labels.matched",
    ],
  );
});

test("document region drift check classifies all shipped fixtures honestly across Classic and curated faces", () => {
  const curatedFonts = ["figtreeStudio", "inter", "jetbrainsMono"] as const;
  stockContracts[preset].fixtures.forEach((fixture) => {
    const classicSource = getChartSource("arial");
    const classicReport = fixtures.report(preset, fixture.input, classicSource);
    assert.equal(
      classicReport.ok,
      true,
      `${fixture.id}/arial:${JSON.stringify(classicReport.issues)}`,
    );
    [0, 24, 60, 105, 150, 179].forEach((frame) => {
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

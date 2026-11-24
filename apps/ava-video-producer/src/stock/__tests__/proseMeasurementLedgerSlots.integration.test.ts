/** Prose Measurement Ledger checked text slot inventory and fixture checks. */
import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { getChartSource } from "./chartSlots.fixtures";
import { MeasuredSentenceFixtures as fixtures } from "./MeasuredSentenceFixtures";

const preset = "prose-measurement-ledger";

test("prose measurement ledger declares headings, measured sentence, and every observation role slot", () => {
  const input = stockContracts[preset].defaultInput;
  assert.deepEqual(
    fixtures.slots(preset, input).map((slot) => {
      return slot.slotId;
    }),
    [
      "copy.context",
      "copy.source",
      "sentence",
      "copy.result",
      "method",
      "reviewState",
      "observations.subject.label",
      "observations.subject.movingLabel",
      "observations.subject.value",
      "observations.metric.label",
      "observations.metric.movingLabel",
      "observations.metric.value",
      "observations.value.label",
      "observations.value.movingLabel",
      "observations.value.value",
      "observations.unit.label",
      "observations.unit.movingLabel",
      "observations.unit.value",
      "observations.period.label",
      "observations.period.movingLabel",
      "observations.period.value",
      "observations.qualifier.label",
      "observations.qualifier.movingLabel",
      "observations.qualifier.value",
    ],
  );
});

test("prose measurement ledger shipped fixtures pass Classic and curated faces", () => {
  const curatedFonts = ["figtreeStudio", "inter", "jetbrainsMono"] as const;
  stockContracts[preset].fixtures.forEach((fixture) => {
    const classicSource = getChartSource("arial");
    const classicReport = fixtures.report(preset, fixture.input, classicSource);
    assert.equal(
      classicReport.ok,
      true,
      `${fixture.id}/arial:${JSON.stringify(classicReport.issues)}`,
    );
    [0, 56, 86, 110, 150, 179].forEach((frame) => {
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
      [0, 56, 86, 110, 150, 179].forEach((frame) => {
        const markup = fixtures.render(preset, fixture.input, source, frame);
        assert.equal(
          (markup.match(/<text\b/g) ?? []).length,
          24,
          `${fixture.id}/${font}/frame-${frame}`,
        );
      });
    });
  });
});

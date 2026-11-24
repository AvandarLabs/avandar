/** Schema Column Evolution checked text slot inventory and fixture checks. */
import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { getChartSource } from "./chartSlots.fixtures";
import { EvolutionReleaseFixtures as fixtures } from "./EvolutionReleaseFixtures";

const preset = "schema-column-evolution";

test("schema column evolution declares captions, headers, earlier rows, and later row slots", () => {
  const input = stockContracts[preset].defaultInput;
  assert.deepEqual(
    fixtures.slots(preset, input).map((slot) => {
      return slot.slotId;
    }),
    [
      "phaseLabels.before",
      "phaseLabels.expanded",
      "phaseLabels.later",
      "evidenceLabel",
      "fields.existingLabel",
      "fields.addedLabel",
      "earlierRecords.0.label",
      "earlierRecords.0.id",
      "earlierRecords.0.recordedValue",
      "earlierRecords.0.addedValue",
      "earlierRecords.1.label",
      "earlierRecords.1.id",
      "earlierRecords.1.recordedValue",
      "earlierRecords.1.addedValue",
      "laterRecord.label",
      "laterRecord.id",
      "laterRecord.recordedValue",
      "laterRecord.addedValue",
    ],
  );
  const hiddenVersions = { ...input, showVersionLabels: false };
  assert.deepEqual(
    fixtures.slots(preset, hiddenVersions).map((slot) => {
      return slot.slotId;
    }),
    [
      "evidenceLabel",
      "fields.existingLabel",
      "fields.addedLabel",
      "earlierRecords.0.label",
      "earlierRecords.0.id",
      "earlierRecords.0.recordedValue",
      "earlierRecords.0.addedValue",
      "earlierRecords.1.label",
      "earlierRecords.1.id",
      "earlierRecords.1.recordedValue",
      "earlierRecords.1.addedValue",
      "laterRecord.label",
      "laterRecord.id",
      "laterRecord.recordedValue",
      "laterRecord.addedValue",
    ],
  );
});

test("schema column evolution classifies all shipped fixtures honestly across Classic and curated faces", () => {
  const curatedFonts = ["figtreeStudio", "inter", "jetbrainsMono"] as const;
  stockContracts[preset].fixtures.forEach((fixture) => {
    const classicSource = getChartSource("arial");
    const classicReport = fixtures.report(preset, fixture.input, classicSource);
    assert.equal(
      classicReport.ok,
      true,
      `${fixture.id}/arial:${JSON.stringify(classicReport.issues)}`,
    );
    [0, 24, 72, 110, 150, 179].forEach((frame) => {
      assert.doesNotThrow(() => {
        return fixtures.render(preset, fixture.input, classicSource, frame);
      });
    });
    const isClassicOnlyCjk = fixture.id === "minimum";
    curatedFonts.forEach((font) => {
      const source = getChartSource(font);
      const report = fixtures.report(preset, fixture.input, source);
      if (isClassicOnlyCjk) {
        assert.equal(report.ok, false, `${fixture.id}/${font}`);
        assert.ok(
          report.issues.some((issue) => {
            return (
              issue.slotId === "laterRecord.id" &&
              issue.reason === "unsupported-sequence"
            );
          }),
          `${fixture.id}/${font}:${JSON.stringify(report.issues)}`,
        );
        assert.throws(() => {
          return fixtures.render(preset, fixture.input, source, 150);
        }, /laterRecord\.id/);
        return;
      }
      assert.equal(
        report.ok,
        true,
        `${fixture.id}/${font}:${JSON.stringify(report.issues)}`,
      );
      const expectedFullCount = Object.keys(report.layouts).length;
      const markup = fixtures.render(preset, fixture.input, source, 150);
      assert.equal(
        (markup.match(/<text\b/g) ?? []).length,
        expectedFullCount,
        `${fixture.id}/${font}/frame-150`,
      );
    });
  });
});

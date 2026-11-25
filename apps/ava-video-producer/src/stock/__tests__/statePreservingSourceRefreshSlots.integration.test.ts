/** State-Preserving Source Refresh text slot inventory and fixture checks. */
import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { getChartSource } from "./chartSlots.fixtures";
import { LockRefreshConflictFixtures as fixtures } from "./LockRefreshConflictFixtures";

const preset = "state-preserving-source-refresh";

test("state preserving source refresh declares captions, records, conditional source labels, outcomes, and write count", () => {
  const input = stockContracts[preset].defaultInput;
  assert.deepEqual(
    fixtures.slots(preset, input).map((slot) => {
      return slot.slotId;
    }),
    [
      "copy.context",
      "copy.before",
      "copy.after",
      "labels.derived",
      "labels.human",
      "records.0.id",
      "records.0.label",
      "records.0.sourceLabel",
      "records.0.outcome",
      "records.0.status",
      "records.0.assignee",
      "records.1.id",
      "records.1.label",
      "records.1.outcome",
      "records.1.status",
      "records.1.assignee",
      "records.2.id",
      "records.2.label",
      "records.2.outcome",
      "records.2.status",
      "records.2.assignee",
      "writeCount",
    ],
  );
  const minimum = stockContracts[preset].fixtures[1].input;
  assert.deepEqual(
    fixtures.slots(preset, minimum).map((slot) => {
      return slot.slotId;
    }),
    [
      "copy.context",
      "copy.before",
      "copy.after",
      "labels.derived",
      "labels.human",
      "records.0.id",
      "records.0.label",
      "records.0.outcome",
      "records.0.status",
      "records.0.assignee",
      "records.1.id",
      "records.1.label",
      "records.1.outcome",
      "records.1.status",
      "records.1.assignee",
    ],
  );
});

test("state preserving source refresh classifies all shipped fixtures honestly across Classic and curated faces", () => {
  const curatedFonts = ["figtreeStudio", "inter", "jetbrainsMono"] as const;
  stockContracts[preset].fixtures.forEach((fixture) => {
    const classicSource = getChartSource("arial");
    const classicReport = fixtures.report(preset, fixture.input, classicSource);
    assert.equal(
      classicReport.ok,
      true,
      `${fixture.id}/arial:${JSON.stringify(classicReport.issues)}`,
    );
    [0, 36, 60, 105, 120, 139, 150, 179].forEach((frame) => {
      assert.doesNotThrow(() => {
        return fixtures.render(preset, fixture.input, classicSource, frame);
      });
    });
    const expectsCuratedGlyphFailure = fixture.id === "dense";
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

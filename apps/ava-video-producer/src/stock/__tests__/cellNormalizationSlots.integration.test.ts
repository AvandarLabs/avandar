/** Cell Normalization checked text slot inventory and fixture outcomes. */
import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { NormalizationFocusLeaseSpliceFixtures as fixtures } from "./NormalizationFocusLeaseSpliceFixtures";

const preset = "cell-normalization";

test("cell normalization declares headings, literal values, retained values, and conditional edit slots", () => {
  const defaultInput = stockContracts[preset].defaultInput;
  assert.deepEqual(
    fixtures.slots(preset, defaultInput, fixtures.theme()).map((slot) => {
      return slot.slotId;
    }),
    [
      "title",
      "headings.primary.original",
      "headings.primary.result",
      "headings.comparison",
      "rows.0.before",
      "rows.0.after",
      "rows.0.retained",
      "rows.0.editSublabel",
      "rows.0.editLabel",
      "rows.1.before",
      "rows.1.after",
      "rows.1.retained",
      "rows.1.editSublabel",
      "rows.1.editLabel",
      "rows.2.before",
      "rows.2.retained",
      "rows.2.editSublabel",
      "rows.2.editLabel",
    ],
  );

  const minimumInput = stockContracts[preset].fixtures[1].input;
  assert.deepEqual(
    fixtures.slots(preset, minimumInput, fixtures.theme()).map((slot) => {
      return slot.slotId;
    }),
    [
      "title",
      "headings.primary.original",
      "headings.primary.result",
      "rows.0.before",
      "rows.0.retainedSublabel",
      "rows.0.retained",
      "rows.1.before",
      "rows.1.retainedSublabel",
      "rows.1.retained",
    ],
  );
});

test("cell normalization classifies all shipped fixtures honestly across Classic and curated faces", () => {
  stockContracts[preset].fixtures.forEach((fixture) => {
    const classicSource = fixtures.theme("arial");
    const classicReport = fixtures.report(preset, fixture.input, classicSource);
    assert.equal(
      classicReport.ok,
      true,
      `${fixture.id}/arial:${JSON.stringify(classicReport.issues)}`,
    );
    [0, 36, 76, 150, 179].forEach((frame) => {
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

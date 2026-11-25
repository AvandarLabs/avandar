/** Chart Focus Edit checked text slot inventory and fixture outcomes. */
import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { NormalizationFocusLeaseSpliceFixtures as fixtures } from "./NormalizationFocusLeaseSpliceFixtures";

const preset = "chart-focus-edit";

test("chart focus edit declares headings, scale endpoints, categories, conditional values, context, and unit label", () => {
  const defaultInput = stockContracts[preset].defaultInput;
  assert.deepEqual(
    fixtures.slots(preset, defaultInput, fixtures.theme()).map((slot) => {
      return slot.slotId;
    }),
    [
      "headings.title",
      "headings.before",
      "headings.after",
      "scale.min",
      "scale.max",
      "categories.0.label",
      "categories.0.value",
      "categories.1.label",
      "categories.1.value",
      "categories.1.contextHeading",
      "categories.2.label",
      "categories.2.value",
      "unitLabel",
    ],
  );

  const minimumInput = stockContracts[preset].fixtures[1].input;
  assert.deepEqual(
    fixtures.slots(preset, minimumInput, fixtures.theme()).map((slot) => {
      return slot.slotId;
    }),
    [
      "headings.title",
      "headings.before",
      "headings.after",
      "scale.min",
      "scale.max",
      "categories.0.label",
      "categories.1.label",
      "unitLabel",
    ],
  );
});

test("chart focus edit classifies all shipped fixtures honestly across Classic and curated faces", () => {
  stockContracts[preset].fixtures.forEach((fixture) => {
    const classicSource = fixtures.theme("arial");
    const classicReport = fixtures.report(preset, fixture.input, classicSource);
    assert.equal(
      classicReport.ok,
      true,
      `${fixture.id}/arial:${JSON.stringify(classicReport.issues)}`,
    );
    [0, 36, 76, 112, 150, 179].forEach((frame) => {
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

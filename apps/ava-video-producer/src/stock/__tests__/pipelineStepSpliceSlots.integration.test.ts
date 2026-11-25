/** Pipeline Step Splice checked text slot inventory and fixture outcomes. */
import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { NormalizationFocusLeaseSpliceFixtures as fixtures } from "./NormalizationFocusLeaseSpliceFixtures";

const preset = "pipeline-step-splice";

test("pipeline step splice declares title, edit label, step labels, and conditional preview slots", () => {
  const defaultInput = stockContracts[preset].defaultInput;
  assert.deepEqual(
    fixtures.slots(preset, defaultInput, fixtures.theme()).map((slot) => {
      return slot.slotId;
    }),
    [
      "title",
      "editLabel",
      "steps.0.label",
      "steps.1.label",
      "steps.2.label",
      "preview.inputLabel",
      "preview.inputValue",
      "preview.outputLabel",
      "preview.outputValue",
    ],
  );

  const minimumInput = stockContracts[preset].fixtures[1].input;
  assert.deepEqual(
    fixtures.slots(preset, minimumInput, fixtures.theme()).map((slot) => {
      return slot.slotId;
    }),
    ["title", "editLabel", "steps.0.label", "steps.1.label", "steps.2.label"],
  );
});

test("pipeline step splice classifies all shipped fixtures honestly across Classic and curated faces", () => {
  stockContracts[preset].fixtures.forEach((fixture) => {
    const classicSource = fixtures.theme("arial");
    const classicReport = fixtures.report(preset, fixture.input, classicSource);
    assert.equal(
      classicReport.ok,
      true,
      `${fixture.id}/arial:${JSON.stringify(classicReport.issues)}`,
    );
    [0, 36, 72, 98, 150, 179].forEach((frame) => {
      assert.doesNotThrow(() => {
        return fixtures.render(preset, fixture.input, classicSource, frame);
      });
    });

    (["figtreeStudio", "inter", "jetbrainsMono"] as const).forEach((font) => {
      const source = fixtures.theme(font);
      const report = fixtures.report(preset, fixture.input, source);
      if (fixture.id === "whitespace") {
        assert.equal(report.ok, false);
        assert.ok(
          report.issues.some((issue) => {
            return (
              issue.slotId === "preview.inputValue" &&
              issue.reason === "invalid-input"
            );
          }) &&
            report.issues.some((issue) => {
              return (
                issue.slotId === "preview.outputValue" &&
                issue.reason === "invalid-input"
              );
            }),
          JSON.stringify(report.issues),
        );
        return;
      }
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

/** Grouped Value Picker checked text slot inventory and fixture outcomes. */
import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { getChartSource } from "./chartSlots.fixtures";
import { PickerZipperDrilldownFixtures as fixtures } from "./PickerZipperDrilldownFixtures";

const preset = "grouped-value-picker";

test("grouped value picker declares headers, observation slots, derived result, and rule-specific calculation slots", () => {
  const defaultInput = stockContracts[preset].defaultInput;
  assert.deepEqual(
    fixtures.slots(preset, defaultInput).map((slot) => {
      return slot.slotId;
    }),
    [
      "labels.entity",
      "labels.field",
      "rule",
      "nullPolicy",
      "observations.0.id.0",
      "observations.0.value",
      "observations.1.id.0",
      "observations.1.value",
      "observations.2.id.0",
      "observations.2.value",
      "observations.3.id.0",
      "observations.3.missingMark",
      "observations.3.value",
      "derivedResult.label",
      "derivedResult.value",
      "derivedResult.unit",
      "calculation.modeGroups.0.label",
      "calculation.modeGroups.1.label",
      "calculation.copies.0",
      "calculation.copies.1",
      "calculation.copies.2",
    ],
  );

  const countInput = {
    ...defaultInput,
    rule: "count" as const,
    observations: [
      { id: "alpha123", value: 2 },
      { id: "b", value: 4 },
    ],
  };
  assert.deepEqual(
    fixtures.slots(preset, countInput).map((slot) => {
      return slot.slotId;
    }),
    [
      "labels.entity",
      "labels.field",
      "rule",
      "nullPolicy",
      "observations.0.id.0",
      "observations.0.id.1",
      "observations.0.value",
      "observations.1.id.0",
      "observations.1.value",
      "derivedResult.label",
      "derivedResult.value",
      "derivedResult.unit",
      "calculation.formula",
      "calculation.copies.0",
      "calculation.copies.1",
      "calculation.countSteps.0",
      "calculation.countSteps.1",
    ],
  );

  const hiddenFirstNullInput = {
    ...defaultInput,
    rule: "first" as const,
    showCalculation: false,
    observations: [
      { id: "a", value: null },
      { id: "b", value: 5 },
    ],
  };
  assert.deepEqual(
    fixtures.slots(preset, hiddenFirstNullInput).map((slot) => {
      return slot.slotId;
    }),
    [
      "labels.entity",
      "labels.field",
      "rule",
      "nullPolicy",
      "observations.0.id.0",
      "observations.0.missingMark",
      "observations.0.value",
      "observations.1.id.0",
      "observations.1.value",
      "derivedResult.label",
      "derivedResult.value",
    ],
  );
});

test("grouped value picker classifies all shipped fixtures honestly across Classic and curated faces", () => {
  stockContracts[preset].fixtures.forEach((fixture) => {
    const classicSource = getChartSource("arial");
    const classicReport = fixtures.report(preset, fixture.input, classicSource);
    assert.equal(
      classicReport.ok,
      true,
      `${fixture.id}/arial:${JSON.stringify(classicReport.issues)}`,
    );
    [0, 30, 56, 76, 92, 100, 120, 150, 179].forEach((frame) => {
      assert.doesNotThrow(() => {
        return fixtures.render(preset, fixture.input, classicSource, frame);
      });
    });

    (["figtreeStudio", "inter", "jetbrainsMono"] as const).forEach((font) => {
      const source = getChartSource(font);
      const report = fixtures.report(preset, fixture.input, source);
      if (fixture.id === "default" || fixture.id === "changed") {
        assert.equal(
          report.ok,
          true,
          `${fixture.id}/${font}:${JSON.stringify(report.issues)}`,
        );
        assert.ok(
          fixtures.render(preset, fixture.input, source, 150).includes("<text"),
        );
      } else {
        assert.equal(
          report.ok,
          false,
          `${fixture.id}/${font} should reject CJK`,
        );
        assert.ok(
          report.issues.some((issue) => {
            return issue.reason === "unsupported-sequence";
          }),
          `${fixture.id}/${font}:${JSON.stringify(report.issues)}`,
        );
      }
    });
  });
});

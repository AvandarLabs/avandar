/** Nested Drilldown Window checked text slot inventory and fixture outcomes. */
import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { getChartSource } from "./chartSlots.fixtures";
import { PickerZipperDrilldownFixtures as fixtures } from "./PickerZipperDrilldownFixtures";

const preset = "nested-drilldown-window";

test("nested drilldown window declares title, breadcrumbs, headings, compartments, and records", () => {
  const defaultInput = stockContracts[preset].defaultInput;
  assert.deepEqual(
    fixtures.slots(preset, defaultInput).map((slot) => {
      return slot.slotId;
    }),
    [
      "labels.title",
      "labels.root",
      "selectionPath.0",
      "selectionPath.1",
      "contextHeading",
      "parentGroups.0.label",
      "parentGroups.1.label",
      "labels.detail",
      "dimensions.1",
      "subgroups.0.label",
      "subgroups.1.label",
      "records.0.label",
      "records.1.label",
      "records.2.label",
      "records.3.label",
    ],
  );

  const singleLevelInput = stockContracts[preset].fixtures[3].input;
  assert.deepEqual(
    fixtures.slots(preset, singleLevelInput).map((slot) => {
      return slot.slotId;
    }),
    [
      "labels.title",
      "labels.root",
      "selectionPath.0",
      "contextHeading",
      "parentGroups.0.label",
      "parentGroups.1.label",
      "labels.detail",
      "records.0.label",
      "records.1.label",
      "records.2.label",
      "records.3.label",
    ],
  );
});

test("nested drilldown window classifies all shipped fixtures honestly across Classic and curated faces", () => {
  stockContracts[preset].fixtures.forEach((fixture) => {
    const classicSource = getChartSource("arial");
    const classicReport = fixtures.report(preset, fixture.input, classicSource);
    assert.equal(
      classicReport.ok,
      true,
      `${fixture.id}/arial:${JSON.stringify(classicReport.issues)}`,
    );
    [0, 36, 40, 60, 74, 92, 118, 150, 179].forEach((frame) => {
      assert.doesNotThrow(() => {
        return fixtures.render(preset, fixture.input, classicSource, frame);
      });
    });

    (["figtreeStudio", "inter", "jetbrainsMono"] as const).forEach((font) => {
      const source = getChartSource(font);
      const report = fixtures.report(preset, fixture.input, source);
      if (
        fixture.id === "dense" &&
        (font === "figtreeStudio" || font === "inter")
      ) {
        assert.equal(
          report.ok,
          false,
          `${fixture.id}/${font} should reject 2-line slip stack overflow`,
        );
      } else {
        assert.equal(
          report.ok,
          true,
          `${fixture.id}/${font}:${JSON.stringify(report.issues)}`,
        );
        assert.ok(
          fixtures.render(preset, fixture.input, source, 150).includes("<text"),
        );
      }
    });
  });
});

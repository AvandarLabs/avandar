/** Keyed Row Zipper checked text slot inventory and fixture outcomes. */
import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { getChartSource } from "./chartSlots.fixtures";
import { PickerZipperDrilldownFixtures as fixtures } from "./PickerZipperDrilldownFixtures";

const preset = "keyed-row-zipper";

test("keyed row zipper declares headings, facing keys, literal row values, and left-join missing partners", () => {
  const defaultInput = stockContracts[preset].defaultInput;
  assert.deepEqual(
    fixtures.slots(preset, defaultInput).map((slot) => {
      return slot.slotId;
    }),
    [
      "labels.title",
      "labels.left",
      "labels.right",
      "labels.key",
      "labels.result",
      "labels.unmatched",
      "leftRows.0.key",
      "leftRows.0.value",
      "leftRows.1.key",
      "leftRows.1.value",
      "leftRows.1.missingPartner",
      "leftRows.2.key",
      "leftRows.2.value",
      "rightRows.0.key",
      "rightRows.0.value",
      "rightRows.1.key",
      "rightRows.1.value",
      "rightRows.2.key",
      "rightRows.2.value",
    ],
  );

  const minimumInput = stockContracts[preset].fixtures[1].input;
  assert.deepEqual(
    fixtures.slots(preset, minimumInput).map((slot) => {
      return slot.slotId;
    }),
    [
      "labels.title",
      "labels.left",
      "labels.right",
      "labels.key",
      "labels.result",
      "leftRows.0.key",
      "leftRows.0.value",
      "rightRows.0.key",
      "rightRows.0.value",
    ],
  );
});

test("keyed row zipper classifies all shipped fixtures honestly across Classic and curated faces", () => {
  stockContracts[preset].fixtures.forEach((fixture) => {
    const classicSource = getChartSource("arial");
    const classicReport = fixtures.report(preset, fixture.input, classicSource);
    assert.equal(
      classicReport.ok,
      true,
      `${fixture.id}/arial:${JSON.stringify(classicReport.issues)}`,
    );
    [0, 36, 42, 72, 91, 108, 150, 179].forEach((frame) => {
      assert.doesNotThrow(() => {
        return fixtures.render(preset, fixture.input, classicSource, frame);
      });
    });

    (["figtreeStudio", "inter", "jetbrainsMono"] as const).forEach((font) => {
      const source = getChartSource(font);
      const report = fixtures.report(preset, fixture.input, source);
      if (
        fixture.id === "default" ||
        fixture.id === "minimum" ||
        fixture.id === "left-hidden"
      ) {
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
          `${fixture.id}/${font} should reject mid-motion tray occlusion or overflow`,
        );
      }
    });
  });
});

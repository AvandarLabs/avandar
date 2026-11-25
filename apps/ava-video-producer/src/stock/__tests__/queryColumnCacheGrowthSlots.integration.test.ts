/** Query Column Cache Growth checked text slot inventory and fixtures. */
import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { ReviewPushdownCachePlanFixtures as fixtures } from "./ReviewPushdownCachePlanFixtures";

const preset = "query-column-cache-growth";

test("query column cache growth declares copy, notation, requests, missing cards, and union column cells", () => {
  const defaultInput = stockContracts[preset].defaultInput;
  assert.deepEqual(
    fixtures.slots(preset, defaultInput, fixtures.theme()).map((slot) => {
      return slot.slotId;
    }),
    [
      "copy.context",
      "copy.before",
      "copy.after",
      "setNotation",
      "requests.0.label",
      "requests.1.label",
      "missingColumns.0.label",
      "columns.0.label",
      "columns.0.cells.0.0",
      "columns.0.cells.1.0",
      "columns.0.cells.2.0",
      "columns.1.label",
      "columns.1.cells.0.0",
      "columns.1.cells.1.0",
      "columns.1.cells.2.0",
      "columns.2.label",
      "columns.2.cells.0.0",
      "columns.2.cells.1.0",
      "columns.2.cells.2.0",
    ],
  );

  const minimumInput = stockContracts[preset].fixtures[1].input;
  assert.deepEqual(
    fixtures.slots(preset, minimumInput, fixtures.theme()).map((slot) => {
      return slot.slotId;
    }),
    [
      "copy.context",
      "copy.before",
      "copy.after",
      "requests.0.label",
      "requests.1.label",
      "missingColumns.0.label",
      "columns.0.label",
      "columns.0.cells.0.0",
      "columns.0.cells.1.0",
      "columns.1.label",
      "columns.1.cells.0.0",
      "columns.1.cells.1.0",
    ],
  );
});

test("query column cache growth classifies all shipped fixtures honestly across Classic and curated faces", () => {
  stockContracts[preset].fixtures.forEach((fixture) => {
    const classicSource = fixtures.theme("arial");
    const classicReport = fixtures.report(preset, fixture.input, classicSource);
    assert.equal(
      classicReport.ok,
      true,
      `${fixture.id}/arial:${JSON.stringify(classicReport.issues)}`,
    );
    [0, 24, 40, 61, 105, 106, 120, 140, 150, 179].forEach((frame) => {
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

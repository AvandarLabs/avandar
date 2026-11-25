/** Repeating Blocks To Table checked slot inventory and fixture outcomes. */
import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { ConflictLatchBlocksReportFixtures as fixtures } from "./ConflictLatchBlocksReportFixtures";

const preset = "repeating-blocks-to-table";

test("repeating blocks to table declares copy, heading, block identity, and cell strip slots", () => {
  const defaultInput = stockContracts[preset].defaultInput;
  assert.deepEqual(
    fixtures.slots(preset, defaultInput, fixtures.theme()).map((slot) => {
      return slot.slotId;
    }),
    [
      "copy.context",
      "copy.source",
      "copy.result",
      "fields.0.label",
      "fields.1.label",
      "blocks.0.sourceHeading",
      "blocks.0.sourceNumber",
      "blocks.0.resultHeading",
      "blocks.0.resultNumber",
      "blocks.1.sourceHeading",
      "blocks.1.sourceNumber",
      "blocks.1.resultHeading",
      "blocks.1.resultNumber",
      "cells.0.0.fieldLabel",
      "cells.0.0.value",
      "cells.0.1.fieldLabel",
      "cells.0.1.value",
      "cells.1.0.fieldLabel",
      "cells.1.0.value",
      "cells.1.1.fieldLabel",
      "cells.1.1.value",
    ],
  );

  const minimumInput = stockContracts[preset].fixtures[1].input;
  const minimumIds = fixtures
    .slots(preset, minimumInput, fixtures.theme())
    .map((slot) => {
      return slot.slotId;
    });
  assert.ok(
    !minimumIds.some((slotId) => {
      return slotId.endsWith("Number");
    }),
    "hidden block numbers omit sourceNumber and resultNumber slots",
  );
  assert.equal(minimumIds.length, 17);
});

test("repeating blocks to table classifies all shipped fixtures honestly across Classic and curated faces", () => {
  stockContracts[preset].fixtures.forEach((fixture) => {
    const classicSource = fixtures.theme("arial");
    const classicReport = fixtures.report(preset, fixture.input, classicSource);
    assert.equal(
      classicReport.ok,
      true,
      `${fixture.id}/arial:${JSON.stringify(classicReport.issues)}`,
    );
    [0, 36, 56, 60, 80, 102, 120, 150, 179].forEach((frame) => {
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

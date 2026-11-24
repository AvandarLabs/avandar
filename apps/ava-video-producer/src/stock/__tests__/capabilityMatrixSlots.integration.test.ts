/** Checked Capability Matrix inventory and shipped fixture characterization. */
import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { getChartSource } from "./chartSlots.fixtures";
import { GeneralCaptionFixtures as fixtures } from "./GeneralCaptionFixtures";

const preset = "capability-matrix";

test("capability matrix declares caption, columns, rows, conditional notes, and legend slots", () => {
  const input = stockContracts[preset].defaultInput;
  const slots = fixtures.slots(preset, input);
  assert.deepEqual(
    slots.map((slot) => {
      return slot.slotId;
    }),
    [
      "caption",
      "options.pocket.label",
      "options.desk.label",
      "capabilities.pencil.label",
      "cells.pencil.pocket",
      "cells.pencil.desk",
      "capabilities.ruler.label",
      "cells.ruler.pocket",
      "cells.ruler.desk",
      "capabilities.refill.label",
      "cells.refill.pocket",
      "cells.refill.desk",
      "stateLabels.included",
      "stateLabels.absent",
      "stateLabels.conditional",
      "stateLabels.unknown",
    ],
  );
  const hidden = fixtures.slots(preset, { ...input, showNotes: false });
  assert.equal(hidden.length, 10);
  assert.equal(
    hidden.some((slot) => {
      return slot.slotId.startsWith("cells.");
    }),
    false,
  );
});

test("capability matrix shipped fixtures characterize Classic, CJK dense, and Inter focused-column outcomes", () => {
  const expectedCounts: Record<string, number> = {
    default: 16,
    minimum: 9,
    dense: 28,
    changed: 16,
  };
  stockContracts[preset].fixtures.forEach((fixture) => {
    const classic = getChartSource("arial");
    const classicSlots = fixtures.slots(preset, fixture.input, classic);
    assert.equal(classicSlots.length, expectedCounts[fixture.id], fixture.id);
    assert.equal(fixtures.report(preset, fixture.input, classic).ok, true);
    assert.equal(
      (
        fixtures
          .render(preset, fixture.input, classic, 150)
          .match(/<text\b/g) ?? []
      ).length,
      classicSlots.length,
    );
    ["figtreeStudio", "inter", "jetbrainsMono"].forEach((font) => {
      const source = getChartSource(font);
      const report = fixtures.report(preset, fixture.input, source);
      if (fixture.id === "dense") {
        assert.equal(report.ok, false, `dense/${font} must reject CJK`);
        assert.ok(
          report.issues.every((issue) => {
            return issue.reason === "unsupported-sequence";
          }),
          JSON.stringify(report.issues),
        );
        assert.equal(
          new Set(
            report.issues.map((issue) => {
              return issue.slotId;
            }),
          ).size,
          expectedCounts.dense,
        );
      } else if (
        fixture.id === "changed" &&
        (font === "inter" || font === "jetbrainsMono")
      ) {
        // Inter (94.890625) and JetBrains Mono (94.859375) 18px cap ascenders
        // at y=108 overlap the focused column StockRect inner top at y=94+1=95.
        assert.equal(report.ok, false);
        assert.deepEqual(
          report.issues.map((issue) => {
            return [issue.slotId, issue.reason];
          }),
          [["options.local.label", "height-overflow"]],
        );
      } else {
        assert.equal(
          report.ok,
          true,
          `${fixture.id}/${font}:${JSON.stringify(report.issues)}`,
        );
      }
    });
  });
});

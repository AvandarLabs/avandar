/** Checked Batch Release inventory and shipped fixture characterization. */
import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { getChartSource } from "./chartSlots.fixtures";
import { GeneralCaptionFixtures as fixtures } from "./GeneralCaptionFixtures";

const preset = "batch-release";

test("batch release declares fixed, moving, conditional, and repeated caption slots", () => {
  const input = stockContracts[preset].defaultInput;
  assert.deepEqual(
    fixtures.slots(preset, input).map((slot) => {
      return slot.slotId;
    }),
    [
      "intakeLabel",
      "destinationLabel",
      "boundaryLabel",
      "batches.0.label",
      "batches.0.releaseLabel",
      "batches.0.items.0.label",
      "batches.0.items.1.label",
      "batches.0.items.2.label",
    ],
  );
  const hidden = fixtures.slots(preset, { ...input, showItemLabels: false });
  assert.deepEqual(
    hidden.map((slot) => {
      return slot.slotId;
    }),
    [
      "intakeLabel",
      "destinationLabel",
      "boundaryLabel",
      "batches.0.label",
      "batches.0.releaseLabel",
    ],
  );
  const dense = stockContracts[preset].fixtures.find((fixture) => {
    return fixture.id === "dense";
  })!.input;
  assert.equal(fixtures.slots(preset, dense).length, 13);
});

test("batch release shipped fixtures pass Classic and all three curated faces across frames", () => {
  const expectedCounts: Record<string, number> = {
    default: 8,
    minimum: 7,
    dense: 13,
    changed: 5,
  };
  stockContracts[preset].fixtures.forEach((fixture) => {
    ["arial", "figtreeStudio", "inter", "jetbrainsMono"].forEach((font) => {
      const source = getChartSource(font);
      const slots = fixtures.slots(preset, fixture.input, source);
      assert.equal(slots.length, expectedCounts[fixture.id], fixture.id);
      const report = fixtures.report(preset, fixture.input, source);
      assert.equal(
        report.ok,
        true,
        `${fixture.id}/${font}:${JSON.stringify(report.issues)}`,
      );
      [0, 25, 67, 85, 114, 150, 179].forEach((frame) => {
        const markup = fixtures.render(preset, fixture.input, source, frame);
        assert.equal(
          (markup.match(/<text\b/g) ?? []).length,
          slots.length,
          `${fixture.id}/${font}/frame-${frame}`,
        );
      });
    });
  });
});

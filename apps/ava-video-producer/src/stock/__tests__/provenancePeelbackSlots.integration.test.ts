/** Provenance Peelback checked slot inventory and fixture checks. */
import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { getChartSource } from "./chartSlots.fixtures";
import { GeneralPdfProvenanceFixtures as fixtures } from "./GeneralPdfProvenanceFixtures";

const preset = "provenance-peelback";

test("provenance peelback declares summary, citation tab, and selection-aware source slots", () => {
  const input = stockContracts[preset].defaultInput;
  assert.deepEqual(
    fixtures.slots(preset, input).map((slot) => {
      return slot.slotId;
    }),
    [
      "summary.label",
      "summary.text",
      "citationLabel",
      "sources.0.title",
      "sources.0.locator",
      "sources.0.excerpt",
      "sources.1.title",
      "sources.1.locator",
      "sources.1.excerpt",
    ],
  );
  const withoutLocators = fixtures.slots(preset, {
    ...input,
    showLocators: false,
  });
  assert.deepEqual(
    withoutLocators.map((slot) => {
      return slot.slotId;
    }),
    [
      "summary.label",
      "summary.text",
      "citationLabel",
      "sources.0.title",
      "sources.0.excerpt",
      "sources.1.title",
      "sources.1.excerpt",
    ],
  );
  const selectedExcerpt = fixtures.slots(preset, input).find((slot) => {
    return slot.slotId === "sources.0.excerpt";
  });
  const unselectedExcerpt = fixtures.slots(preset, input).find((slot) => {
    return slot.slotId === "sources.1.excerpt";
  });
  assert.equal(selectedExcerpt?.y, 92);
  assert.equal(unselectedExcerpt?.y, 82);
});

test("provenance peelback shipped fixtures pass Classic and all three curated faces across frames", () => {
  const expectedSlotCounts: Record<string, number> = {
    default: 9,
    minimum: 7,
    dense: 12,
    changed: 9,
  };
  stockContracts[preset].fixtures.forEach((fixture) => {
    ["arial", "figtreeStudio", "inter", "jetbrainsMono"].forEach((font) => {
      const source = getChartSource(font);
      const slots = fixtures.slots(preset, fixture.input, source);
      assert.equal(slots.length, expectedSlotCounts[fixture.id], fixture.id);
      const report = fixtures.report(preset, fixture.input, source);
      assert.equal(
        report.ok,
        true,
        `${fixture.id}/${font}:${JSON.stringify(report.issues)}`,
      );
      [0, 40, 82, 104, 150, 179].forEach((frame) => {
        const markup = fixtures.render(preset, fixture.input, source, frame);
        assert.equal(
          (markup.match(/<text\b/g) ?? []).length,
          expectedSlotCounts[fixture.id],
          `${fixture.id}/${font}/frame-${frame}`,
        );
      });
    });
  });
});

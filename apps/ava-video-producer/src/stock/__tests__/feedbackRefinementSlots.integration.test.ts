/** Feedback Refinement checked slot inventory and fixture characterization. */
import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { getChartSource } from "./chartSlots.fixtures";
import { GeneralCaptionFixtures as fixtures } from "./GeneralCaptionFixtures";

const preset = "feedback-refinement";

test("feedback refinement declares fixed, conditional, and round-indexed slots", () => {
  const input = stockContracts[preset].defaultInput;
  assert.deepEqual(
    fixtures.slots(preset, input).map((slot) => {
      return slot.slotId;
    }),
    [
      "artifactLabel",
      "roleLabels.author",
      "roleLabels.reviewer",
      "rounds.0.draft",
      "rounds.0.revised",
      "finalLabel",
      "rounds.0.feedback",
    ],
  );
  const withRoundLabel = fixtures.slots(preset, {
    ...input,
    showRoundLabels: true,
  });
  assert.deepEqual(
    withRoundLabel.map((slot) => {
      return slot.slotId;
    }),
    [
      "artifactLabel",
      "roleLabels.author",
      "roleLabels.reviewer",
      "rounds.0.label",
      "rounds.0.draft",
      "rounds.0.revised",
      "finalLabel",
      "rounds.0.feedback",
    ],
  );
  const dense = stockContracts[preset].fixtures.find((fixture) => {
    return fixture.id === "dense";
  })!.input;
  assert.deepEqual(
    fixtures.slots(preset, dense).map((slot) => {
      return slot.slotId;
    }),
    [
      "artifactLabel",
      "roleLabels.author",
      "roleLabels.reviewer",
      "rounds.0.label",
      "rounds.0.draft",
      "rounds.0.revised",
      "rounds.1.label",
      "rounds.1.draft",
      "rounds.1.revised",
      "finalLabel",
      "rounds.0.feedback",
      "rounds.1.feedback",
    ],
  );
});

test("feedback refinement shipped fixtures pass Classic and all three curated faces across frames", () => {
  const expectedSlotCounts: Record<string, number> = {
    default: 7,
    minimum: 7,
    dense: 12,
    changed: 8,
  };
  const expectedRenderedCounts: Record<string, number> = {
    default: 7,
    minimum: 7,
    dense: 9,
    changed: 8,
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
      [0, 32, 62, 88, 114, 150, 179].forEach((frame) => {
        const markup = fixtures.render(preset, fixture.input, source, frame);
        assert.equal(
          (markup.match(/<text\b/g) ?? []).length,
          expectedRenderedCounts[fixture.id],
          `${fixture.id}/${font}/frame-${frame}`,
        );
      });
    });
  });
});

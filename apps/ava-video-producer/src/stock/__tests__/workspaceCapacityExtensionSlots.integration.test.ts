/** Workspace Capacity Extension slot inventory and fixture characterization. */
import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { getChartSource } from "./chartSlots.fixtures";
import { GeneralCaptionFixtures as fixtures } from "./GeneralCaptionFixtures";

const preset = "workspace-capacity-extension";

test("workspace capacity extension declares fixed, choice-conditional, and resource tab slots", () => {
  const input = stockContracts[preset].defaultInput;
  assert.deepEqual(
    fixtures.slots(preset, input).map((slot) => {
      return slot.slotId;
    }),
    [
      "copy.workspace",
      "copy.capacity",
      "allowances.currentAllowance",
      "allowances.expandedAllowance",
      "choice.label",
      "copy.retained",
      "copy.example",
      "copy.pending",
      "existingResources.0.badge",
      "existingResources.0.label",
      "existingResources.1.badge",
      "existingResources.1.label",
      "existingResources.2.badge",
      "existingResources.2.label",
      "requestedResources.0.badge",
      "requestedResources.0.label",
      "requestedResources.1.badge",
      "requestedResources.1.label",
    ],
  );
  const keptHidden = fixtures.slots(preset, {
    ...input,
    choice: { ...input.choice, decision: "keep" as const },
    showResourceLabels: false,
  });
  assert.deepEqual(
    keptHidden.map((slot) => {
      return slot.slotId;
    }),
    [
      "copy.workspace",
      "copy.capacity",
      "allowances.currentAllowance",
      "choice.label",
      "copy.retained",
      "copy.example",
      "copy.pending",
      "existingResources.0.badge",
      "existingResources.1.badge",
      "existingResources.2.badge",
      "requestedResources.0.badge",
      "requestedResources.1.badge",
    ],
  );
  const dense = stockContracts[preset].fixtures.find((fixture) => {
    return fixture.id === "dense";
  })!.input;
  assert.equal(fixtures.slots(preset, dense).length, 26);
});

test("workspace capacity extension shipped fixtures pass Classic and all three curated faces across frames", () => {
  const expectedSlotCounts: Record<string, number> = {
    default: 18,
    minimum: 9,
    dense: 26,
    changed: 12,
  };
  const expectedRenderedCount = (fixtureId: string, frame: number): number => {
    if (fixtureId === "default") {
      return frame >= 125 ? 16 : 17;
    }
    if (fixtureId === "dense") {
      return frame >= 125 ? 24 : 25;
    }
    return expectedSlotCounts[fixtureId];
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
      [0, 25, 62, 106, 124, 125, 150, 179].forEach((frame) => {
        const markup = fixtures.render(preset, fixture.input, source, frame);
        assert.equal(
          (markup.match(/<text\b/g) ?? []).length,
          expectedRenderedCount(fixture.id, frame),
          `${fixture.id}/${font}/frame-${frame}`,
        );
      });
    });
  });
});

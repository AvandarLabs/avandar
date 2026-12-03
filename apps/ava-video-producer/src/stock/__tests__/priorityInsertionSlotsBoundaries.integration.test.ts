/** Priority Insertion face, insertion-height, heading, and card boundaries. */
import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { PriorityRejectRevisionScheduleFixtures as fixtures } from "./PriorityRejectRevisionScheduleFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextFitReport,
} from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/PriorityInsertion/PriorityInsertion.schema";

const preset = "priority-insertion";

function _hasIssue(
  report: TextFitReport,
  slotId: string,
  reason: string,
): boolean {
  return report.issues.some((issue) => {
    return issue.slotId === slotId && issue.reason === reason;
  });
}

function _getBounds(
  input: Input,
  source: VideoThemeSource,
  slotId: string,
): StockTextRectangle {
  const slot = fixtures.slots(preset, input, source).find((candidate) => {
    return candidate.slotId === slotId;
  });
  assert.ok(slot?.availableBounds, slotId);
  return slot.availableBounds;
}

test("priority insertion admits JetBrains Mono and rejects Inter when priorityLabel hits the ascending incoming card", () => {
  const base = stockContracts[preset].defaultInput;
  const boundaryInput: Input = {
    ...base,
    insertBeforeId: "a",
    priorityLabel: `${"W".repeat(33)}g`,
  };
  const monoSource = fixtures.patchDataText({
    font: "jetbrainsMono",
    lineHeight: 2.4,
    weight: 700,
    letterSpacing: 0.4,
  });
  const interSource = fixtures.patchDataText({
    font: "inter",
    lineHeight: 2.4,
    weight: 700,
    letterSpacing: 0.4,
  });
  assert.equal(fixtures.report(preset, boundaryInput, monoSource).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, boundaryInput, monoSource, 114);
  });
  const interReport = fixtures.report(preset, boundaryInput, interSource);
  assert.equal(interReport.ok, false);
  assert.ok(
    _hasIssue(interReport, "priorityLabel", "height-overflow"),
    JSON.stringify(interReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, boundaryInput, interSource, 114);
  }, /priorityLabel/);
});

test("priority insertion passes the same tall priorityLabel when insertion targets a lower slot", () => {
  const base = stockContracts[preset].defaultInput;
  const tallTheme = fixtures.patchDataText({
    font: "inter",
    lineHeight: 2.4,
    weight: 700,
    letterSpacing: 0.4,
  });
  const topInsertInput: Input = {
    ...base,
    insertBeforeId: "a",
    priorityLabel: `${"W".repeat(33)}g`,
  };
  const lowerInsertInput: Input = {
    ...topInsertInput,
    insertBeforeId: "c",
  };
  assert.equal(fixtures.report(preset, topInsertInput, tallTheme).ok, false);
  const lowerReport = fixtures.report(preset, lowerInsertInput, tallTheme);
  assert.equal(lowerReport.ok, true, JSON.stringify(lowerReport.issues));
  assert.doesNotThrow(() => {
    return fixtures.render(preset, lowerInsertInput, tallTheme, 114);
  });
});

test("priority insertion tightens service heading against original slots and horizontal priority heading clearance", () => {
  const withSlots = stockContracts[preset].defaultInput;
  const withoutSlots: Input = { ...withSlots, showOriginalPositions: false };
  const source = fixtures.theme("inter");
  const serviceWithSlots = _getBounds(withSlots, source, "serviceLabel");
  const serviceWithoutSlots = _getBounds(withoutSlots, source, "serviceLabel");
  assert.ok(
    Math.abs(serviceWithSlots.y + serviceWithSlots.height - 185.5) < 1e-6 &&
      Math.abs(serviceWithoutSlots.y + serviceWithoutSlots.height - 189.5) <
        1e-6,
    "dashed original slot caps serviceLabel bottom at 185.5 vs card top 189.5",
  );
  assert.ok(
    serviceWithSlots.x + serviceWithSlots.width <= 590.5,
    "serviceLabel right clears priorityLabel",
  );
  const positionZero = _getBounds(withSlots, source, "positions.0");
  assert.ok(
    Math.abs(positionZero.x + positionZero.width - 79.5) < 1e-6,
    `expected position index right 79.5 against guide shaft, got ${positionZero.x + positionZero.width}`,
  );
});

test("priority insertion rejects two-line incoming card labels exceeding card inner height under tall line height", () => {
  const base = stockContracts[preset].defaultInput;
  const longIncomingInput: Input = {
    ...base,
    incomingItem: { ...base.incomingItem, label: `${"W".repeat(17)}g` },
  };
  const monoSource = fixtures.patchDataText({
    font: "jetbrainsMono",
    lineHeight: 2.4,
    weight: 700,
    letterSpacing: 0.4,
  });
  const interSource = fixtures.patchDataText({
    font: "inter",
    lineHeight: 2.4,
    weight: 700,
    letterSpacing: 0.4,
  });
  assert.equal(fixtures.report(preset, longIncomingInput, monoSource).ok, true);
  const interReport = fixtures.report(preset, longIncomingInput, interSource);
  assert.equal(interReport.ok, false);
  assert.ok(
    _hasIssue(interReport, "incomingItem.label", "height-overflow"),
    JSON.stringify(interReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, longIncomingInput, interSource, 150);
  }, /incomingItem\.label/);
});

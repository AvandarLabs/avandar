/** Schedule Buffer face, showValues, stroke, and reserve envelope bounds. */
import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { PriorityRejectRevisionScheduleFixtures as fixtures } from "./PriorityRejectRevisionScheduleFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextFitReport,
} from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/ScheduleBuffer/ScheduleBuffer.schema";

const preset = "schedule-buffer";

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

function _patchStrokeScale(scale: number): VideoThemeSource {
  return fixtures.patchTheme({
    font: "inter",
    patch: {
      other: {
        video: {
          atomic: { multiplier: { selected: scale } },
          semantic: { stroke: { scale: "$atomic.multiplier.selected" } },
        },
      },
    },
  });
}

test("schedule buffer admits JetBrains Mono and rejects Inter when a task label reaches its duration readout", () => {
  const base = stockContracts[preset].defaultInput;
  const boundaryInput: Input = {
    ...base,
    tasks: [
      { ...base.tasks[0], label: `${"W".repeat(15)}g` },
      ...base.tasks.slice(1),
    ],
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
    return fixtures.render(preset, boundaryInput, monoSource, 150);
  });
  const interReport = fixtures.report(preset, boundaryInput, interSource);
  assert.equal(interReport.ok, false);
  assert.ok(
    _hasIssue(interReport, "tasks.0.label", "height-overflow") &&
      _hasIssue(interReport, "tasks.0.duration", "height-overflow"),
    JSON.stringify(interReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, boundaryInput, interSource, 150);
  }, /tasks\.0\.(label|duration)/);
});

test("schedule buffer admits the same tall task label when showValues hides duration and unit rows", () => {
  const base = stockContracts[preset].defaultInput;
  const tallTheme = fixtures.patchDataText({
    font: "inter",
    lineHeight: 2.4,
    weight: 700,
    letterSpacing: 0.4,
  });
  const shownInput: Input = {
    ...base,
    tasks: [
      { ...base.tasks[0], label: `${"W".repeat(15)}g` },
      ...base.tasks.slice(1),
    ],
  };
  const hiddenInput: Input = { ...shownInput, showValues: false };
  assert.equal(fixtures.report(preset, shownInput, tallTheme).ok, false);
  const hiddenReport = fixtures.report(preset, hiddenInput, tallTheme);
  assert.equal(hiddenReport.ok, true, JSON.stringify(hiddenReport.issues));
  assert.doesNotThrow(() => {
    return fixtures.render(preset, hiddenInput, tallTheme, 150);
  });
});

test("schedule buffer tightens deadline caption bottom under scaled deadline pin and interruption strokes", () => {
  const base = stockContracts[preset].defaultInput;
  const input: Input = {
    ...base,
    scheduleLabels: {
      ...base.scheduleLabels,
      deadline: `${"W".repeat(14)}I`,
    },
  };
  const baseSource = _patchStrokeScale(1);
  const heavySource = _patchStrokeScale(3);
  const deadlineBase = _getBounds(input, baseSource, "scheduleLabels.deadline");
  const deadlineHeavy = _getBounds(
    input,
    heavySource,
    "scheduleLabels.deadline",
  );
  assert.ok(
    deadlineHeavy.y + deadlineHeavy.height <
      deadlineBase.y + deadlineBase.height,
    `expected heavy deadline bottom < base, got ${deadlineHeavy.y + deadlineHeavy.height} vs ${deadlineBase.y + deadlineBase.height}`,
  );
});

test("schedule buffer declares exact tenth-step reserve readout witnesses covering full exhaustion", () => {
  const defaultSlot = fixtures
    .slots(preset, stockContracts[preset].defaultInput, fixtures.theme())
    .find((candidate) => {
      return candidate.slotId === "reserve.remaining";
    });
  assert.deepEqual(defaultSlot?.envelopeTexts, [
    "1",
    "1.1",
    "1.2",
    "1.3",
    "1.4",
    "1.5",
    "1.6",
    "1.7",
    "1.8",
    "1.9",
    "2",
  ]);
  const fullExhaustInput: Input = {
    ...stockContracts[preset].defaultInput,
    reserveUnits: 4,
    interruption: {
      ...stockContracts[preset].defaultInput.interruption,
      duration: 4,
    },
  };
  const exhaustSlot = fixtures
    .slots(preset, fullExhaustInput, fixtures.theme())
    .find((candidate) => {
      return candidate.slotId === "reserve.remaining";
    });
  assert.equal(exhaustSlot?.envelopeTexts?.length, 41);
  assert.equal(exhaustSlot?.envelopeTexts?.[0], "0");
  assert.equal(exhaustSlot?.envelopeTexts?.[40], "4");
});

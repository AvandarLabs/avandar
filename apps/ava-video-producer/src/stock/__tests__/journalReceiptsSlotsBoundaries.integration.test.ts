/** Journal Receipts face, legend dot, spine, and transit occlusion bounds. */

import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import { stockContracts } from "../registry/stockContracts";
import { JournalParameterOfflinePocketFixtures as fixtures } from "./JournalParameterOfflinePocketFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextFitReport,
} from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/JournalReceipts/JournalReceipts.schema";

const preset = "journal-receipts";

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

function _patchExtremeOverflowTheme(): VideoThemeSource {
  return fixtures.patchTheme({
    font: "inter",
    lineHeight: 5,
    patch: {
      lineHeights: { selected: "5" },
      other: {
        video: {
          atomic: {
            letterSpacing: { selected: 0.4 },
            strokeWidth: { extreme: 12 },
            multiplier: { extreme: 3 },
          },
          semantic: {
            stroke: {
              default: "$atomic.strokeWidth.extreme",
              emphasis: "$atomic.strokeWidth.extreme",
              scale: "$atomic.multiplier.extreme",
            },
            text: {
              graphic: {
                data: {
                  family: "$atomic.fontFamily.selected",
                  size: "$fontSizes.3xs",
                  weight: "$atomic.fontWeight.bold",
                  lineHeight: "$lineHeights.selected",
                  letterSpacing: "$atomic.letterSpacing.selected",
                  stroke: "$atomic.strokeWidth.extreme",
                  color: "$color.text",
                },
              },
            },
          },
        },
      },
    },
  });
}

test("journal receipts admits JetBrains Mono and rejects Inter on the same entry label face boundary", () => {
  const base = stockContracts[preset].defaultInput;
  const boundaryInput: Input = {
    ...base,
    foldDirection: "vertical",
    copy: { ...base.copy, receiptPocket: "Pocket" },
    entries: [
      { id: "a", label: "WWWWWWWWWWWWWWWWWWWWWWWW" },
      ...base.entries.slice(1),
    ],
  };
  const monoSource = fixtures.patchDataText({
    font: "jetbrainsMono",
    lineHeight: 2.2,
    weight: 700,
    letterSpacing: 0.4,
  });
  const interSource = fixtures.patchDataText({
    font: "inter",
    lineHeight: 2.2,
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
    _hasIssue(interReport, "entries.0.label", "height-overflow") ||
      _hasIssue(interReport, "entries.0.label", "line-overflow"),
    JSON.stringify(interReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, boundaryInput, interSource, 150);
  }, /entries\.0\.label/);
});

test("journal receipts detects travelling receipt occlusion of horizontal entry ids while vertical clears", () => {
  const horizontalInput = stockContracts[preset].defaultInput;
  const verticalInput: Input = {
    ...horizontalInput,
    foldDirection: "vertical",
  };
  const source = fixtures.theme("figtreeStudio");
  const horizontalReport = fixtures.report(preset, horizontalInput, source);
  assert.equal(horizontalReport.ok, false);
  assert.ok(
    _hasIssue(horizontalReport, "entries.2.id", "height-overflow"),
    JSON.stringify(horizontalReport.issues),
  );
  assert.equal(fixtures.report(preset, verticalInput, source).ok, true);
});

test("journal receipts tightens copy bounds against legend dots and scaled spine stroke", () => {
  const verticalInput: Input = {
    ...stockContracts[preset].defaultInput,
    foldDirection: "vertical",
  };
  const baseSource = _patchStrokeScale(1);
  const heavySource = _patchStrokeScale(3);
  const exampleBase = _getBounds(verticalInput, baseSource, "copy.example");
  const exampleHeavy = _getBounds(verticalInput, heavySource, "copy.example");
  assert.ok(
    exampleHeavy.y > exampleBase.y && Math.abs(exampleHeavy.y - 536.5) < 1e-6,
    `expected heavy spine bottom 536.5, got ${exampleHeavy.y}`,
  );

  const widePending: Input = {
    ...verticalInput,
    copy: {
      ...verticalInput.copy,
      pending: "WWWWWWWWWWWWWWWWWWWWWWWWWW",
    },
  };
  const pendingBounds = _getBounds(widePending, baseSource, "copy.pending");
  assert.ok(
    Math.abs(pendingBounds.y + pendingBounds.height - 123) < 1e-6,
    `expected legend dot top 123, got ${pendingBounds.y + pendingBounds.height}`,
  );
  const dotReport = fixtures.report(preset, widePending, baseSource);
  assert.equal(dotReport.ok, false);
  assert.ok(
    _hasIssue(dotReport, "copy.pending", "height-overflow"),
    JSON.stringify(dotReport.issues),
  );
  assert.equal(fixtures.report(preset, verticalInput, baseSource).ok, true);
});

test("journal receipts enforces symmetric clearance between receipt label and identifier", () => {
  const base = stockContracts[preset].defaultInput;
  const stackedInput: Input = {
    ...base,
    foldDirection: "vertical",
    copy: { ...base.copy, receiptPocket: "Pocket" },
    receipts: [
      { entryId: "a", label: "WWWWWWWWWW WWWWWWWWW" },
      ...base.receipts.slice(1),
    ],
  };
  const compact = fixtures.patchDataText({
    font: "inter",
    lineHeight: 1.4,
    weight: 400,
    letterSpacing: 0.4,
  });
  const tall = fixtures.patchDataText({
    font: "inter",
    lineHeight: 2.0,
    weight: 400,
    letterSpacing: 0.4,
  });
  assert.equal(fixtures.report(preset, stackedInput, compact).ok, true);
  const tallReport = fixtures.report(preset, stackedInput, tall);
  assert.equal(tallReport.ok, false);
  assert.ok(
    _hasIssue(tallReport, "receipts.0.label", "height-overflow") &&
      _hasIssue(tallReport, "receipts.0.entryId", "height-overflow"),
    JSON.stringify(tallReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, stackedInput, tall, 150);
  }, /receipts\.0\.label|receipts\.0\.entryId/);
});

test("journal receipts clamps extreme post-clearance bounds without emitting invalid-input", () => {
  const dense = stockContracts[preset].fixtures[2].input;
  const extremeSource = _patchExtremeOverflowTheme();
  [dense, { ...dense, foldDirection: "vertical" as const }].forEach((input) => {
    const slots = fixtures.slots(preset, input, extremeSource);
    assert.ok(
      slots.every((slot) => {
        return (
          slot.availableBounds === undefined ||
          (slot.availableBounds.width >= 0.01 &&
            slot.availableBounds.height >= 0.01)
        );
      }),
    );
    const report = fixtures.report(preset, input, extremeSource);
    assert.equal(report.ok, false);
    assert.deepEqual(
      report.issues.filter(propEq("reason", "invalid-input")),
      [],
    );
  });
});

test("journal receipts rejects vertical copy.pending overlap with acute flap miter tip on frame 81", () => {
  const base = stockContracts[preset].defaultInput;
  const miterInput: Input = {
    ...base,
    foldDirection: "vertical",
    entries: [{ id: "a", label: "A" }],
    receipts: [{ entryId: "a", label: "R" }],
    copy: {
      ...base.copy,
      pending: "WWWWWWWWWWWWWWW WWWWWWWWWWWWWWWW",
      receiptPocket: " ",
    },
  };
  const source = fixtures.patchDataText({
    font: "inter",
    lineHeight: 4.23,
    weight: 400,
    letterSpacing: 0.3,
  });
  const pendingBounds = _getBounds(miterInput, source, "copy.pending");
  assert.ok(
    pendingBounds.y + pendingBounds.height < 191,
    `expected flap miter top < 191, got ${pendingBounds.y + pendingBounds.height}`,
  );
  const report = fixtures.report(preset, miterInput, source);
  assert.equal(report.ok, false);
  assert.ok(
    _hasIssue(report, "copy.pending", "height-overflow"),
    JSON.stringify(report.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, miterInput, source, 81);
  }, /copy\.pending/);
});

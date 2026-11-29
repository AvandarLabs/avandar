/** Offline Ledger face, laptop base, slash, stroke, and clearance bounds. */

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
import type { Input } from "../presets/OfflineLedger/OfflineLedger.schema";

const preset = "offline-ledger";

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

test("offline ledger admits JetBrains Mono and rejects Inter on the same entry-rule face boundary", () => {
  const base = stockContracts[preset].defaultInput;
  const boundaryInput: Input = {
    ...base,
    entries: [
      { ...base.entries[0], label: "W".repeat(22) },
      ...base.entries.slice(1),
    ],
  };
  const monoSource = fixtures.patchDataText({
    font: "jetbrainsMono",
    lineHeight: 1.8,
    weight: 700,
  });
  const interSource = fixtures.patchDataText({
    font: "inter",
    lineHeight: 1.8,
    weight: 700,
  });
  assert.equal(fixtures.report(preset, boundaryInput, monoSource).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, boundaryInput, monoSource, 150);
  });
  const interReport = fixtures.report(preset, boundaryInput, interSource);
  assert.equal(interReport.ok, false);
  assert.ok(
    _hasIssue(interReport, "entries.0.label", "height-overflow"),
    JSON.stringify(interReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, boundaryInput, interSource, 150);
  }, /entries\.0\.label/);
});

test("offline ledger detects laptop base overlap on copy.storage while tablet casing clears", () => {
  const denseLaptop = stockContracts[preset].fixtures[2].input;
  const denseTablet: Input = { ...denseLaptop, deviceShape: "tablet" };
  const source = fixtures.theme("figtreeStudio");
  const laptopReport = fixtures.report(preset, denseLaptop, source);
  assert.equal(laptopReport.ok, false);
  assert.ok(
    _hasIssue(laptopReport, "copy.storage", "height-overflow"),
    JSON.stringify(laptopReport.issues),
  );
  assert.equal(fixtures.report(preset, denseTablet, source).ok, true);
});

test("offline ledger tightens bounds against scaled casing stroke and offline connection slash", () => {
  const input = stockContracts[preset].defaultInput;
  const baseSource = _patchStrokeScale(1);
  const heavySource = _patchStrokeScale(3);
  const connectedBase = _getBounds(input, baseSource, "copy.connected");
  const connectedHeavy = _getBounds(input, heavySource, "copy.connected");
  assert.ok(
    connectedHeavy.y + connectedHeavy.height <
      connectedBase.y + connectedBase.height &&
      Math.abs(connectedHeavy.y + connectedHeavy.height - 101) < 1e-6,
    `expected heavy casing top 101, got ${connectedHeavy.y + connectedHeavy.height}`,
  );

  const wideSurface: Input = { ...input, surfaceLabel: "W".repeat(32) };
  const wideSource = fixtures.patchDataText({
    font: "inter",
    weight: 700,
    letterSpacing: 0.25,
  });
  const slashBounds = _getBounds(wideSurface, wideSource, "surfaceLabel");
  const clearBounds = _getBounds(input, wideSource, "surfaceLabel");
  assert.ok(
    slashBounds.y > clearBounds.y &&
      Math.abs(slashBounds.y - (138 + 0.5 / Math.SQRT2)) < 1e-6,
    `expected slash bottom ${138 + 0.5 / Math.SQRT2}, got ${slashBounds.y}`,
  );
  const slashReport = fixtures.report(preset, wideSurface, wideSource);
  assert.equal(slashReport.ok, false);
  assert.ok(
    _hasIssue(slashReport, "surfaceLabel", "height-overflow"),
    JSON.stringify(slashReport.issues),
  );
});

test("offline ledger enforces symmetric vertical clearance between storage and retained captions", () => {
  const base = stockContracts[preset].defaultInput;
  const stackedInput: Input = {
    ...base,
    copy: {
      ...base.copy,
      storage: `${"W".repeat(16)} ${"W".repeat(15)}`,
    },
  };
  const compact = fixtures.patchDataText({
    font: "inter",
    lineHeight: 1.4,
    weight: 700,
    letterSpacing: 0.4,
  });
  const tall = fixtures.patchDataText({
    font: "inter",
    lineHeight: 2.0,
    weight: 700,
    letterSpacing: 0.4,
  });
  assert.equal(fixtures.report(preset, stackedInput, compact).ok, true);
  const tallReport = fixtures.report(preset, stackedInput, tall);
  assert.equal(tallReport.ok, false);
  assert.ok(
    _hasIssue(tallReport, "copy.storage", "height-overflow") &&
      _hasIssue(tallReport, "copy.retained", "height-overflow"),
    JSON.stringify(tallReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, stackedInput, tall, 150);
  }, /copy\.storage|copy\.retained/);
});

test("offline ledger clamps extreme post-clearance bounds without emitting invalid-input", () => {
  const dense = stockContracts[preset].fixtures[2].input;
  const extremeSource = _patchExtremeOverflowTheme();
  [stockContracts[preset].defaultInput, dense].forEach((input) => {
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

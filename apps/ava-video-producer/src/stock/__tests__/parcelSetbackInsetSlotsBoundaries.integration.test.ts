/** Parcel Setback Inset face, footprint, tick, and text clearance bounds. */

import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import { stockContracts } from "../registry/stockContracts";
import { ParcelPopulationConversationWorksFixtures as fixtures } from "./ParcelPopulationConversationWorksFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextFitReport,
} from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/ParcelSetbackInset/ParcelSetbackInset.schema";

const preset = "parcel-setback-inset";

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
              outline: "$atomic.strokeWidth.extreme",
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

test("parcel setback inset admits JetBrains Mono and rejects Inter on the same structure label boundary", () => {
  const base = stockContracts[preset].defaultInput;
  const boundaryInput: Input = {
    ...base,
    structure: { ...base.structure, label: "W".repeat(28) },
  };
  const monoSource = fixtures.patchDataText({
    font: "jetbrainsMono",
    weight: 700,
    letterSpacing: 0.3,
  });
  const interSource = fixtures.patchDataText({
    font: "inter",
    weight: 700,
    letterSpacing: 0.3,
  });
  assert.equal(fixtures.report(preset, boundaryInput, monoSource).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, boundaryInput, monoSource, 150);
  });
  const interReport = fixtures.report(preset, boundaryInput, interSource);
  assert.equal(interReport.ok, false);
  assert.ok(
    _hasIssue(interReport, "structure.label", "line-overflow"),
    JSON.stringify(interReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, boundaryInput, interSource, 150);
  }, /structure\.label/);
});

test("parcel setback inset detects lifted footprint collision below copy.parcel at top edge", () => {
  const base = stockContracts[preset].defaultInput;
  const threeLineCopy = `${"W".repeat(12)} ${"W".repeat(12)} ${"W".repeat(12)}`;
  const highFootprint: Input = {
    ...base,
    setback: 0,
    parcels: [
      { ...base.parcels[0], x: 5, y: 0, width: 35, height: 60 },
      base.parcels[1],
    ],
    placement: { parcelId: "a", centerX: 22.5, centerY: 12 },
    copy: { ...base.copy, parcel: threeLineCopy },
  };
  const lowFootprint: Input = {
    ...highFootprint,
    placement: { parcelId: "a", centerX: 22.5, centerY: 36 },
  };
  const source = fixtures.patchDataText({
    font: "inter",
    lineHeight: 1.9,
    weight: 700,
  });
  assert.equal(fixtures.report(preset, lowFootprint, source).ok, true);
  const highReport = fixtures.report(preset, highFootprint, source);
  assert.equal(highReport.ok, false);
  assert.ok(
    _hasIssue(highReport, "copy.parcel", "height-overflow"),
    JSON.stringify(highReport.issues),
  );
  const bounds = _getBounds(highFootprint, source, "copy.parcel");
  assert.ok(Math.abs(bounds.y + bounds.height - 127) < 1e-6);
});

test("parcel setback inset enforces obstacle-free vertical clearance between copy.clearance and setback", () => {
  const base = stockContracts[preset].defaultInput;
  const stackedInput: Input = {
    ...base,
    copy: {
      ...base.copy,
      clearance: `${"W".repeat(12)} ${"W".repeat(12)} ${"W".repeat(12)}`,
    },
  };
  const compact = fixtures.patchDataText({
    font: "inter",
    lineHeight: 1.6,
    weight: 700,
  });
  const tall = fixtures.patchDataText({
    font: "inter",
    lineHeight: 2.0,
    weight: 700,
  });
  assert.equal(fixtures.report(preset, stackedInput, compact).ok, true);
  const tallReport = fixtures.report(preset, stackedInput, tall);
  assert.equal(tallReport.ok, false);
  assert.ok(
    _hasIssue(tallReport, "copy.clearance", "height-overflow") &&
      _hasIssue(tallReport, "setback", "height-overflow"),
    JSON.stringify(tallReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, stackedInput, tall, 150);
  }, /copy\.clearance|setback/);
});

test("parcel setback inset enforces transitive clearance across a whitespace copy.clearance peer", () => {
  const base = stockContracts[preset].defaultInput;
  const sameTheme = fixtures.patchDataText({
    font: "inter",
    lineHeight: 5.5,
    weight: 700,
    letterSpacing: 0.35,
  });
  const control: Input = {
    ...base,
    showDimensions: false,
    copy: {
      context: "Lot",
      parcel: "Lot",
      envelope: "Inset",
      clearance: " ",
      empty: "None",
      unit: "m",
    },
    structure: { ...base.structure, label: "Box" },
    parcels: base.parcels.map((parcel) => {
      return { ...parcel, label: "A" };
    }),
  };
  const colliding: Input = {
    ...control,
    copy: {
      ...control.copy,
      context: `${"W".repeat(19)} ${"W".repeat(19)}`,
    },
  };
  assert.equal(fixtures.report(preset, control, sameTheme).ok, true);
  const failReport = fixtures.report(preset, colliding, sameTheme);
  assert.equal(failReport.ok, false);
  assert.ok(
    _hasIssue(failReport, "copy.context", "height-overflow") &&
      _hasIssue(failReport, "setback", "height-overflow"),
    JSON.stringify(failReport.issues),
  );
});

test("parcel setback inset clamps extreme post-clearance bounds without emitting invalid-input", () => {
  const dense = stockContracts[preset].fixtures[2].input;
  const extremeSource = _patchExtremeOverflowTheme();
  [stockContracts[preset].defaultInput, dense].forEach((input, index) => {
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
    if (index === 1) {
      assert.equal(report.ok, false);
    }
    assert.deepEqual(
      report.issues.filter(propEq("reason", "invalid-input")),
      [],
    );
  });
});

/** Surveillance Reporting Backfill face, tab, token, and clearance bounds. */

import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import { getTextFitReportFromContent } from "../contracts/stockTextLayout/getTextFitReportFromContent";
import { getBackfillClearanceRelations } from "../presets/SurveillanceReportingBackfill/getSurveillanceReportingBackfillTextSlots/getBackfillClearanceRelations";
import {
  STOCK_TEXT_CANVAS,
  withStockTextClearance,
} from "../primitives/stockTextSlots";
import { stockContracts } from "../registry/stockContracts";
import { SurveillanceTravelVaccinationReunionFixtures as fixtures } from "./SurveillanceTravelVaccinationReunionFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextFitReport,
  TextSlot,
} from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/SurveillanceReportingBackfill/SurveillanceReportingBackfill.schema";

const preset = "surveillance-reporting-backfill";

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
  input: Readonly<Input>,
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
    weight: 700,
    letterSpacing: 0.4,
    strokeWidth: 12,
    patch: {
      other: {
        video: {
          atomic: { strokeWidth: { extreme: 12 }, multiplier: { extreme: 3 } },
          semantic: {
            stroke: {
              default: "$atomic.strokeWidth.extreme",
              emphasis: "$atomic.strokeWidth.extreme",
              scale: "$atomic.multiplier.extreme",
            },
          },
        },
      },
    },
  });
}

function _checkWhitespacePeerCollision(
  input: Readonly<Input>,
  source: VideoThemeSource,
): TextFitReport {
  const peerSlots: TextSlot[] = fixtures
    .slots(preset, input, source)
    .map((slot) => {
      return {
        ...slot,
        y: slot.slotId === "totals.earlier" ? 72 : slot.y,
        availableBounds: STOCK_TEXT_CANVAS,
      };
    });
  return getTextFitReportFromContent({
    item: preset,
    revision: 0,
    slots: withStockTextClearance(
      peerSlots,
      getBackfillClearanceRelations(input),
    ),
  });
}

test("surveillance backfill admits JetBrains Mono and rejects Inter on the record label face boundary", () => {
  const base = stockContracts[preset].defaultInput;
  const boundaryInput: Input = {
    ...base,
    records: [
      { ...base.records[0], label: "W".repeat(20) },
      ...base.records.slice(1),
    ],
  };
  const monoSource = fixtures.patchDataText({
    font: "jetbrainsMono",
    weight: 700,
    letterSpacing: 0.25,
  });
  const interSource = fixtures.patchDataText({
    font: "inter",
    weight: 700,
    letterSpacing: 0.25,
  });
  assert.equal(fixtures.report(preset, boundaryInput, monoSource).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, boundaryInput, monoSource, 150);
  });
  const interReport = fixtures.report(preset, boundaryInput, interSource);
  assert.equal(interReport.ok, false);
  assert.ok(_hasIssue(interReport, "records.0.label", "line-overflow"));
  assert.throws(() => {
    return fixtures.render(preset, boundaryInput, interSource, 150);
  }, /records\.0\.label/);
});

test("surveillance backfill tightens totals and legend bounds against scaled reporting tab stroke", () => {
  const input = stockContracts[preset].defaultInput;
  const baseBounds = _getBounds(input, _patchStrokeScale(1), "totals.earlier");
  const heavyBounds = _getBounds(input, _patchStrokeScale(3), "totals.earlier");
  assert.ok(
    heavyBounds.y + heavyBounds.height < baseBounds.y + baseBounds.height &&
      Math.abs(heavyBounds.y + heavyBounds.height - 193.5) < 1e-6,
    `expected heavy tab top 193.5, got ${heavyBounds.y + heavyBounds.height}`,
  );
});

test("surveillance backfill enforces obstacle-free vertical clearance between earlier copy and snapshot", () => {
  const base = stockContracts[preset].defaultInput;
  const stackedInput: Input = {
    ...base,
    copy: {
      ...base.copy,
      earlier: `${"W".repeat(10)} ${"W".repeat(10)} ${"W".repeat(10)}`,
    },
  };
  const compact = fixtures.patchDataText({
    font: "inter",
    lineHeight: 1.5,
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
    _hasIssue(tallReport, "copy.earlier", "height-overflow") &&
      _hasIssue(tallReport, "snapshots.0.label", "height-overflow"),
  );
  assert.throws(() => {
    return fixtures.render(preset, stackedInput, tall, 150);
  }, /copy\.earlier|snapshots\.0\.label/);
});

test("surveillance backfill skips whitespace snapshot transitively across earlier copy and total", () => {
  const base = stockContracts[preset].defaultInput;
  const style = fixtures.patchDataText({
    font: "inter",
    lineHeight: 1.6,
    weight: 700,
  });
  const pairedInput: Input = {
    ...base,
    snapshots: [{ label: " " }, base.snapshots[1]],
  };
  assert.equal(fixtures.report(preset, pairedInput, style).ok, true);
  const colliding = _checkWhitespacePeerCollision(pairedInput, style);
  assert.equal(colliding.ok, false);
  assert.ok(_hasIssue(colliding, "copy.earlier", "height-overflow"));
  assert.ok(_hasIssue(colliding, "totals.earlier", "height-overflow"));
});

test("surveillance backfill clamps extreme post-clearance bounds without emitting invalid-input", () => {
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

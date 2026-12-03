/** Vaccination Session Balance face, lid, stroke, and clearance bounds. */

import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import { getTextFitReportFromContent } from "../contracts/stockTextLayout/getTextFitReportFromContent";
import { getSessionClearanceRelations } from "../presets/VaccinationSessionBalance/getVaccinationSessionBalanceTextSlots/getSessionClearanceRelations";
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
import type { Input } from "../presets/VaccinationSessionBalance/VaccinationSessionBalance.schema";

const preset = "vaccination-session-balance";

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
              heavy: "$atomic.strokeWidth.extreme",
              scale: "$atomic.multiplier.extreme",
            },
          },
        },
      },
    },
  });
}

function _createUnitBoundaryInput(): Input {
  const base = stockContracts[preset].defaultInput;
  return {
    ...base,
    recipients: base.recipients.map((recipient, index) => {
      return index === 1 ? { ...recipient, label: "P2" } : recipient;
    }),
    copy: {
      ...base.copy,
      unit: `${"W".repeat(12)} ${"W".repeat(12)} ${"W".repeat(12)}`,
    },
  };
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
        y: slot.slotId === "copy.people" ? 124 : slot.y,
        availableBounds: STOCK_TEXT_CANVAS,
      };
    });
  return getTextFitReportFromContent({
    item: preset,
    revision: 0,
    slots: withStockTextClearance(
      peerSlots,
      getSessionClearanceRelations(input),
    ),
  });
}

test("vaccination session admits JetBrains Mono and rejects Inter on the unit caption face boundary", () => {
  const boundaryInput = _createUnitBoundaryInput();
  const monoSource = fixtures.patchDataText({
    font: "jetbrainsMono",
    lineHeight: 2.3,
    weight: 700,
    letterSpacing: 0.4,
  });
  const interSource = fixtures.patchDataText({
    font: "inter",
    lineHeight: 2.3,
    weight: 700,
    letterSpacing: 0.4,
  });
  assert.equal(fixtures.report(preset, boundaryInput, monoSource).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, boundaryInput, monoSource, 150);
  });
  const interReport = fixtures.report(preset, boundaryInput, interSource);
  assert.equal(interReport.ok, false);
  assert.ok(_hasIssue(interReport, "copy.unit", "height-overflow"));
  assert.throws(() => {
    return fixtures.render(preset, boundaryInput, interSource, 150);
  }, /copy\.unit|totals\.equation/);
});

test("vaccination session tightens opening caption bottom bound against scaled diagonal carrier lid", () => {
  const input = stockContracts[preset].defaultInput;
  const baseBounds = _getBounds(input, _patchStrokeScale(1), "copy.opening");
  const heavyBounds = _getBounds(input, _patchStrokeScale(3), "copy.opening");
  const baseBottom = baseBounds.y + baseBounds.height;
  const heavyBottom = heavyBounds.y + heavyBounds.height;
  assert.ok(
    heavyBottom < baseBottom - 3 && heavyBottom < 165,
    `expected heavy diagonal lid bottom < 165 and below ${baseBottom}, got ${heavyBottom}`,
  );
});

test("vaccination session enforces obstacle-free vertical clearance between unit caption and equation", () => {
  const stackedInput = _createUnitBoundaryInput();
  const compact = fixtures.patchDataText({
    font: "inter",
    lineHeight: 2.0,
    weight: 700,
    letterSpacing: 0.4,
  });
  const tall = fixtures.patchDataText({
    font: "inter",
    lineHeight: 2.3,
    weight: 700,
    letterSpacing: 0.4,
  });
  assert.equal(fixtures.report(preset, stackedInput, compact).ok, true);
  const tallReport = fixtures.report(preset, stackedInput, tall);
  assert.equal(tallReport.ok, false);
  assert.ok(
    _hasIssue(tallReport, "copy.unit", "height-overflow") &&
      _hasIssue(tallReport, "totals.equation", "height-overflow"),
  );
  assert.throws(() => {
    return fixtures.render(preset, stackedInput, tall, 150);
  }, /copy\.unit|totals\.equation/);
});

test("vaccination session skips whitespace discarded label transitively across remaining and people", () => {
  const base = stockContracts[preset].defaultInput;
  const style = fixtures.patchDataText({
    font: "inter",
    lineHeight: 1.6,
    weight: 700,
  });
  const pairedInput: Input = {
    ...base,
    copy: { ...base.copy, discarded: " " },
  };
  assert.equal(fixtures.report(preset, pairedInput, style).ok, true);
  const colliding = _checkWhitespacePeerCollision(pairedInput, style);
  assert.equal(colliding.ok, false);
  assert.ok(_hasIssue(colliding, "copy.remaining", "height-overflow"));
  assert.ok(_hasIssue(colliding, "copy.people", "height-overflow"));
});

test("vaccination session clamps extreme post-clearance bounds without emitting invalid-input", () => {
  const changed = stockContracts[preset].fixtures[3].input;
  const extremeSource = _patchExtremeOverflowTheme();
  [stockContracts[preset].defaultInput, changed].forEach((input) => {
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

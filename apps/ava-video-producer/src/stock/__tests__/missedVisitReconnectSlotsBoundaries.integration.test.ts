/** Missed Visit Reconnect clearance, building, roof miter, and clamp tests. */

import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { SuppressionReconnectClinicRevisitsFixtures as fixtures } from "./SuppressionReconnectClinicRevisitsFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/MissedVisitReconnect/MissedVisitReconnect.schema";

const preset = "missed-visit-reconnect";

function _hasIssue(
  report: TextFitReport,
  slotId: string,
  reason: string,
): boolean {
  return report.issues.some((issue) => {
    return issue.slotId === slotId && issue.reason === reason;
  });
}

function _patchExtremeOverflowTheme(): VideoThemeSource {
  return fixtures.patchTheme({
    font: "inter",
    lineHeight: 6,
    patch: {
      lineHeights: { selected: "6" },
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

test("missed visit reconnect enforces obstacle-free text-to-text clearance between case rows", () => {
  const base = stockContracts[preset].defaultInput;
  const wrappedCaseInput: Input = {
    ...base,
    cases: base.cases.map((item, index) => {
      return index === 0 ? { ...item, label: "WWWWWWWWWW WWWWWWg" } : item;
    }),
  };
  const passingSource = fixtures.patchDataText({
    font: "inter",
    lineHeight: 1.4,
    weight: 700,
  });
  const failingSource = fixtures.patchDataText({
    font: "inter",
    lineHeight: 3.5,
    weight: 700,
  });
  const passReport = fixtures.report(preset, wrappedCaseInput, passingSource);
  assert.equal(passReport.ok, true, JSON.stringify(passReport.issues));
  const failReport = fixtures.report(preset, wrappedCaseInput, failingSource);
  assert.equal(failReport.ok, false);
  assert.ok(
    _hasIssue(failReport, "cases.0.label", "height-overflow") &&
      _hasIssue(failReport, "cases.1.label", "height-overflow"),
    JSON.stringify(failReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, wrappedCaseInput, failingSource, 150);
  }, /cases\.[01]\.label/);
});

test("missed visit reconnect bounds case labels before home building glyphs and clinic label above roof miter", () => {
  const base = stockContracts[preset].defaultInput;
  const wideLabelInput: Input = {
    ...base,
    cases: base.cases.map((item, index) => {
      return index === 0 ? { ...item, label: "W".repeat(18) } : item;
    }),
  };
  const boldInter = fixtures.patchDataText({
    font: "inter",
    lineHeight: 1.4,
    weight: 700,
  });
  const wideReport = fixtures.report(preset, wideLabelInput, boldInter);
  assert.equal(wideReport.ok, false);
  assert.ok(
    _hasIssue(wideReport, "cases.0.label", "word-overflow"),
    JSON.stringify(wideReport.issues),
  );
  const clinicSlot = fixtures
    .slots(preset, base, fixtures.theme())
    .find((candidate) => {
      return candidate.slotId === "places.clinicLabel";
    });
  assert.ok(clinicSlot?.availableBounds);
  const clinicBottom =
    clinicSlot.availableBounds.y + clinicSlot.availableBounds.height;
  assert.ok(
    clinicBottom > 104.3 && clinicBottom < 104.5,
    `expected roof miter apex near 104.42, got ${clinicBottom}`,
  );
});

test("missed visit reconnect clamps extreme post-clearance bounds without emitting invalid-input", () => {
  const base = stockContracts[preset].defaultInput;
  const wrappedInput: Input = {
    ...base,
    places: {
      homeLabel: "W".repeat(24),
      calendarLabel: "W".repeat(24),
      clinicLabel: "W".repeat(24),
    },
    cases: base.cases.map((item) => {
      return { ...item, label: "W".repeat(18) };
    }),
  };
  const extremeSource = _patchExtremeOverflowTheme();
  const slots = fixtures.slots(preset, wrappedInput, extremeSource);
  assert.ok(
    slots.every((slot) => {
      return (
        slot.availableBounds === undefined ||
        (slot.availableBounds.width >= 0.01 &&
          slot.availableBounds.height >= 0.01)
      );
    }),
  );
  const report = fixtures.report(preset, wrappedInput, extremeSource);
  assert.equal(report.ok, false);
  assert.deepEqual(
    report.issues.filter((issue) => {
      return issue.reason === "invalid-input";
    }),
    [],
  );
});

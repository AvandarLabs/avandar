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

test("missed visit reconnect enforces symmetric whitespace-peer clearance across an empty intervening case", () => {
  const base = stockContracts[preset].defaultInput;
  const sameTheme = fixtures.patchDataText({
    font: "inter",
    lineHeight: 8,
    weight: 700,
    letterSpacing: 0.4,
  });
  const passingControl: Input = {
    ...base,
    sceneLabel: "Reconnect",
    places: { homeLabel: "Home", calendarLabel: "Cal", clinicLabel: "Clinic" },
    showOutcomeLedger: false,
    showAttemptCount: false,
    copy: { ...base.copy, group: "Group" },
    cases: base.cases.map((item, index) => {
      return index === 1 ? { ...item, label: "" } : { ...item, label: "Row" };
    }),
  };
  const failingCounterpart: Input = {
    ...passingControl,
    cases: passingControl.cases.map((item, index) => {
      return index === 0 ? { ...item, label: "WW WW WW WW WW WW" } : item;
    }),
  };
  assert.equal(fixtures.report(preset, passingControl, sameTheme).ok, true);
  const failReport = fixtures.report(preset, failingCounterpart, sameTheme);
  assert.equal(failReport.ok, false);
  assert.ok(
    _hasIssue(failReport, "cases.0.label", "height-overflow") &&
      _hasIssue(failReport, "cases.2.label", "height-overflow"),
    JSON.stringify(failReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, failingCounterpart, sameTheme, 150);
  }, /cases\.[02]\.label/);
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
    clinicBottom > 104.3 && clinicBottom < 126,
    `expected sloped clinic roof clearance, got ${clinicBottom}`,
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

test("missed visit reconnect bounds contacted ledger count below six doorstep contact attempts", () => {
  const base = stockContracts[preset].defaultInput;
  const sixDoorstep: Input = {
    ...base,
    showOutcomeLedger: true,
    showAttemptCount: false,
    cases: Array.from({ length: 6 }, (_unused, index) => {
      const seed = base.cases[index % base.cases.length];
      return { ...seed, id: `case-${index}`, channel: "doorstep" as const };
    }),
  };
  const contactedSlot = fixtures
    .slots(preset, sixDoorstep, fixtures.theme())
    .find((slot) => {
      return slot.slotId === "outcomes.contacted.count";
    });
  assert.ok(contactedSlot?.availableBounds);
  assert.ok(
    contactedSlot.availableBounds.y >= 412.5,
    `expected clearance below row-5 doorstep glyph, got ${contactedSlot.availableBounds.y}`,
  );
});

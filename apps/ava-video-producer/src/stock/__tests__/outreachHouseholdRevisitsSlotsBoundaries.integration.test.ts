/** Outreach Household Revisits clearance, roof, stamps, and clamp tests. */

import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { SuppressionReconnectClinicRevisitsFixtures as fixtures } from "./SuppressionReconnectClinicRevisitsFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/OutreachHouseholdRevisits/OutreachHouseholdRevisits.schema";

const preset = "outreach-household-revisits";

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
              outline: "$atomic.strokeWidth.extreme",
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

test("outreach household revisits enforces obstacle-free text-to-text clearance between household labels", () => {
  const base = stockContracts[preset].defaultInput;
  const wrappedHousehold: Input = {
    ...base,
    sceneLabel: "Example",
    copy: {
      map: "Area",
      visits: "Visits",
      visited: "Visited",
      contacted: "Reached",
      noContact: "Missed",
      unvisited: "Open",
      denominator: "Homes",
    },
    households: base.households.map((household, index) => {
      return index === 0
        ? { ...household, label: "WWWWWWWW WWWWWWW" }
        : household;
    }),
  };
  const passingSource = fixtures.patchDataText({
    font: "inter",
    lineHeight: 1.4,
    weight: 700,
    letterSpacing: 0.5,
  });
  const failingSource = fixtures.patchDataText({
    font: "inter",
    lineHeight: 2.8,
    weight: 700,
    letterSpacing: 0.5,
  });
  const passReport = fixtures.report(preset, wrappedHousehold, passingSource);
  assert.equal(passReport.ok, true, JSON.stringify(passReport.issues));
  const failReport = fixtures.report(preset, wrappedHousehold, failingSource);
  assert.equal(failReport.ok, false);
  assert.ok(
    _hasIssue(failReport, "households.0.label", "height-overflow") &&
      _hasIssue(failReport, "households.1.label", "height-overflow"),
    JSON.stringify(failReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, wrappedHousehold, failingSource, 150);
  }, /households\.[01]\.label/);
});

test("outreach household revisits tightens mapIndex bottom for visit stamps and rejects thick roof strokes", () => {
  const base = stockContracts[preset].defaultInput;
  const source = fixtures.theme("figtreeStudio");
  const stampedSlot = fixtures.slots(preset, base, source).find((slot) => {
    return slot.slotId === "households.0.mapIndex";
  });
  const unstampedSlot = fixtures
    .slots(preset, { ...base, showVisitStamps: false }, source)
    .find((slot) => {
      return slot.slotId === "households.0.mapIndex";
    });
  assert.ok(stampedSlot?.availableBounds && unstampedSlot?.availableBounds);
  assert.ok(
    stampedSlot.availableBounds.y + stampedSlot.availableBounds.height <
      unstampedSlot.availableBounds.y + unstampedSlot.availableBounds.height,
  );
  const thickRoof = fixtures.patchTheme({
    patch: {
      other: {
        video: {
          atomic: { strokeWidth: { heavyRoof: 14 } },
          semantic: { stroke: { emphasis: "$atomic.strokeWidth.heavyRoof" } },
        },
      },
    },
  });
  const thickReport = fixtures.report(preset, base, thickRoof);
  assert.equal(thickReport.ok, false);
  assert.ok(
    _hasIssue(thickReport, "households.0.mapIndex", "word-overflow"),
    JSON.stringify(thickReport.issues),
  );
});

test("outreach household revisits clamps extreme post-clearance bounds without emitting invalid-input", () => {
  const denseInput = stockContracts[preset].fixtures[2].input;
  const extremeSource = _patchExtremeOverflowTheme();
  const slots = fixtures.slots(preset, denseInput, extremeSource);
  assert.ok(
    slots.every((slot) => {
      return (
        slot.availableBounds === undefined ||
        (slot.availableBounds.width >= 0.01 &&
          slot.availableBounds.height >= 0.01)
      );
    }),
  );
  const report = fixtures.report(preset, denseInput, extremeSource);
  assert.equal(report.ok, false);
  assert.deepEqual(
    report.issues.filter((issue) => {
      return issue.reason === "invalid-input";
    }),
    [],
  );
});

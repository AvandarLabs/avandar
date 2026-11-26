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

function _createCompactOutreachControl(base: Readonly<Input>): Input {
  return {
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
      return index === 1
        ? { ...household, label: "" }
        : { ...household, label: `H${index + 1}` };
    }),
  };
}

test("outreach household revisits enforces symmetric whitespace-peer clearance across an empty household label", () => {
  const sameTheme = fixtures.patchDataText({
    font: "inter",
    lineHeight: 6,
    weight: 700,
    letterSpacing: 0.4,
  });
  const passingControl = _createCompactOutreachControl(
    stockContracts[preset].fixtures[3].input,
  );
  const failingCounterpart: Input = {
    ...passingControl,
    households: passingControl.households.map((household, index) => {
      return index === 0
        ? { ...household, label: "WWWWWWWWWWWWWWWW" }
        : household;
    }),
  };
  assert.equal(fixtures.report(preset, passingControl, sameTheme).ok, true);
  const failReport = fixtures.report(preset, failingCounterpart, sameTheme);
  assert.equal(failReport.ok, false);
  assert.ok(
    _hasIssue(failReport, "households.0.label", "height-overflow") &&
      _hasIssue(failReport, "households.2.label", "height-overflow"),
    JSON.stringify(failReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, failingCounterpart, sameTheme, 150);
  }, /households\.[02]\.label/);
});

function _patchEmphasisStroke(width: number): VideoThemeSource {
  return fixtures.patchTheme({
    patch: {
      other: {
        video: {
          atomic: {
            strokeWidth: { heavyRoof: width },
            multiplier: { heavy: 2 },
          },
          semantic: {
            stroke: {
              emphasis: "$atomic.strokeWidth.heavyRoof",
              scale: "$atomic.multiplier.heavy",
            },
          },
        },
      },
    },
  });
}

test("outreach household revisits tightens mapIndex bottom for visit stamps, heavy walls, and roof strokes", () => {
  const base = stockContracts[preset].fixtures[3].input;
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
  const heavyWall = _patchEmphasisStroke(10);
  const heavyStamped = fixtures.slots(preset, base, heavyWall).find((slot) => {
    return slot.slotId === "households.0.mapIndex";
  });
  const heavyUnstamped = fixtures
    .slots(preset, { ...base, showVisitStamps: false }, heavyWall)
    .find((slot) => {
      return slot.slotId === "households.0.mapIndex";
    });
  assert.ok(heavyStamped?.availableBounds && heavyUnstamped?.availableBounds);
  assert.ok(
    heavyStamped.availableBounds.y + heavyStamped.availableBounds.height <=
      heavyUnstamped.availableBounds.y +
        heavyUnstamped.availableBounds.height +
        1e-9,
  );
  const thickReport = fixtures.report(preset, base, _patchEmphasisStroke(12));
  assert.equal(thickReport.ok, false);
  assert.ok(
    _hasIssue(thickReport, "households.0.mapIndex", "word-overflow"),
    JSON.stringify(thickReport.issues),
  );
});

test("outreach household revisits rejects collinear worker collisions across mapIndex digits", () => {
  const base = stockContracts[preset].fixtures[3].input;
  const workerCrossing: Input = {
    ...base,
    showUniqueLedger: false,
    showVisitStamps: false,
    households: [
      { id: "h1", label: "H1", x: 0.15, y: 0.5 },
      { id: "h2", label: "H2", x: 0.5, y: 0.5 },
      { id: "h3", label: "H3", x: 0.85, y: 0.5 },
    ],
    visits: [
      { householdId: "h1", contacted: false },
      { householdId: "h3", contacted: true },
    ],
  };
  const workerReport = fixtures.report(
    preset,
    workerCrossing,
    fixtures.theme(),
  );
  assert.equal(workerReport.ok, false);
  assert.ok(
    workerReport.issues.some((issue) => {
      return issue.slotId === "households.1.mapIndex";
    }),
    JSON.stringify(workerReport.issues),
  );
});

test("outreach household revisits rejects later household leader collisions across mapIndex digits", () => {
  const base = stockContracts[preset].fixtures[3].input;
  const leaderCrossing: Input = {
    ...base,
    showVisitStamps: false,
    households: [
      { id: "h0", label: "H0", x: 0.5, y: 0.35 },
      { id: "h1", label: "H1", x: 0.1, y: 0.5 },
      { id: "h2", label: "H2", x: 0.85, y: 0.85 },
    ],
    visits: [{ householdId: "h2", contacted: false }],
  };
  const leaderReport = fixtures.report(
    preset,
    leaderCrossing,
    fixtures.theme(),
  );
  assert.equal(leaderReport.ok, false);
  assert.ok(
    leaderReport.issues.some((issue) => {
      return issue.slotId === "households.0.mapIndex";
    }),
    JSON.stringify(leaderReport.issues),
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

/** Grievance Remedy Retest face, object, stroke, and clearance bounds. */

import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import { stockContracts } from "../registry/stockContracts";
import { GrievanceHabitatDialogueLocationFixtures as fixtures } from "./GrievanceHabitatDialogueLocationFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextFitReport,
} from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/GrievanceRemedyRetest/GrievanceRemedyRetest.schema";

const preset = "grievance-remedy-retest";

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
              emphasis: "$atomic.strokeWidth.extreme",
              heavy: "$atomic.strokeWidth.extreme",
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

test("grievance remedy retest admits JetBrains Mono and desk lamp while rejecting Inter on locker top", () => {
  const base = stockContracts[preset].defaultInput;
  const label = "WWWWWWW WWWWWWW WWWWWWWW";
  const lockerInput: Input = {
    ...base,
    object: { kind: "locker-latch", label },
  };
  const lampInput: Input = {
    ...base,
    object: { kind: "desk-lamp", label },
  };
  const monoSource = fixtures.patchDataText({
    font: "jetbrainsMono",
    lineHeight: 2.1,
    weight: 700,
    letterSpacing: 0.25,
  });
  const interSource = fixtures.patchDataText({
    font: "inter",
    lineHeight: 2.1,
    weight: 700,
    letterSpacing: 0.25,
  });
  assert.equal(fixtures.report(preset, lockerInput, monoSource).ok, true);
  assert.equal(fixtures.report(preset, lampInput, interSource).ok, true);
  const lockerInter = fixtures.report(preset, lockerInput, interSource);
  assert.equal(lockerInter.ok, false);
  assert.ok(
    _hasIssue(lockerInter, "object.label", "height-overflow"),
    JSON.stringify(lockerInter.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, lockerInput, interSource, 150);
  }, /object\.label/);
});

test("grievance remedy retest tightens response and issue bounds against exact circle chords", () => {
  const input = stockContracts[preset].defaultInput;
  const baseBounds = _getBounds(input, _patchStrokeScale(1), "labels.accepted");
  const heavyBounds = _getBounds(
    input,
    _patchStrokeScale(3),
    "labels.accepted",
  );
  assert.ok(
    heavyBounds.x > baseBounds.x && Math.abs(heavyBounds.x - 73.5) < 1e-6,
    `expected heavy response circle right 73.5, got ${heavyBounds.x}`,
  );
  const wideIssue: Input = {
    ...input,
    labels: { ...input.labels, issue: "W".repeat(34) },
  };
  const noMarkerInput: Input = { ...wideIssue, showComplaintMarker: false };
  const wideSource = fixtures.patchDataText({
    font: "inter",
    weight: 700,
    letterSpacing: 0.2,
  });
  const withMarker = _getBounds(wideIssue, wideSource, "labels.issue");
  const withoutMarker = _getBounds(noMarkerInput, wideSource, "labels.issue");
  assert.ok(
    withMarker.y > withoutMarker.y &&
      withMarker.y > 420 &&
      withMarker.y < 430.5,
    `expected clipped circle chord bottom inside (420, 430.5), got ${withMarker.y}`,
  );
});

test("grievance remedy retest enforces symmetric obstacle-free clearance between issue and response", () => {
  const base = stockContracts[preset].defaultInput;
  const stackedInput: Input = {
    ...base,
    showComplaintMarker: false,
    labels: { ...base.labels, issue: "W".repeat(34) },
  };
  const compact = fixtures.patchDataText({
    font: "inter",
    lineHeight: 2.2,
    weight: 700,
    letterSpacing: 0.2,
  });
  const tall = fixtures.patchDataText({
    font: "inter",
    lineHeight: 3.0,
    weight: 700,
    letterSpacing: 0.2,
  });
  assert.equal(fixtures.report(preset, stackedInput, compact).ok, true);
  const tallReport = fixtures.report(preset, stackedInput, tall);
  assert.equal(tallReport.ok, false);
  assert.ok(
    _hasIssue(tallReport, "labels.issue", "height-overflow") &&
      _hasIssue(tallReport, "labels.pending", "height-overflow") &&
      _hasIssue(tallReport, "labels.accepted", "height-overflow"),
    JSON.stringify(tallReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, stackedInput, tall, 150);
  }, /labels\.issue|labels\.pending|labels\.accepted/);
});

test("grievance remedy retest clears across a whitespace stage peer on the same theme", () => {
  const base = stockContracts[preset].defaultInput;
  const source = fixtures.patchDataText({
    font: "inter",
    lineHeight: 30,
    weight: 700,
    letterSpacing: 0.35,
  });
  const passingControl: Input = {
    ...base,
    showComplaintMarker: false,
    labels: { ...base.labels, issue: " " },
    people: { ...base.people, participant: "User" },
  };
  const failingPeer: Input = {
    ...passingControl,
    people: { ...base.people, participant: "WWWWWWWWWW WWWWWWWWWW" },
  };
  assert.equal(fixtures.report(preset, passingControl, source).ok, true);
  const failed = fixtures.report(preset, failingPeer, source);
  assert.equal(failed.ok, false);
  assert.ok(
    _hasIssue(failed, "people.participant", "height-overflow") &&
      _hasIssue(failed, "labels.pending", "height-overflow") &&
      _hasIssue(failed, "labels.accepted", "height-overflow"),
    JSON.stringify(failed.issues),
  );
});

test("grievance remedy retest clamps extreme post-clearance bounds without emitting invalid-input", () => {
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

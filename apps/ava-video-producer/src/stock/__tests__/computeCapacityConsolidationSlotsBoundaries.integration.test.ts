/** Compute Capacity Consolidation face, stroke, clearance, and fold bounds. */

import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import {
  DEFAULT_INPUT,
  fixtures,
} from "../presets/ComputeCapacityConsolidation/ComputeCapacityConsolidation.fixtures";
import { CommunityMaterialComputeContactFixtures as harness } from "./CommunityMaterialComputeContactFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/ComputeCapacityConsolidation/ComputeCapacityConsolidation.schema";

const PRESET = "compute-capacity-consolidation";
const SWAP_INPUT: Input = fixtures[4].input;
const UNCHANGED_INPUT: Input = fixtures[5].input;

function _hasIssue(
  report: TextFitReport,
  slotId: string,
  reason: string,
): boolean {
  return report.issues.some((issue) => {
    return issue.slotId === slotId && issue.reason === reason;
  });
}

function _patchStrokeScale(strokeScale: number): VideoThemeSource {
  return harness.patchTheme({
    font: "figtreeStudio",
    patch: {
      other: {
        video: {
          atomic: { multiplier: { stroke: strokeScale } },
          semantic: { stroke: { scale: "$atomic.multiplier.stroke" } },
        },
      },
    },
  });
}

function _patchExtremeTheme(): VideoThemeSource {
  return harness.patchTheme({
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
              hairline: "$atomic.strokeWidth.extreme",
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

function _createShortSwapInput(): Input {
  return {
    ...SWAP_INPUT,
    windowLabel: "W",
    decision: { actorLabel: "A", actionLabel: "B" },
    hosts: SWAP_INPUT.hosts.map((host, index) => {
      return { ...host, label: `H${index}` };
    }),
    jobs: SWAP_INPUT.jobs.map((job, index) => {
      return { ...job, label: `J${index}` };
    }),
    copy: {
      ...SWAP_INPUT.copy,
      before: "B",
      after: "A",
      work: "W",
      occupied: "O",
      sleep: "S",
      disclaimer: "D",
    },
  };
}

test("compute-capacity-consolidation separates Figtree Studio from Inter on header clearance", () => {
  const boundaryInput: Input = {
    ...SWAP_INPUT,
    windowLabel: "W".repeat(34),
  };
  const figtree = harness.patchDataText({
    font: "figtreeStudio",
    lineHeight: 2.6,
  });
  const inter = harness.patchDataText({ font: "inter", lineHeight: 2.6 });
  assert.equal(harness.report(PRESET, boundaryInput, figtree).ok, true);
  const failed = harness.report(PRESET, boundaryInput, inter);
  assert.equal(failed.ok, false);
  assert.ok(
    _hasIssue(failed, "windowLabel", "height-overflow") &&
      _hasIssue(failed, "decision.actorLabel", "height-overflow"),
    JSON.stringify(failed.issues),
  );
});

test("compute-capacity-consolidation enforces obstacle-free vertical text clearance between work summary and disclaimer", () => {
  const tallInter = harness.patchDataText({ font: "inter", lineHeight: 4.5 });
  const controlInput: Input = { ...SWAP_INPUT };
  const collidingInput: Input = {
    ...SWAP_INPUT,
    copy: {
      ...SWAP_INPUT.copy,
      work: "W".repeat(28),
      unit: "W".repeat(14),
    },
  };
  assert.equal(harness.report(PRESET, controlInput, tallInter).ok, true);
  const failed = harness.report(PRESET, collidingInput, tallInter);
  assert.equal(failed.ok, false);
  assert.ok(
    _hasIssue(failed, "summary.work", "height-overflow") &&
      _hasIssue(failed, "copy.disclaimer", "height-overflow"),
    JSON.stringify(failed.issues),
  );
});

test("compute-capacity-consolidation keeps symmetric transitive clearance across a whitespace job legend on the same theme", () => {
  const source = harness.patchDataText({ font: "inter", lineHeight: 8.5 });
  const shortHosts = UNCHANGED_INPUT.hosts.map((host, index) => {
    return { ...host, label: `H${index}` };
  });
  const baseJobs = UNCHANGED_INPUT.jobs.map((job, index) => {
    return { ...job, label: index === 4 ? " " : `J${index}` };
  });
  const controlInput: Input = {
    ...UNCHANGED_INPUT,
    windowLabel: "W",
    decision: { actorLabel: "A", actionLabel: "B" },
    copy: {
      ...UNCHANGED_INPUT.copy,
      before: "B",
      after: "A",
      work: "W",
      occupied: "O",
      disclaimer: "D",
    },
    hosts: shortHosts,
    jobs: baseJobs,
  };
  const collidingInput: Input = {
    ...controlInput,
    jobs: baseJobs.map((job, index) => {
      return index === 0 ? { ...job, label: "W".repeat(18) } : job;
    }),
  };
  assert.equal(harness.report(PRESET, controlInput, source).ok, true);
  const failed = harness.report(PRESET, collidingInput, source);
  assert.equal(failed.ok, false);
  assert.ok(
    _hasIssue(failed, "jobs.0.label", "height-overflow") &&
      _hasIssue(failed, "summary.work", "height-overflow"),
    JSON.stringify(failed.issues),
  );
});

test("compute-capacity-consolidation flags scaled host-bay hairline border collisions", () => {
  assert.equal(
    harness.report(PRESET, UNCHANGED_INPUT, _patchStrokeScale(1)).ok,
    true,
  );
  const heavy = harness.report(PRESET, UNCHANGED_INPUT, _patchStrokeScale(3));
  assert.equal(heavy.ok, false);
  assert.ok(_hasIssue(heavy, "hosts.3.capacity", "height-overflow"));
});

test("compute-capacity-consolidation flags folded bay capacity overlap while passing occupied bays", () => {
  const source = harness.theme("figtreeStudio");
  assert.equal(harness.report(PRESET, SWAP_INPUT, source).ok, true);
  const folded = harness.report(PRESET, DEFAULT_INPUT, source);
  assert.equal(folded.ok, false);
  assert.ok(
    _hasIssue(folded, "hosts.2.capacity", "height-overflow"),
    JSON.stringify(folded.issues),
  );
});

test("compute-capacity-consolidation enforces right-column vertical clearance on 2x2 inputs", () => {
  const source = harness.patchDataText({
    font: "inter",
    weight: 700,
    lineHeight: 2.5,
    letterSpacing: 0.4,
  });
  const controlInput = _createShortSwapInput();
  const wideLabel = `${"W".repeat(14)} ${"W".repeat(13)}`;
  const collidingInput: Input = {
    ...controlInput,
    decision: { actorLabel: "A", actionLabel: "Action Label Right Column" },
    copy: {
      ...controlInput.copy,
      before: wideLabel,
      after: wideLabel,
      occupied: wideLabel,
      sleep: "W".repeat(12),
      disclaimer: "W".repeat(48),
    },
  };
  const blankActionInput: Input = {
    ...collidingInput,
    decision: { actorLabel: "A", actionLabel: " " },
  };
  assert.equal(harness.report(PRESET, controlInput, source).ok, true);
  const failed = harness.report(PRESET, collidingInput, source);
  const blankFailed = harness.report(PRESET, blankActionInput, source);
  assert.equal(failed.ok, false);
  assert.equal(blankFailed.ok, false);
  assert.ok(
    _hasIssue(failed, "copy.before", "height-overflow") &&
      _hasIssue(failed, "copy.after", "height-overflow") &&
      _hasIssue(failed, "decision.actionLabel", "height-overflow") &&
      _hasIssue(failed, "summary.occupied", "height-overflow") &&
      _hasIssue(failed, "copy.disclaimer", "height-overflow") &&
      _hasIssue(blankFailed, "summary.occupied", "height-overflow") &&
      _hasIssue(blankFailed, "copy.disclaimer", "height-overflow"),
    JSON.stringify({ failed: failed.issues, blank: blankFailed.issues }),
  );
});

test("compute-capacity-consolidation clamps extreme post-clearance bounds without emitting invalid-input", () => {
  const denseInput = fixtures[2].input;
  const extremeSource = _patchExtremeTheme();
  const slots = harness.slots(PRESET, denseInput, extremeSource);
  assert.ok(
    slots.every((slot) => {
      return (
        slot.availableBounds === undefined ||
        (slot.availableBounds.width >= 0.01 &&
          slot.availableBounds.height >= 0.01)
      );
    }),
  );
  const checked = harness.report(PRESET, denseInput, extremeSource);
  assert.equal(checked.ok, false);
  assert.deepEqual(
    checked.issues.filter(propEq("reason", "invalid-input")),
    [],
  );
});

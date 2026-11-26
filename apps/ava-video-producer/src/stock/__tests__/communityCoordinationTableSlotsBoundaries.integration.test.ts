/** Community Coordination Table face, corner, clearance, and occlusion. */

import assert from "node:assert/strict";
import test from "node:test";
import {
  CHANGED_INPUT,
  DEFAULT_INPUT,
  DENSE_INPUT,
} from "../presets/CommunityCoordinationTable/CommunityCoordinationTable.fixtures";
import { CommunityMaterialComputeContactFixtures as harness } from "./CommunityMaterialComputeContactFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextFitReport,
} from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/CommunityCoordinationTable/CommunityCoordinationTable.schema";

const PRESET = "community-coordination-table";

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
  const slot = harness.slots(PRESET, input, source).find((candidate) => {
    return candidate.slotId === slotId;
  });
  assert.ok(slot?.availableBounds, slotId);
  return slot.availableBounds;
}

function _patchCornerScale(cornerScale: number): VideoThemeSource {
  return harness.patchTheme({
    font: "inter",
    patch: {
      other: {
        video: {
          atomic: { multiplier: { corner: cornerScale } },
          semantic: { corner: { scale: "$atomic.multiplier.corner" } },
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
            corner: { scale: "$atomic.multiplier.extreme" },
            stroke: {
              default: "$atomic.strokeWidth.extreme",
              emphasis: "$atomic.strokeWidth.extreme",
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

test("community-coordination-table admits Figtree Studio and rejects Inter on the place-name card boundary", () => {
  const boundaryInput: Input = {
    ...DEFAULT_INPUT,
    places: [
      { ...DEFAULT_INPUT.places[0], label: "W".repeat(24) },
      ...DEFAULT_INPUT.places.slice(1),
    ],
  };
  const figtree = harness.patchDataText({
    font: "figtreeStudio",
    lineHeight: 3.2,
  });
  const inter = harness.patchDataText({ font: "inter", lineHeight: 3.2 });
  assert.equal(harness.report(PRESET, boundaryInput, figtree).ok, true);
  const failed = harness.report(PRESET, boundaryInput, inter);
  assert.equal(failed.ok, false);
  assert.ok(_hasIssue(failed, "places.0.label", "height-overflow"));
});

test("community-coordination-table enforces obstacle-free vertical text clearance between team name and service", () => {
  const tallInter = harness.patchDataText({ font: "inter", lineHeight: 3.5 });
  const controlInput: Input = {
    ...DEFAULT_INPUT,
    teams: [
      { ...DEFAULT_INPUT.teams[0], label: "Team A" },
      ...DEFAULT_INPUT.teams.slice(1),
    ],
  };
  const collidingInput: Input = {
    ...DEFAULT_INPUT,
    teams: [
      { ...DEFAULT_INPUT.teams[0], label: "W".repeat(24) },
      ...DEFAULT_INPUT.teams.slice(1),
    ],
  };
  assert.equal(harness.report(PRESET, controlInput, tallInter).ok, true);
  const failed = harness.report(PRESET, collidingInput, tallInter);
  assert.equal(failed.ok, false);
  assert.ok(
    _hasIssue(failed, "teams.0.label", "height-overflow") &&
      _hasIssue(failed, "teams.0.serviceLabel", "height-overflow"),
    JSON.stringify(failed.issues),
  );
});

test("community-coordination-table keeps symmetric transitive clearance across a whitespace service label on the same theme", () => {
  const source = harness.patchDataText({
    font: "inter",
    lineHeight: 8.5,
    letterSpacing: 0.25,
  });
  const controlInput: Input = {
    ...DEFAULT_INPUT,
    teams: [
      { ...DEFAULT_INPUT.teams[0], label: "Team A", serviceLabel: " " },
      ...DEFAULT_INPUT.teams.slice(1),
    ],
  };
  const collidingInput: Input = {
    ...controlInput,
    teams: [
      { ...controlInput.teams[0], label: "W".repeat(24) },
      ...controlInput.teams.slice(1),
    ],
  };
  assert.equal(harness.report(PRESET, controlInput, source).ok, true);
  const failed = harness.report(PRESET, collidingInput, source);
  assert.equal(failed.ok, false);
  assert.ok(
    _hasIssue(failed, "teams.0.label", "height-overflow") &&
      _hasIssue(failed, "teams.1.label", "height-overflow"),
    JSON.stringify(failed.issues),
  );
});

test("community-coordination-table tightens request card bounds additively with rounded corners", () => {
  const wideRequest: Input = {
    ...DEFAULT_INPUT,
    places: [
      { ...DEFAULT_INPUT.places[0], requestLabel: "W".repeat(24) },
      ...DEFAULT_INPUT.places.slice(1),
    ],
  };
  const sharpBounds = _getBounds(
    wideRequest,
    _patchCornerScale(0),
    "places.0.requestLabel",
  );
  const roundedBounds = _getBounds(
    wideRequest,
    _patchCornerScale(3),
    "places.0.requestLabel",
  );
  assert.ok(
    roundedBounds.x > sharpBounds.x &&
      roundedBounds.x + roundedBounds.width < sharpBounds.x + sharpBounds.width,
    JSON.stringify({ sharpBounds, roundedBounds }),
  );
});

test("community-coordination-table detects foreground token occlusion during marker lift and travel", () => {
  const source = harness.theme("figtreeStudio");
  assert.equal(harness.report(PRESET, DEFAULT_INPUT, source).ok, true);
  const denseReport = harness.report(PRESET, DENSE_INPUT, source);
  assert.equal(denseReport.ok, false);
  assert.ok(
    denseReport.issues.some((issue) => {
      return issue.slotId === "teams.1.ordinal";
    }),
    JSON.stringify(denseReport.issues),
  );
  const changedReport = harness.report(PRESET, CHANGED_INPUT, source);
  assert.equal(changedReport.ok, false);
  assert.ok(
    changedReport.issues.some((issue) => {
      return issue.slotId === "teams.0.ordinal";
    }),
    JSON.stringify(changedReport.issues),
  );
});

test("community-coordination-table clamps extreme post-clearance bounds without emitting invalid-input", () => {
  const extremeSource = _patchExtremeTheme();
  const slots = harness.slots(PRESET, DENSE_INPUT, extremeSource);
  assert.ok(
    slots.every((slot) => {
      return (
        slot.availableBounds === undefined ||
        (slot.availableBounds.width >= 0.01 &&
          slot.availableBounds.height >= 0.01)
      );
    }),
  );
  const checked = harness.report(PRESET, DENSE_INPUT, extremeSource);
  assert.equal(checked.ok, false);
  assert.deepEqual(
    checked.issues.filter((issue) => {
      return issue.reason === "invalid-input";
    }),
    [],
  );
});

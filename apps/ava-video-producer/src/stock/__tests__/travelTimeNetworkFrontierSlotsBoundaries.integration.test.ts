/** Travel Time Network Frontier face, marker, stroke, and clearance bounds. */

import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { SurveillanceTravelVaccinationReunionFixtures as fixtures } from "./SurveillanceTravelVaccinationReunionFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextFitReport,
} from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/TravelTimeNetworkFrontier/TravelTimeNetworkFrontier.schema";

const preset = "travel-time-network-frontier";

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
              default: "$atomic.strokeWidth.extreme",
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

test("travel frontier admits JetBrains Mono and rejects Inter on the ledger label face boundary", () => {
  const base = stockContracts[preset].defaultInput;
  const boundaryInput: Input = {
    ...base,
    nodes: [
      { ...base.nodes[0], label: "WWWWWW WWWWWW WW" },
      ...base.nodes.slice(1),
    ],
  };
  const monoSource = fixtures.patchDataText({
    font: "jetbrainsMono",
    lineHeight: 1.8,
    weight: 700,
    letterSpacing: 0.4,
  });
  const interSource = fixtures.patchDataText({
    font: "inter",
    lineHeight: 1.8,
    weight: 700,
    letterSpacing: 0.4,
  });
  assert.equal(fixtures.report(preset, boundaryInput, monoSource).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, boundaryInput, monoSource, 150);
  });
  const interReport = fixtures.report(preset, boundaryInput, interSource);
  assert.equal(interReport.ok, false);
  assert.ok(
    _hasIssue(interReport, "nodes.0.label", "height-overflow"),
    JSON.stringify(interReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, boundaryInput, interSource, 150);
  }, /nodes\.0\.label/);
});

test("travel frontier tightens destination marker interior bounds against scaled circle stroke", () => {
  const input = stockContracts[preset].defaultInput;
  const baseBounds = _getBounds(input, _patchStrokeScale(1), "nodes.0.marker");
  const heavyBounds = _getBounds(input, _patchStrokeScale(3), "nodes.0.marker");
  assert.ok(
    heavyBounds.height < baseBounds.height &&
      Math.abs(heavyBounds.height - 14) < 1e-6,
    `expected heavy marker inner height 14, got ${heavyBounds.height}`,
  );
  const overflowingReport = fixtures.report(
    preset,
    input,
    _patchStrokeScale(6),
  );
  assert.equal(overflowingReport.ok, false);
  assert.ok(
    _hasIssue(overflowingReport, "nodes.0.marker", "height-overflow"),
    JSON.stringify(overflowingReport.issues),
  );
});

test("travel frontier enforces obstacle-free vertical clearance between adjacent ledger labels", () => {
  const base = stockContracts[preset].defaultInput;
  const stackedInput: Input = {
    ...base,
    nodes: [
      { ...base.nodes[0], label: "WWWWWW WWWWWW WW" },
      ...base.nodes.slice(1),
    ],
  };
  const compact = fixtures.patchDataText({
    font: "inter",
    lineHeight: 1.5,
    weight: 700,
    letterSpacing: 0.4,
  });
  const tall = fixtures.patchDataText({
    font: "inter",
    lineHeight: 1.8,
    weight: 700,
    letterSpacing: 0.4,
  });
  assert.equal(fixtures.report(preset, stackedInput, compact).ok, true);
  const tallReport = fixtures.report(preset, stackedInput, tall);
  assert.equal(tallReport.ok, false);
  assert.ok(
    _hasIssue(tallReport, "nodes.0.label", "height-overflow") &&
      _hasIssue(tallReport, "nodes.1.label", "height-overflow"),
    JSON.stringify(tallReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, stackedInput, tall, 150);
  }, /nodes\.0\.label|nodes\.1\.label/);
});

test("travel frontier clamps extreme post-clearance bounds without emitting invalid-input", () => {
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
      report.issues.filter((issue) => {
        return issue.reason === "invalid-input";
      }),
      [],
    );
  });
});

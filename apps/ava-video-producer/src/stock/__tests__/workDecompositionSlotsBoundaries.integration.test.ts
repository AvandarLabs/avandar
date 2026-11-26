/** Work Decomposition face, bracket, leader, effort, and stroke bounds. */
import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { SealedFoundationUncertaintyWorkFixtures as fixtures } from "./SealedFoundationUncertaintyWorkFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextFitReport,
} from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/WorkDecomposition/WorkDecomposition.schema";

const preset = "work-decomposition";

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

function _patchHeavyPieceStroke(): VideoThemeSource {
  return fixtures.patchTheme({
    font: "inter",
    patch: {
      other: {
        video: {
          atomic: {
            strokeWidth: { heavyPiece: 12 },
            multiplier: { triple: 3 },
          },
          semantic: {
            stroke: {
              default: "$atomic.strokeWidth.heavyPiece",
              scale: "$atomic.multiplier.triple",
            },
          },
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

test("work decomposition admits JetBrains Mono and rejects Inter on the grouping-label face boundary", () => {
  const base = stockContracts[preset].defaultInput;
  const boundaryInput: Input = {
    ...base,
    groupingLabel: `${"W".repeat(25)}g`,
  };
  const monoSource = fixtures.patchDataText({
    font: "jetbrainsMono",
    lineHeight: 2.2,
    weight: 700,
    letterSpacing: 0.4,
  });
  const interSource = fixtures.patchDataText({
    font: "inter",
    lineHeight: 2.2,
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
    _hasIssue(interReport, "groupingLabel", "height-overflow") &&
      _hasIssue(interReport, "workItems.0.label", "height-overflow"),
    JSON.stringify(interReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, boundaryInput, interSource, 150);
  }, /groupingLabel|workItems\.0\.label/);
});

test("work decomposition tightens parent, piece, and unit bounds against brackets, leaders, effort, and scaled piece stroke", () => {
  const denseInput = stockContracts[preset].fixtures[2].input;
  const noEffortInput: Input = { ...denseInput, showEffortValues: false };
  const baseSource = fixtures.theme("inter");
  const heavySource = _patchHeavyPieceStroke();

  assert.equal(fixtures.report(preset, denseInput, baseSource).ok, true);
  assert.equal(fixtures.report(preset, denseInput, heavySource).ok, true);

  const parentBounds = _getBounds(denseInput, baseSource, "parentLabel");
  assert.ok(
    Math.abs(parentBounds.y + parentBounds.height - 205.5) < 1e-6,
    `expected parentLabel bottom at top bracket 205.5, got ${parentBounds.y + parentBounds.height}`,
  );

  const pieceBounds = _getBounds(denseInput, baseSource, "workItems.0.label");
  assert.ok(
    Math.abs(pieceBounds.x - 646) < 1e-6,
    `expected piece label left at leader tail 646, got ${pieceBounds.x}`,
  );

  const unitWithEffort = _getBounds(denseInput, baseSource, "unitLabel");
  const unitWithoutEffort = _getBounds(noEffortInput, baseSource, "unitLabel");
  assert.ok(
    unitWithEffort.x > 110 && unitWithoutEffort.x === 0,
    `expected totalEffort clearance on unitLabel (${unitWithoutEffort.x} -> ${unitWithEffort.x})`,
  );

  const unitHeavy = _getBounds(denseInput, heavySource, "unitLabel");
  assert.ok(
    Math.abs(unitWithEffort.y - 524.5) < 1e-6 &&
      Math.abs(unitHeavy.y - 526) < 1e-6,
    `expected unitLabel top 524.5 -> 526 under heavy piece stroke, got ${unitWithEffort.y} -> ${unitHeavy.y}`,
  );
});

test("work decomposition clamps extreme post-clearance bounds without emitting invalid-input", () => {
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
  assert.ok(
    _hasIssue(report, "workItems.0.label", "height-overflow"),
    JSON.stringify(report.issues),
  );
  assert.deepEqual(
    report.issues.filter((issue) => {
      return issue.reason === "invalid-input";
    }),
    [],
  );
});

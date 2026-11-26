/** Shared Foundation face, card-row clearance, and scaled-stroke bounds. */
import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { SealedFoundationUncertaintyWorkFixtures as fixtures } from "./SealedFoundationUncertaintyWorkFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextFitReport,
} from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/SharedFoundation/SharedFoundation.schema";

const preset = "shared-foundation";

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

function _patchCardCollisionTheme(): VideoThemeSource {
  return fixtures.patchTheme({
    font: "inter",
    lineHeight: 2.4,
    patch: {
      lineHeights: { selected: "2.4" },
      other: {
        video: {
          atomic: {
            letterSpacing: { selected: 0.4 },
            strokeWidth: { text: 6 },
          },
          semantic: {
            text: {
              graphic: {
                data: {
                  family: "$atomic.fontFamily.selected",
                  size: "$fontSizes.3xs",
                  weight: "$atomic.fontWeight.bold",
                  lineHeight: "$lineHeights.selected",
                  letterSpacing: "$atomic.letterSpacing.selected",
                  stroke: "$atomic.strokeWidth.text",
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

test("shared foundation admits JetBrains Mono and rejects Inter on the shared principle ground boundary", () => {
  const base = stockContracts[preset].defaultInput;
  const boundaryInput: Input = {
    ...base,
    sharedPrinciple: `${"W".repeat(54)}g`,
  };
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
  assert.ok(
    _hasIssue(interReport, "sharedPrinciple", "height-overflow"),
    JSON.stringify(interReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, boundaryInput, interSource, 150);
  }, /sharedPrinciple/);
});

test("shared foundation enforces vertical clearance between approach label and distinction", () => {
  const base = stockContracts[preset].defaultInput;
  const stackedInput: Input = {
    ...base,
    sharedPrinciple: "Short shared base",
    approaches: [
      { id: "written", label: `${"W".repeat(20)}g`, distinction: "Short" },
      { id: "drawn", label: "Drawn", distinction: "Simple" },
    ],
  };
  const compactSource = fixtures.patchDataText({
    font: "inter",
    lineHeight: 1.4,
    weight: 700,
    letterSpacing: 0.4,
  });
  const tallSource = _patchCardCollisionTheme();

  const passReport = fixtures.report(preset, stackedInput, compactSource);
  assert.equal(passReport.ok, true, JSON.stringify(passReport.issues));
  const failReport = fixtures.report(preset, stackedInput, tallSource);
  assert.equal(failReport.ok, false);
  assert.ok(
    _hasIssue(failReport, "approaches.0.label", "height-overflow") &&
      _hasIssue(failReport, "approaches.0.distinction", "height-overflow"),
    JSON.stringify(failReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, stackedInput, tallSource, 150);
  }, /approaches\.0\.(label|distinction)/);
});

test("shared foundation tightens connector, card, and principle bounds against scaled stroke", () => {
  const input = stockContracts[preset].defaultInput;
  const baseSource = _patchStrokeScale(1);
  const heavySource = _patchStrokeScale(3);

  const connectorBase = _getBounds(input, baseSource, "openingConnector");
  const connectorHeavy = _getBounds(input, heavySource, "openingConnector");
  assert.ok(
    Math.abs(connectorBase.y + connectorBase.height - 139) < 1e-6 &&
      Math.abs(connectorHeavy.y + connectorHeavy.height - 137) < 1e-6,
    `expected lifted approach top 139 -> 137, got ${connectorBase.y + connectorBase.height} -> ${connectorHeavy.y + connectorHeavy.height}`,
  );

  const cardBase = _getBounds(input, baseSource, "approaches.0.label");
  const cardHeavy = _getBounds(input, heavySource, "approaches.0.label");
  assert.ok(
    Math.abs(cardBase.x - 81) < 1e-6 && Math.abs(cardHeavy.x - 83) < 1e-6,
    `expected approach inner left 81 -> 83, got ${cardBase.x} -> ${cardHeavy.x}`,
  );

  const principleBase = _getBounds(input, baseSource, "sharedPrinciple");
  const principleHeavy = _getBounds(input, heavySource, "sharedPrinciple");
  assert.ok(
    Math.abs(principleBase.y + principleBase.height - 548.5) < 1e-6 &&
      Math.abs(principleHeavy.y + principleHeavy.height - 545.5) < 1e-6,
    `expected ground line top 548.5 -> 545.5, got ${principleBase.y + principleBase.height} -> ${principleHeavy.y + principleHeavy.height}`,
  );
});

test("shared foundation clamps extreme post-clearance bounds without emitting invalid-input", () => {
  const base = stockContracts[preset].defaultInput;
  const wrappedLabel = `${"W".repeat(11)} ${"W".repeat(11)}`;
  const wrappedTrait = `${"W".repeat(17)} ${"W".repeat(17)}`;
  const wrappedInput: Input = {
    ...base,
    approaches: [
      { id: "left", label: wrappedLabel, distinction: wrappedTrait },
      { id: "right", label: wrappedLabel, distinction: wrappedTrait },
    ],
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
  assert.ok(
    _hasIssue(report, "approaches.0.label", "height-overflow") &&
      _hasIssue(report, "approaches.1.label", "height-overflow"),
    JSON.stringify(report.issues),
  );
  assert.deepEqual(
    report.issues.filter((issue) => {
      return issue.reason === "invalid-input";
    }),
    [],
  );
});

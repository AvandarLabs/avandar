/** Fictional Conflict Globe face, globe, leader, and clearance bounds. */

import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import { stockContracts } from "../registry/stockContracts";
import { ContourDoseObservationGlobeFixtures as fixtures } from "./ContourDoseObservationGlobeFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextFitReport,
} from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/FictionalConflictGlobe/FictionalConflictGlobe.schema";

const preset = "fictional-conflict-globe";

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

test("fictional conflict globe admits JetBrains Mono and rejects Inter on the same globe-top caption boundary", () => {
  const base = stockContracts[preset].defaultInput;
  const boundaryInput: Input = {
    ...base,
    scenarioCaption: "W".repeat(52),
  };
  const monoSource = fixtures.patchDataText({
    font: "jetbrainsMono",
    lineHeight: 2.9,
    weight: 700,
  });
  const interSource = fixtures.patchDataText({
    font: "inter",
    lineHeight: 2.9,
    weight: 700,
  });
  assert.equal(fixtures.report(preset, boundaryInput, monoSource).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, boundaryInput, monoSource, 150);
  });
  const interReport = fixtures.report(preset, boundaryInput, interSource);
  assert.equal(interReport.ok, false);
  assert.ok(
    _hasIssue(interReport, "scenarioCaption", "height-overflow"),
    JSON.stringify(interReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, boundaryInput, interSource, 150);
  }, /scenarioCaption/);
});

test("fictional conflict globe tightens bounds against scaled globe stroke and incident leaders", () => {
  const input: Input = {
    ...stockContracts[preset].defaultInput,
    scenarioCaption: "Fictional conflict overview spanning the globe crown",
  };
  const baseSource = _patchStrokeScale(1);
  const heavySource = _patchStrokeScale(3);
  const baseCaption = _getBounds(input, baseSource, "scenarioCaption");
  const heavyCaption = _getBounds(input, heavySource, "scenarioCaption");
  assert.ok(
    heavyCaption.y + heavyCaption.height < baseCaption.y + baseCaption.height &&
      Math.abs(heavyCaption.y + heavyCaption.height - 88.95) < 1e-6,
    `expected heavy globe top 88.95, got ${heavyCaption.y + heavyCaption.height}`,
  );
  const indexBounds = _getBounds(input, baseSource, "incidents.0.index");
  assert.ok(
    Math.abs(indexBounds.x - 608) < 1e-6,
    `expected leader endpoint 608, got ${indexBounds.x}`,
  );
});

test("fictional conflict globe enforces same-theme transitive clearance across empty incident labels", () => {
  const base = stockContracts[preset].defaultInput;
  const theme = fixtures.patchDataText({
    font: "inter",
    lineHeight: 7.5,
    weight: 700,
    letterSpacing: 0.25,
  });
  const controlInput: Input = {
    ...base,
    incidents: [
      { ...base.incidents[0], label: "Incident A" },
      { ...base.incidents[1], label: "" },
      { ...base.incidents[2], label: "Incident C" },
    ],
  };
  const collidingInput: Input = {
    ...controlInput,
    incidents: [
      {
        ...base.incidents[0],
        label: `${"W".repeat(9)} ${"W".repeat(9)} ${"W".repeat(8)}`,
      },
      ...controlInput.incidents.slice(1),
    ],
  };
  assert.equal(fixtures.report(preset, controlInput, theme).ok, true);
  const failReport = fixtures.report(preset, collidingInput, theme);
  assert.equal(failReport.ok, false);
  assert.ok(
    _hasIssue(failReport, "incidents.0.label", "height-overflow") &&
      _hasIssue(failReport, "incidents.2.label", "height-overflow"),
    JSON.stringify(failReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, collidingInput, theme, 150);
  }, /incidents\.[02]\.label/);
});

test("fictional conflict globe clamps extreme post-clearance bounds without emitting invalid-input", () => {
  const base = stockContracts[preset].defaultInput;
  const wrappedInput: Input = {
    ...base,
    scenarioCaption: "W".repeat(52),
    incidents: base.incidents.map((incident) => {
      return {
        ...incident,
        label: `${"W".repeat(9)} ${"W".repeat(9)} ${"W".repeat(8)}`,
      };
    }),
  };
  const extremeSource = _patchExtremeOverflowTheme();
  [wrappedInput, stockContracts[preset].fixtures[2].input].forEach((input) => {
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

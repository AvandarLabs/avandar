/** Population Normalized Map face, lifted polygon, stroke, and text bounds. */

import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import { stockContracts } from "../registry/stockContracts";
import { ParcelPopulationConversationWorksFixtures as fixtures } from "./ParcelPopulationConversationWorksFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextFitReport,
} from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/PopulationNormalizedMap/PopulationNormalizedMap.schema";

const preset = "population-normalized-map";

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

function _patchHeavyOutlineStroke(): VideoThemeSource {
  return fixtures.patchTheme({
    font: "inter",
    patch: {
      other: {
        video: {
          atomic: {
            strokeWidth: { selected: 6 },
            multiplier: { selected: 3 },
          },
          semantic: {
            stroke: {
              outline: "$atomic.strokeWidth.selected",
              scale: "$atomic.multiplier.selected",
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

test("population normalized map admits JetBrains Mono and rejects Inter on the same zone label boundary", () => {
  const base = stockContracts[preset].defaultInput;
  const boundaryInput: Input = {
    ...base,
    zones: [
      { ...base.zones[0], label: "W".repeat(24) },
      ...base.zones.slice(1),
    ],
  };
  const monoSource = fixtures.patchDataText({
    font: "jetbrainsMono",
    weight: 700,
    letterSpacing: 0.25,
  });
  const interSource = fixtures.patchDataText({
    font: "inter",
    weight: 700,
    letterSpacing: 0.25,
  });
  assert.equal(fixtures.report(preset, boundaryInput, monoSource).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, boundaryInput, monoSource, 150);
  });
  const interReport = fixtures.report(preset, boundaryInput, interSource);
  assert.equal(interReport.ok, false);
  assert.ok(
    _hasIssue(interReport, "zones.0.label", "line-overflow"),
    JSON.stringify(interReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, boundaryInput, interSource, 150);
  }, /zones\.0\.label/);
});

test("population normalized map detects lifted polygon stroke collision on rateBase.normalized", () => {
  const dense = stockContracts[preset].fixtures[2].input;
  const lowerPolygons: Input = {
    ...dense,
    zones: dense.zones.map((zone) => {
      return {
        ...zone,
        polygon: zone.polygon.map(([x, y]): [number, number] => {
          return [x, y === 0 ? 15 : y];
        }),
      };
    }),
  };
  const heavySource = _patchHeavyOutlineStroke();
  assert.equal(fixtures.report(preset, lowerPolygons, heavySource).ok, true);
  const topReport = fixtures.report(preset, dense, heavySource);
  assert.equal(topReport.ok, false);
  assert.ok(
    _hasIssue(topReport, "rateBase.normalized", "height-overflow"),
    JSON.stringify(topReport.issues),
  );
  const bounds = _getBounds(dense, heavySource, "rateBase.normalized");
  assert.ok(Math.abs(bounds.y + bounds.height - 139) < 1e-6);
});

test("population normalized map enforces obstacle-free vertical clearance between copy.per and rateBase", () => {
  const base = stockContracts[preset].defaultInput;
  const stackedInput: Input = {
    ...base,
    copy: {
      ...base.copy,
      per: `${"W".repeat(12)} ${"W".repeat(12)} ${"W".repeat(12)}`,
    },
  };
  const compact = fixtures.patchDataText({
    font: "inter",
    lineHeight: 2.0,
    weight: 700,
  });
  const tall = fixtures.patchDataText({
    font: "inter",
    lineHeight: 2.5,
    weight: 700,
  });
  assert.equal(fixtures.report(preset, stackedInput, compact).ok, true);
  const tallReport = fixtures.report(preset, stackedInput, tall);
  assert.equal(tallReport.ok, false);
  assert.ok(
    _hasIssue(tallReport, "copy.per", "height-overflow") &&
      _hasIssue(tallReport, "rateBase", "height-overflow"),
    JSON.stringify(tallReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, stackedInput, tall, 150);
  }, /copy\.per|rateBase/);
});

test("population normalized map enforces transitive clearance across a whitespace copy.legend peer", () => {
  const base = stockContracts[preset].defaultInput;
  const sameTheme = fixtures.patchDataText({
    font: "inter",
    lineHeight: 4.1,
    weight: 700,
    letterSpacing: 0.35,
  });
  const control: Input = {
    ...base,
    periodLabel: "Q1",
    copy: {
      context: "Map",
      countLegend: " ",
      normalizedLegend: " ",
      records: "Rec",
      population: "Pop",
      per: "Per",
    },
    zones: base.zones.map((zone) => {
      return { ...zone, label: "Z" };
    }),
  };
  const colliding: Input = {
    ...control,
    copy: {
      ...control.copy,
      context: `${"W".repeat(19)} ${"W".repeat(19)}`,
    },
  };
  assert.equal(fixtures.report(preset, control, sameTheme).ok, true);
  const failReport = fixtures.report(preset, colliding, sameTheme);
  assert.equal(failReport.ok, false);
  assert.ok(
    _hasIssue(failReport, "copy.context", "height-overflow") &&
      _hasIssue(failReport, "colorDomains.range", "height-overflow"),
    JSON.stringify(failReport.issues),
  );
});

test("population normalized map clamps extreme post-clearance bounds without emitting invalid-input", () => {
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

/** Cluster Epicurve Link circle-chord, text-clearance, and extreme bounds. */

import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { ChosenClassroomClusterColdChainFixtures as fixtures } from "./ChosenClassroomClusterColdChainFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/ClusterEpicurveLink/ClusterEpicurveLink.schema";

const preset = "cluster-epicurve-link";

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
              hairline: "$atomic.strokeWidth.extreme",
              default: "$atomic.strokeWidth.extreme",
              emphasis: "$atomic.strokeWidth.extreme",
              scale: "$atomic.multiplier.extreme",
            },
            corner: { scale: "$atomic.multiplier.extreme" },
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

test("cluster epicurve link enforces lifted-circle dual-axis inner chord on two-digit mono numerals", () => {
  const denseBase = stockContracts[preset].fixtures[2].input;
  const twoDigitLiftedInput: Input = {
    ...denseBase,
    investigationCaseIds: ["0", "11"],
  };
  const figtree = fixtures.theme("figtreeStudio");
  const inter = fixtures.theme("inter");
  const mono = fixtures.theme("jetbrainsMono");

  assert.equal(fixtures.report(preset, twoDigitLiftedInput, figtree).ok, true);
  assert.equal(fixtures.report(preset, twoDigitLiftedInput, inter).ok, true);

  const monoReport = fixtures.report(preset, twoDigitLiftedInput, mono);
  assert.equal(monoReport.ok, false);
  assert.ok(
    _hasIssue(monoReport, "cases.11.lifted", "word-overflow"),
    JSON.stringify(monoReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, twoDigitLiftedInput, mono, 60);
  }, /cases\.11\.lifted/);

  assert.equal(fixtures.report(preset, denseBase, mono).ok, true);
});

test("cluster epicurve link enforces obstacle-free vertical clearance between footer heading and count", () => {
  const base = stockContracts[preset].defaultInput;
  const wrappedFooterInput: Input = {
    ...base,
    copy: {
      ...base.copy,
      selected: "WWWWWWWWWW WWWWWWWWWW WWWWWWWWWW WWWWWWWWWgg",
    },
  };
  const passingSource = fixtures.patchDataText({
    font: "inter",
    weight: 700,
    lineHeight: 1.5,
    letterSpacing: 0.25,
  });
  const collidingSource = fixtures.patchDataText({
    font: "inter",
    weight: 700,
    lineHeight: 2,
    letterSpacing: 0.25,
  });

  const passReport = fixtures.report(preset, wrappedFooterInput, passingSource);
  assert.equal(passReport.ok, true, JSON.stringify(passReport.issues));
  assert.doesNotThrow(() => {
    return fixtures.render(preset, wrappedFooterInput, passingSource, 150);
  });

  const failReport = fixtures.report(
    preset,
    wrappedFooterInput,
    collidingSource,
  );
  assert.equal(failReport.ok, false);
  assert.ok(
    _hasIssue(failReport, "copy.selected", "height-overflow") &&
      _hasIssue(failReport, "counts.selected", "height-overflow"),
    JSON.stringify(failReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, wrappedFooterInput, collidingSource, 150);
  }, /copy\.selected|counts\.selected/);
});

test("cluster epicurve link keeps clearance across a whitespace case label on the same theme", () => {
  const base = stockContracts[preset].defaultInput;
  const source = fixtures.patchDataText({
    font: "inter",
    weight: 700,
    lineHeight: 2.8,
    letterSpacing: 0.15,
  });
  const passingInput: Input = {
    ...base,
    cases: base.cases.map((record, index) => {
      return index === 0 ? { ...record, label: " " } : record;
    }),
    copy: { ...base.copy, unknown: "Unknown" },
  };
  const collidingInput: Input = {
    ...passingInput,
    copy: {
      ...base.copy,
      unknown: "WWWWWWWWWW WWWWWWWWWW WWWWWWWWWW WWWWWWWWWgg",
    },
  };

  assert.equal(fixtures.report(preset, passingInput, source).ok, true);
  const failReport = fixtures.report(preset, collidingInput, source);
  assert.equal(failReport.ok, false);
  assert.ok(
    _hasIssue(failReport, "copy.unknown", "height-overflow"),
    JSON.stringify(failReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, collidingInput, source, 150);
  }, /copy\.unknown/);
});

test("cluster epicurve link clamps extreme post-clearance bounds without emitting invalid-input", () => {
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

function _createStackedHeaderInput(hasCollision: boolean): Input {
  const denseBase = stockContracts[preset].fixtures[2].input;
  const stackedCases = denseBase.cases.map((record, index) => {
    return {
      ...record,
      label: `C${index}`,
      x: 50,
      y: 0,
      onsetBinId: denseBase.timeBins[0].id,
    };
  });
  return {
    ...denseBase,
    cases: stackedCases,
    investigationCaseIds: [stackedCases[11].id],
    copy: {
      ...denseBase.copy,
      map: hasCollision ? "WWWWWWW WWWWWWW WWWWWWW WWWWWWW WWWWWWW ggg" : "Map",
      curve: hasCollision
        ? "WWWWWWW WWWWWWW WWWWWWW WWWWWWW WWWWWWW ggg"
        : "Curve",
    },
  };
}

test("cluster epicurve link catches lifted-case collision against map and curve headers on a 12-case stack", () => {
  const passingInput = _createStackedHeaderInput(false);
  const collidingInput = _createStackedHeaderInput(true);
  const source = fixtures.patchDataText({
    font: "inter",
    weight: 700,
    lineHeight: 1.8,
    letterSpacing: 0.3,
  });

  const passReport = fixtures.report(preset, passingInput, source);
  assert.equal(passReport.ok, true, JSON.stringify(passReport.issues));
  assert.doesNotThrow(() => {
    return fixtures.render(preset, passingInput, source, 55);
  });

  const failReport = fixtures.report(preset, collidingInput, source);
  assert.equal(failReport.ok, false);
  assert.ok(
    _hasIssue(failReport, "copy.map", "height-overflow") &&
      _hasIssue(failReport, "copy.curve", "height-overflow"),
    JSON.stringify(failReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, collidingInput, source, 55);
  }, /copy\.(map|curve)/);
});

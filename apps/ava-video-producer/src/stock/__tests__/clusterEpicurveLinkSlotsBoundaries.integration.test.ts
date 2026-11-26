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

test("cluster epicurve link enforces lifted-circle inner chord on two-digit mono numerals", () => {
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
      selected: "WWWWWWWWWWWWW WWWWWWWWWWWWW WWWWWWWWWWWWW g",
    },
  };
  const passingSource = fixtures.theme("figtreeStudio", 1.5);
  const collidingSource = fixtures.theme("figtreeStudio", 1.8);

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

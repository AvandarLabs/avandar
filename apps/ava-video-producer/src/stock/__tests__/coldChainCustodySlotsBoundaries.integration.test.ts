/** Cold Chain Custody ribbon, glyph, text-clearance, and extreme bounds. */

import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { ChosenClassroomClusterColdChainFixtures as fixtures } from "./ChosenClassroomClusterColdChainFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/ColdChainCustody/ColdChainCustody.schema";

const preset = "cold-chain-custody";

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

test("cold chain custody catches moving identity ribbon crossing the lane track in Inter while admitting Figtree", () => {
  const base = stockContracts[preset].defaultInput;
  const wideRibbonInput: Input = {
    ...base,
    crates: [
      { ...base.crates[0], id: "WWWWWWWWWWWWWWWW" },
      ...base.crates.slice(1),
    ],
  };
  const figtree = fixtures.theme("figtreeStudio");
  const inter = fixtures.theme("inter");

  assert.equal(fixtures.report(preset, wideRibbonInput, figtree).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, wideRibbonInput, figtree, 82);
  });

  const interReport = fixtures.report(preset, wideRibbonInput, inter);
  assert.equal(interReport.ok, false);
  assert.ok(
    _hasIssue(interReport, "crates.0.id", "height-overflow"),
    JSON.stringify(interReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, wideRibbonInput, inter, 82);
  }, /crates\.0\.id/);

  const hiddenRibbonInput: Input = {
    ...wideRibbonInput,
    showIdentityRibbon: false,
  };
  assert.equal(fixtures.report(preset, hiddenRibbonInput, inter).ok, true);
});

test("cold chain custody tightens stop labels against the next stop object glyph", () => {
  const base = stockContracts[preset].defaultInput;
  const wideStopInput: Input = {
    ...base,
    stops: [
      { ...base.stops[0], label: "WWWWWWWWWWWWWWWWW" },
      ...base.stops.slice(1),
    ],
  };
  const figtree = fixtures.theme("figtreeStudio");
  const mono = fixtures.theme("jetbrainsMono");

  const figtreeReport = fixtures.report(preset, wideStopInput, figtree);
  assert.equal(figtreeReport.ok, false);
  assert.ok(
    _hasIssue(figtreeReport, "stops.0.label", "height-overflow"),
    JSON.stringify(figtreeReport.issues),
  );
  assert.equal(fixtures.report(preset, wideStopInput, mono).ok, true);
});

test("cold chain custody enforces obstacle-free vertical clearance between stacked container labels", () => {
  const base = stockContracts[preset].defaultInput;
  const wrappedCrateInput: Input = {
    ...base,
    showIdentityRibbon: false,
    crates: [
      { ...base.crates[0], label: "WWWWWW WWWWWW WWWWWg" },
      ...base.crates.slice(1),
    ],
  };
  const passingSource = fixtures.patchDataText({
    font: "inter",
    lineHeight: 1.5,
    letterSpacing: 0.4,
  });
  const collidingSource = fixtures.patchDataText({
    font: "inter",
    lineHeight: 1.75,
    letterSpacing: 0.4,
  });

  const passReport = fixtures.report(preset, wrappedCrateInput, passingSource);
  assert.equal(passReport.ok, true, JSON.stringify(passReport.issues));
  assert.doesNotThrow(() => {
    return fixtures.render(preset, wrappedCrateInput, passingSource, 150);
  });

  const failReport = fixtures.report(
    preset,
    wrappedCrateInput,
    collidingSource,
  );
  assert.equal(failReport.ok, false);
  assert.ok(
    _hasIssue(failReport, "crates.0.label", "height-overflow") &&
      _hasIssue(failReport, "crates.1.label", "height-overflow"),
    JSON.stringify(failReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, wrappedCrateInput, collidingSource, 150);
  }, /crates\.[01]\.label/);
});

test("cold chain custody keeps symmetric transitive clearance across a whitespace container label on the same theme", () => {
  const base = stockContracts[preset].defaultInput;
  const source = fixtures.patchDataText({
    font: "inter",
    weight: 700,
    lineHeight: 4.2,
    letterSpacing: 0.4,
  });
  const passingInput: Input = {
    ...base,
    showIdentityRibbon: false,
    crates: base.crates.map((crate, index) => {
      return index === 1 ? { ...crate, label: " " } : crate;
    }),
  };
  const collidingInput: Input = {
    ...passingInput,
    crates: passingInput.crates.map((crate, index) => {
      return index === 0 ? { ...crate, label: "WWWWWW WWWWWW WWWWgg" } : crate;
    }),
  };

  assert.equal(fixtures.report(preset, passingInput, source).ok, true);
  const failReport = fixtures.report(preset, collidingInput, source);
  assert.equal(failReport.ok, false);
  assert.ok(
    _hasIssue(failReport, "crates.0.label", "height-overflow") &&
      _hasIssue(failReport, "crates.2.label", "height-overflow"),
    JSON.stringify(failReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, collidingInput, source, 150);
  }, /crates\.[02]\.label/);
});

test("cold chain custody clamps extreme post-clearance bounds without emitting invalid-input", () => {
  const input = stockContracts[preset].defaultInput;
  const extremeSource = _patchExtremeOverflowTheme();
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

test("cold chain custody enforces symmetric vertical clearance between stops.0.label and crates.0.label", () => {
  const base = stockContracts[preset].defaultInput;
  const source = fixtures.patchDataText({
    font: "inter",
    weight: 700,
    lineHeight: 2.3,
    letterSpacing: 0.35,
  });
  const passingInput: Input = {
    ...base,
    showIdentityRibbon: false,
    stops: base.stops.map((stop, index) => {
      return index === 0 ? { ...stop, label: "Origin" } : stop;
    }),
  };
  const collidingInput: Input = {
    ...passingInput,
    stops: base.stops.map((stop, index) => {
      return index === 0
        ? { ...stop, label: "WWWWWWW WWWWWWW WWWWWWgg" }
        : stop;
    }),
  };

  assert.equal(fixtures.report(preset, passingInput, source).ok, true);
  const failReport = fixtures.report(preset, collidingInput, source);
  assert.equal(failReport.ok, false);
  assert.ok(
    _hasIssue(failReport, "stops.0.label", "height-overflow") &&
      _hasIssue(failReport, "crates.0.label", "height-overflow"),
    JSON.stringify(failReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, collidingInput, source, 150);
  }, /stops\.0\.label|crates\.0\.label/);
});

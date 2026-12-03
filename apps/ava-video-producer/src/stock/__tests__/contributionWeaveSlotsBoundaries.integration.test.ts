/** Contribution Weave face, loom stroke, end, and clearance bounds. */
import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { PanelJigTableWeaveFixtures as fixtures } from "./PanelJigTableWeaveFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextFitReport,
} from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/ContributionWeave/ContributionWeave.schema";

const preset = "contribution-weave";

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

function _patchEndsOverflowTheme(): VideoThemeSource {
  return fixtures.patchTheme({
    font: "inter",
    lineHeight: 2.4,
    patch: {
      lineHeights: { selected: "2.4" },
      other: {
        video: {
          atomic: {
            letterSpacing: { selected: 0.3 },
            strokeWidth: { text: 6 },
          },
          semantic: {
            text: {
              graphic: {
                data: {
                  family: "$atomic.fontFamily.selected",
                  size: "$fontSizes.3xs",
                  weight: "$atomic.fontWeight.regular",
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

test("contribution weave admits JetBrains Mono and rejects Inter on the same result caption face boundary", () => {
  const base = stockContracts[preset].defaultInput;
  const boundaryInput: Input = {
    ...base,
    copy: {
      ...base.copy,
      result: `${"W".repeat(33)}g`,
    },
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
    _hasIssue(interReport, "copy.result", "height-overflow") &&
      _hasIssue(interReport, "copy.example", "height-overflow"),
    JSON.stringify(interReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, boundaryInput, interSource, 150);
  }, /copy\.result|copy\.example/);
});

test("contribution weave enforces obstacle-free vertical clearance between result and example captions", () => {
  const base = stockContracts[preset].defaultInput;
  const stackedInput: Input = {
    ...base,
    copy: {
      ...base.copy,
      result: `${"W".repeat(33)}g`,
    },
  };
  const compactSource = fixtures.patchDataText({
    font: "inter",
    lineHeight: 1.4,
    weight: 700,
    letterSpacing: 0.4,
  });
  const tallSource = fixtures.patchDataText({
    font: "inter",
    lineHeight: 2.3,
    weight: 700,
    letterSpacing: 0.4,
  });
  const passReport = fixtures.report(preset, stackedInput, compactSource);
  assert.equal(passReport.ok, true, JSON.stringify(passReport.issues));
  const failReport = fixtures.report(preset, stackedInput, tallSource);
  assert.equal(failReport.ok, false);
  assert.ok(
    _hasIssue(failReport, "copy.result", "height-overflow") &&
      _hasIssue(failReport, "copy.example", "height-overflow"),
    JSON.stringify(failReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, stackedInput, tallSource, 150);
  }, /copy\.result|copy\.example/);
});

test("contribution weave tightens warp, weft, and result bounds against contributor ends and scaled loom stroke", () => {
  const withEnds = stockContracts[preset].defaultInput;
  const withoutEnds: Input = { ...withEnds, showContributorEnds: false };
  const baseSource = _patchStrokeScale(1);
  const heavySource = _patchStrokeScale(3);

  assert.equal(fixtures.report(preset, withEnds, baseSource).ok, true);
  assert.equal(fixtures.report(preset, withoutEnds, baseSource).ok, true);
  const warpWithEnds = _getBounds(withEnds, baseSource, "warp.0.label");
  const warpWithoutEnds = _getBounds(withoutEnds, baseSource, "warp.0.label");
  assert.ok(
    Math.abs(warpWithEnds.y + warpWithEnds.height - 150) < 1e-6 &&
      warpWithoutEnds.y + warpWithoutEnds.height > 170,
    "contributor ends cap warp bottom at 150 instead of loom top",
  );

  const weftWithEnds = _getBounds(withEnds, baseSource, "weft.0.label");
  const weftWithoutEnds = _getBounds(withoutEnds, baseSource, "weft.0.label");
  assert.ok(
    Math.abs(weftWithEnds.x + weftWithEnds.width - 300) < 1e-6 &&
      weftWithoutEnds.x + weftWithoutEnds.width > 315,
    "contributor ends cap weft right at 300 instead of loom left",
  );

  const resultBase = _getBounds(withoutEnds, baseSource, "copy.result");
  const resultHeavy = _getBounds(withoutEnds, heavySource, "copy.result");
  assert.ok(
    resultHeavy.y > resultBase.y && Math.abs(resultHeavy.y - 487.5) < 1e-6,
    `expected heavy loom bottom 487.5, got ${resultHeavy.y}`,
  );
});

test("contribution weave rejects tall warp labels when contributor ends are enabled while passing when ends are hidden", () => {
  const withEnds = stockContracts[preset].defaultInput;
  const tallWarp = [
    { ...withEnds.warp[0], label: "WWWWWWWW WWWWWWWW WWWWWg" },
    ...withEnds.warp.slice(1),
  ];
  const overflowTheme = _patchEndsOverflowTheme();
  const clearInput: Input = {
    ...withEnds,
    showContributorEnds: false,
    warp: tallWarp,
  };
  const clearReport = fixtures.report(preset, clearInput, overflowTheme);
  assert.equal(clearReport.ok, true, JSON.stringify(clearReport.issues));
  assert.doesNotThrow(() => {
    return fixtures.render(preset, clearInput, overflowTheme, 150);
  });
  const blockedInput: Input = { ...withEnds, warp: tallWarp };
  const blockedReport = fixtures.report(preset, blockedInput, overflowTheme);
  assert.equal(blockedReport.ok, false);
  assert.ok(
    _hasIssue(blockedReport, "warp.0.label", "height-overflow"),
    JSON.stringify(blockedReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, blockedInput, overflowTheme, 150);
  }, /warp\.0\.label/);
});

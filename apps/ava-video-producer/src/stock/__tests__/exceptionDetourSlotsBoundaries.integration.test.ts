/** Exception Detour face, Bezier curve, card corner, and bracket bounds. */
import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { CustodyDashboardApertureDetourFixtures as fixtures } from "./CustodyDashboardApertureDetourFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextFitReport,
} from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/ExceptionDetour/ExceptionDetour.schema";

const preset = "exception-detour";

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
  const slot = fixtures.slots(preset, input, source).find((candidate) => {
    return candidate.slotId === slotId;
  });
  assert.ok(slot?.availableBounds, slotId);
  return slot.availableBounds;
}

function _patchStrokeAndCorner(
  strokeScale: number,
  cornerScale: number,
): VideoThemeSource {
  return fixtures.patchTheme({
    font: "inter",
    patch: {
      other: {
        video: {
          atomic: {
            multiplier: { stroke: strokeScale, corner: cornerScale },
          },
          semantic: {
            stroke: { scale: "$atomic.multiplier.stroke" },
            corner: { scale: "$atomic.multiplier.corner" },
          },
        },
      },
    },
  });
}

test("exception detour admits JetBrains Mono and rejects Inter on the same exception outcome face boundary", () => {
  const base = stockContracts[preset].defaultInput;
  const boundaryInput: Input = {
    ...base,
    exception: {
      ...base.exception,
      outcome: "W".repeat(24),
    },
  };
  const monoSource = fixtures.patchDataText({
    font: "jetbrainsMono",
    lineHeight: 2.0,
    weight: 700,
    letterSpacing: 0.4,
  });
  const interSource = fixtures.patchDataText({
    font: "inter",
    lineHeight: 2.0,
    weight: 700,
    letterSpacing: 0.4,
  });
  const passReport = fixtures.report(preset, boundaryInput, monoSource);
  assert.equal(passReport.ok, true, JSON.stringify(passReport.issues));
  assert.doesNotThrow(() => {
    return fixtures.render(preset, boundaryInput, monoSource, 150);
  });
  const failReport = fixtures.report(preset, boundaryInput, interSource);
  assert.equal(failReport.ok, false);
  assert.ok(
    _hasIssue(failReport, "exception.outcome", "height-overflow"),
    JSON.stringify(failReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, boundaryInput, interSource, 150);
  }, /exception\.outcome/);
});

test("exception detour tightens standard path and outcome card bounds against scaled route stroke and card corners", () => {
  const base = stockContracts[preset].defaultInput;
  const baseSource = _patchStrokeAndCorner(1, 0);
  const heavySource = _patchStrokeAndCorner(3, 3);

  const labelBase = _getBounds(base, baseSource, "pathLabels.standard");
  const labelHeavy = _getBounds(base, heavySource, "pathLabels.standard");
  assert.ok(
    labelHeavy.y + labelHeavy.height < labelBase.y + labelBase.height,
    JSON.stringify({ labelBase, labelHeavy }),
  );

  const tallOutcomeInput: Input = {
    ...base,
    exception: { ...base.exception, outcome: "W".repeat(20) },
  };
  const outcomeSharp = _getBounds(
    tallOutcomeInput,
    baseSource,
    "exception.outcome",
  );
  const outcomeRounded = _getBounds(
    tallOutcomeInput,
    heavySource,
    "exception.outcome",
  );
  assert.ok(
    outcomeRounded.x > outcomeSharp.x &&
      outcomeRounded.x + outcomeRounded.width <
        outcomeSharp.x + outcomeSharp.width,
    JSON.stringify({ outcomeSharp, outcomeRounded }),
  );
});

test("exception detour rejects exception path label colliding upward into the detour curve while admitting a clear control", () => {
  const base = stockContracts[preset].defaultInput;
  const widePathInput: Input = {
    ...base,
    detourSide: "below",
    pathLabels: {
      ...base.pathLabels,
      exception: "W".repeat(18),
    },
  };
  const clearSource = fixtures.patchDataText({
    font: "inter",
    lineHeight: 1.4,
    weight: 700,
    letterSpacing: 0.2,
  });
  const collidingSource = fixtures.patchDataText({
    font: "inter",
    lineHeight: 1.4,
    weight: 700,
    letterSpacing: 0.2,
    strokeWidth: 10,
  });
  const passReport = fixtures.report(preset, widePathInput, clearSource);
  assert.equal(passReport.ok, true, JSON.stringify(passReport.issues));
  assert.doesNotThrow(() => {
    return fixtures.render(preset, widePathInput, clearSource, 150);
  });
  const failReport = fixtures.report(preset, widePathInput, collidingSource);
  assert.equal(failReport.ok, false);
  assert.ok(
    _hasIssue(failReport, "pathLabels.exception", "height-overflow"),
    JSON.stringify(failReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, widePathInput, collidingSource, 150);
  }, /pathLabels\.exception/);
});

test("exception detour rejects caseLabel overflow into the resolved bottom bracket while admitting a concise label", () => {
  const base = stockContracts[preset].defaultInput;
  const wideTheme = fixtures.patchDataText({
    font: "inter",
    lineHeight: 2.3,
    weight: 700,
    letterSpacing: 0.4,
  });
  const clearInput: Input = { ...base, caseLabel: "Loose brush" };
  const blockedInput: Input = { ...base, caseLabel: "W".repeat(34) };
  const passReport = fixtures.report(preset, clearInput, wideTheme);
  assert.equal(passReport.ok, true, JSON.stringify(passReport.issues));
  assert.doesNotThrow(() => {
    return fixtures.render(preset, clearInput, wideTheme, 150);
  });
  const failReport = fixtures.report(preset, blockedInput, wideTheme);
  assert.equal(failReport.ok, false);
  assert.ok(
    _hasIssue(failReport, "caseLabel", "height-overflow"),
    JSON.stringify(failReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, blockedInput, wideTheme, 150);
  }, /caseLabel/);
});

test("exception detour enforces obstacle-free vertical clearance between rule label and above-detour exception path label", () => {
  const base = stockContracts[preset].defaultInput;
  const clearanceInput: Input = {
    ...base,
    detourSide: "above",
    rule: { label: "WWWWWWWWWWWWWW WWWWWWWWWWWWWW", outcome: "Pass" },
    exception: { condition: "Flagged", outcome: "Review" },
    pathLabels: { standard: "Standard", exception: "Detour" },
    caseLabel: "Sample case",
  };
  const compactSource = fixtures.patchDataText({
    font: "inter",
    lineHeight: 1.5,
    weight: 700,
    letterSpacing: 0.4,
  });
  const tallSource = fixtures.patchDataText({
    font: "inter",
    lineHeight: 2.8,
    weight: 700,
    letterSpacing: 0.4,
  });
  const passReport = fixtures.report(preset, clearanceInput, compactSource);
  assert.equal(passReport.ok, true, JSON.stringify(passReport.issues));
  assert.doesNotThrow(() => {
    return fixtures.render(preset, clearanceInput, compactSource, 150);
  });
  const failReport = fixtures.report(preset, clearanceInput, tallSource);
  assert.equal(failReport.ok, false);
  assert.ok(
    _hasIssue(failReport, "rule.label", "height-overflow") &&
      _hasIssue(failReport, "pathLabels.exception", "height-overflow"),
    JSON.stringify(failReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, clearanceInput, tallSource, 150);
  }, /rule\.label|pathLabels\.exception/);
});

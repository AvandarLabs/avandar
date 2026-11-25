/** Linked Parameter Rehearsal face, coupling, ruler, and marker bounds. */
import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { JournalParameterOfflinePocketFixtures as fixtures } from "./JournalParameterOfflinePocketFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextFitReport,
} from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/LinkedParameterRehearsal/LinkedParameterRehearsal.schema";

const preset = "linked-parameter-rehearsal";

function _createClearInput(): Input {
  const base = stockContracts[preset].defaultInput;
  return {
    ...base,
    outputs: [base.outputs[2], base.outputs[0], base.outputs[1]],
  };
}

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

function _patchRulerStroke(
  defaultWidth: number,
  scale: number,
): VideoThemeSource {
  return fixtures.patchTheme({
    font: "inter",
    patch: {
      other: {
        video: {
          atomic: {
            strokeWidth: { selectedDefault: defaultWidth },
            multiplier: { selected: scale },
          },
          semantic: {
            stroke: {
              default: "$atomic.strokeWidth.selectedDefault",
              scale: "$atomic.multiplier.selected",
            },
          },
        },
      },
    },
  });
}

test("linked parameter rehearsal admits JetBrains Mono and rejects Inter on the same coupling-cleared rule boundary", () => {
  const base = _createClearInput();
  const boundaryInput: Input = {
    ...base,
    source: { ...base.source, label: "W".repeat(28) },
  };
  const monoSource = fixtures.patchDataText({
    font: "jetbrainsMono",
    lineHeight: 1.5,
    weight: 700,
  });
  const interSource = fixtures.patchDataText({
    font: "inter",
    lineHeight: 1.5,
    weight: 700,
  });
  assert.equal(fixtures.report(preset, boundaryInput, monoSource).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, boundaryInput, monoSource, 150);
  });
  const interReport = fixtures.report(preset, boundaryInput, interSource);
  assert.equal(interReport.ok, false);
  assert.ok(
    _hasIssue(interReport, "outputs.0.rule", "word-overflow"),
    JSON.stringify(interReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, boundaryInput, interSource, 150);
  }, /outputs\.0\.rule/);
});

test("linked parameter rehearsal detects horizontal coupling overlap on source.min when output 0 is coupled", () => {
  const source = fixtures.theme("figtreeStudio");
  const coupledFirst = stockContracts[preset].defaultInput;
  const independentFirst = _createClearInput();
  const failReport = fixtures.report(preset, coupledFirst, source);
  assert.equal(failReport.ok, false);
  assert.ok(
    _hasIssue(failReport, "source.min", "height-overflow"),
    JSON.stringify(failReport.issues),
  );
  assert.equal(fixtures.report(preset, independentFirst, source).ok, true);
});

test("linked parameter rehearsal tightens bounds against baseline markers and scaled ruler strokes", () => {
  const base = _createClearInput();
  const widePhase: Input = {
    ...base,
    phaseLabels: { ...base.phaseLabels, baseline: "A".repeat(36) },
  };
  const withoutMarkers: Input = { ...widePhase, showBaselineMarkers: false };
  const baseSource = _patchRulerStroke(2, 1);
  const heavySource = _patchRulerStroke(12, 2);
  const minBase = _getBounds(withoutMarkers, baseSource, "outputs.0.min");
  const minHeavy = _getBounds(withoutMarkers, heavySource, "outputs.0.min");
  assert.ok(
    minHeavy.y > minBase.y && Math.abs(minHeavy.y - 264) < 1e-6,
    `expected heavy ruler track bottom 264, got ${minHeavy.y}`,
  );
  const phaseWith = _getBounds(widePhase, baseSource, "phaseLabels.baseline");
  const phaseWithout = _getBounds(
    withoutMarkers,
    baseSource,
    "phaseLabels.baseline",
  );
  assert.ok(
    phaseWith.y + phaseWith.height < phaseWithout.y + phaseWithout.height &&
      Math.abs(phaseWith.y + phaseWith.height - 159.5) < 1e-6,
    "source baseline marker circle tightens phase label lower bound to 159.5",
  );
});

test("linked parameter rehearsal enforces symmetric vertical clearance between unit and animated value", () => {
  const base = _createClearInput();
  const stackedInput: Input = {
    ...base,
    outputs: [
      { ...base.outputs[0], unit: "WWWWWWWWWW WWWWW" },
      ...base.outputs.slice(1),
    ],
  };
  const compact = fixtures.patchDataText({
    font: "inter",
    lineHeight: 1.4,
    weight: 700,
    letterSpacing: 0.4,
  });
  const tall = fixtures.patchDataText({
    font: "inter",
    lineHeight: 2.4,
    weight: 700,
    letterSpacing: 0.4,
  });
  assert.equal(fixtures.report(preset, stackedInput, compact).ok, true);
  const tallReport = fixtures.report(preset, stackedInput, tall);
  assert.equal(tallReport.ok, false);
  assert.ok(
    _hasIssue(tallReport, "outputs.0.unit", "height-overflow") &&
      _hasIssue(tallReport, "outputs.0.value", "height-overflow"),
    JSON.stringify(tallReport.issues),
  );
});

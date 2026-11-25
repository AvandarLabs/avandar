/** Scope Aperture face, corner, stroke, and topic-crossing bounds. */
import assert from "node:assert/strict";
import test from "node:test";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { stockContracts } from "../registry/stockContracts";
import { RevenueBoundaryApertureSupportFixtures as fixtures } from "./RevenueBoundaryApertureSupportFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextFitReport,
} from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/ScopeAperture/ScopeAperture.schema";

const preset = "scope-aperture";

function _patchSemantic(
  semantic: Record<string, unknown>,
  font = "figtreeStudio",
  lineHeight = 1.5,
): VideoThemeSource {
  return getScopedVideoThemeSource({
    outer: fixtures.theme(font, lineHeight),
    inner: { patches: [{ other: { video: { semantic } } }] },
  });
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

test("scope aperture admits Inter and rejects JetBrains Mono on the shipped changed fixture face boundary", () => {
  const changedInput = stockContracts[preset].fixtures[3].input;
  const interSource = fixtures.theme("inter");
  const monoSource = fixtures.theme("jetbrainsMono");

  const interReport = fixtures.report(preset, changedInput, interSource);
  assert.equal(interReport.ok, true, JSON.stringify(interReport.issues));
  assert.doesNotThrow(() => {
    return fixtures.render(preset, changedInput, interSource, 150);
  });

  const monoReport = fixtures.report(preset, changedInput, monoSource);
  assert.equal(monoReport.ok, false);
  assert.ok(
    _hasIssue(monoReport, "focusedQuestion", "height-overflow") &&
      _hasIssue(monoReport, "topics.1.label", "height-overflow"),
    JSON.stringify(monoReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, changedInput, monoSource, 150);
  });
});

test("scope aperture applies additive aperture rounded-rect corner insets and default stroke clearance", () => {
  fixtures.validateDocument({
    atomic: { strokeWidth: { max: 12 } },
    semantic: {
      stroke: { default: "$atomic.strokeWidth.max" },
      corner: { cell: "$radius.xl" },
    },
  });
  const input = stockContracts[preset].defaultInput;
  const squareSource = _patchSemantic(
    { corner: { cell: 0, scale: 0 } },
    "inter",
  );
  const roundedSource = _patchSemantic(
    { corner: { cell: 24, scale: 3 } },
    "inter",
  );
  const squareQuestion = _getBounds(input, squareSource, "focusedQuestion");
  const roundedQuestion = _getBounds(input, roundedSource, "focusedQuestion");
  assert.ok(
    roundedQuestion.x > squareQuestion.x &&
      roundedQuestion.x + roundedQuestion.width <
        squareQuestion.x + squareQuestion.width,
    "aperture cell corner insets shrink focusedQuestion horizontal bounds additively",
  );

  const thickStrokeSource = _patchSemantic(
    { stroke: { default: 12, scale: 3 } },
    "inter",
  );
  assert.equal(fixtures.report(preset, input, squareSource).ok, true);
  const thickReport = fixtures.report(preset, input, thickStrokeSource);
  assert.equal(thickReport.ok, false);
  assert.ok(
    _hasIssue(thickReport, "insideLabel", "height-overflow") &&
      _hasIssue(thickReport, "topics.0.label", "height-overflow"),
    JSON.stringify(thickReport.issues),
  );
});

test("scope aperture catches excluded topic overflow against the contracted aperture wall", () => {
  const base = stockContracts[preset].defaultInput;
  const wideExcluded: Input = {
    ...base,
    topics: base.topics.map((topic, index) => {
      return index === 0 ? { ...topic, label: "WWWWWWWWWWWWWW" } : topic;
    }),
  };
  const clearSource = _patchSemantic(
    { stroke: { default: 2, scale: 1 } },
    "inter",
    1.5,
  );
  assert.equal(
    fixtures.report(preset, wideExcluded, clearSource).ok,
    true,
    "excluded label clears contracted aperture wall at default stroke",
  );
  const tightWallSource = _patchSemantic(
    {
      stroke: { default: 12, scale: 3 },
      text: { graphic: { data: { stroke: 12 } } },
    },
    "inter",
    1.5,
  );
  const report = fixtures.report(preset, wideExcluded, tightWallSource);
  assert.equal(report.ok, false);
  assert.ok(
    _hasIssue(report, "topics.0.label", "word-overflow") ||
      _hasIssue(report, "topics.0.label", "height-overflow"),
    JSON.stringify(report.issues),
  );
});

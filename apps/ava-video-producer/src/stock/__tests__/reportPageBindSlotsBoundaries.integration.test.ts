/** Report Page Bind face, accent-bar, corner, cover, and transitive bounds. */
import assert from "node:assert/strict";
import test from "node:test";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { makeVideoShapeScalesFromSemanticTokens } from "../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { stockContracts } from "../registry/stockContracts";
import { ConflictLatchBlocksReportFixtures as fixtures } from "./ConflictLatchBlocksReportFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextFitReport,
} from "../contracts/stockTextLayout/stockTextLayout.types";

const preset = "report-page-bind";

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
  input: unknown,
  source: VideoThemeSource,
  slotId: string,
): StockTextRectangle {
  const slot = fixtures.slots(preset, input, source).find((candidate) => {
    return candidate.slotId === slotId;
  });
  assert.ok(slot?.availableBounds, slotId);
  return slot.availableBounds;
}

test("report page bind admits Figtree Studio and rejects Inter on the same page-number face boundary", () => {
  const input = stockContracts[preset].defaultInput;
  const barGeometry = {
    stroke: { hairline: 1, emphasis: 1, scale: 1 },
  };
  const figtreeSource = _patchSemantic(barGeometry, "figtreeStudio");
  const interSource = _patchSemantic(barGeometry, "inter");

  const figtreeReport = fixtures.report(preset, input, figtreeSource);
  assert.equal(figtreeReport.ok, true, JSON.stringify(figtreeReport.issues));
  assert.doesNotThrow(() => {
    return fixtures.render(preset, input, figtreeSource, 150);
  });

  const interReport = fixtures.report(preset, input, interSource);
  assert.equal(interReport.ok, false);
  assert.ok(
    _hasIssue(interReport, "sections.1.pageNumber", "word-overflow"),
    JSON.stringify(interReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, input, interSource, 150);
  }, /sections\.1\.pageNumber/);
});

test("report page bind enforces accent-bar clearance on both sides and additive PagePaper corner insets", () => {
  const defaultInput = stockContracts[preset].defaultInput;
  const narrowBar = _patchSemantic(
    { stroke: { hairline: 0.5, emphasis: 0.5, scale: 0.5 } },
    "inter",
  );
  const defaultBar = _patchSemantic(
    { stroke: { hairline: 1, emphasis: 3, scale: 1 } },
    "inter",
  );
  assert.equal(fixtures.report(preset, defaultInput, narrowBar).ok, true);
  const defaultBarReport = fixtures.report(preset, defaultInput, defaultBar);
  assert.equal(defaultBarReport.ok, false);
  assert.ok(
    _hasIssue(defaultBarReport, "sections.1.pageNumber", "word-overflow"),
    JSON.stringify(defaultBarReport.issues),
  );
  const narrowBounds = _getBounds(
    defaultInput,
    narrowBar,
    "sections.1.pageNumber",
  );
  const defaultBounds = _getBounds(
    defaultInput,
    defaultBar,
    "sections.1.pageNumber",
  );
  assert.ok(
    Math.abs(
      narrowBounds.x +
        narrowBounds.width -
        (defaultBounds.x + defaultBounds.width) -
        1.375,
    ) < 0.001,
    "accent bar half-stroke shift narrows pageNumber right edge by 1.375 px",
  );

  const thickBar = _patchSemantic(
    { stroke: { hairline: 1, emphasis: 14, scale: 3 } },
    "inter",
  );
  const thickTheme = makeResolvedVideoThemeFromSource(thickBar);
  const thickScales = makeVideoShapeScalesFromSemanticTokens(
    thickTheme.semantic,
  );
  assert.equal(thickScales.stroke(thickTheme.semantic.stroke.emphasis), 42);
  const noNumbers = { ...defaultInput, showPageNumbers: false };
  assert.equal(fixtures.report(preset, noNumbers, defaultBar).ok, true);
  const thickReport = fixtures.report(preset, noNumbers, thickBar);
  assert.equal(thickReport.ok, false);
  assert.ok(
    _hasIssue(thickReport, "sections.0.heading", "word-overflow") &&
      _hasIssue(thickReport, "sections.0.body", "word-overflow"),
    JSON.stringify(thickReport.issues),
  );

  const largeCorner = _patchSemantic(
    {
      stroke: { hairline: 0.5, emphasis: 0.5, scale: 0.5 },
      corner: { chip: 16, scale: 3 },
    },
    "inter",
  );
  const cornerTheme = makeResolvedVideoThemeFromSource(largeCorner);
  const cornerScales = makeVideoShapeScalesFromSemanticTokens(
    cornerTheme.semantic,
  );
  assert.equal(cornerScales.corner(cornerTheme.semantic.corner.chip), 48);
  const cornerReport = fixtures.report(preset, defaultInput, largeCorner);
  assert.equal(cornerReport.ok, false);
  assert.ok(
    _hasIssue(cornerReport, "sections.0.pageNumber", "word-overflow"),
    JSON.stringify(cornerReport.issues),
  );
});

test("report page bind catches next-page paper cover occlusion while admitting the same body on the last section", () => {
  const base = stockContracts[preset].defaultInput;
  const fourLineBody =
    "WWWWWWWWWWWWWWWWWWWWWW WWWWWWWWWWWWWWWWWWWWWW WWWWWWWWWWWWWWWWWWWWWW WWWWWWWWWWWWWWWWWWW";
  const coveredUpper = {
    ...base,
    showPageNumbers: false,
    sections: [{ ...base.sections[0], body: fourLineBody }, base.sections[1]],
  };
  const lastSectionOnly = {
    ...base,
    showPageNumbers: false,
    sections: [base.sections[0], { ...base.sections[1], body: fourLineBody }],
  };
  const source = _patchSemantic(
    { text: { graphic: { data: { weight: 700, letterSpacing: 0.3 } } } },
    "inter",
    1.5,
  );
  const lastReport = fixtures.report(preset, lastSectionOnly, source);
  assert.equal(lastReport.ok, true, JSON.stringify(lastReport.issues));
  assert.doesNotThrow(() => {
    return fixtures.render(preset, lastSectionOnly, source, 150);
  });

  const upperReport = fixtures.report(preset, coveredUpper, source);
  assert.equal(upperReport.ok, false);
  assert.ok(
    _hasIssue(upperReport, "sections.0.body", "height-overflow"),
    JSON.stringify(upperReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, coveredUpper, source, 150);
  }, /sections\.0\.body/);
});

test("report page bind enforces transitive header clearance across an empty byline", () => {
  const base = stockContracts[preset].defaultInput;
  const emptyBylineTwoLineTitle = {
    ...base,
    reportTitle: "WWWWWWWWWWWWWWWWWWWWWW WWWWWWWWWWWWWWWWWWWW",
    byline: "",
    showPageNumbers: false,
  };
  const normalSource = _patchSemantic({}, "inter", 1.5);
  const tallSource = _patchSemantic({}, "inter", 2.6);
  const controlReport = fixtures.report(
    preset,
    emptyBylineTwoLineTitle,
    normalSource,
  );
  assert.equal(controlReport.ok, true, JSON.stringify(controlReport.issues));

  const tallReport = fixtures.report(
    preset,
    emptyBylineTwoLineTitle,
    tallSource,
  );
  assert.equal(tallReport.ok, false);
  assert.ok(
    _hasIssue(tallReport, "reportTitle", "height-overflow"),
    JSON.stringify(tallReport.issues),
  );
});

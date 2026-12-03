/** Report Page Bind face, growing-paper, bar, corner, and header bounds. */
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

test("report page bind admits JetBrains Mono and rejects Inter on the same heading face boundary", () => {
  const base = stockContracts[preset].defaultInput;
  const boundaryInput = {
    ...base,
    formatLabel: " ",
    showPageNumbers: false,
    sections: [
      { ...base.sections[0], heading: "W".repeat(30) },
      base.sections[1],
    ],
  };
  const typography = {
    text: {
      graphic: {
        data: { weight: 700, letterSpacing: 0.3 },
      },
    },
  };
  const monoSource = _patchSemantic(typography, "jetbrainsMono");
  const interSource = _patchSemantic(typography, "inter");

  const monoReport = fixtures.report(preset, boundaryInput, monoSource);
  assert.equal(monoReport.ok, true, JSON.stringify(monoReport.issues));
  assert.doesNotThrow(() => {
    return fixtures.render(preset, boundaryInput, monoSource, 150);
  });

  const interReport = fixtures.report(preset, boundaryInput, interSource);
  assert.equal(interReport.ok, false);
  assert.ok(
    _hasIssue(interReport, "sections.0.heading", "word-overflow"),
    JSON.stringify(interReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, boundaryInput, interSource, 150);
  }, /sections\.0\.heading/);
});

test("report page bind enforces growing margins=0 paper bounds on both PagePaper and ReportHeaderPaper", () => {
  const base = stockContracts[preset].defaultInput;
  const fittingInput = {
    ...base,
    formatLabel: " ",
    showPageNumbers: false,
  };
  const interSource = _patchSemantic(
    { text: { graphic: { data: { weight: 700, letterSpacing: 0.3 } } } },
    "inter",
    1.5,
  );
  assert.equal(fixtures.report(preset, fittingInput, interSource).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, fittingInput, interSource, 36);
  });

  const fourLineLastSection = {
    ...fittingInput,
    sections: [
      base.sections[0],
      {
        ...base.sections[1],
        body: "WWWWWWWWWWWWWWWWWWWWWW WWWWWWWWWWWWWWWWWWWWWW WWWWWWWWWWWWWWWWWWWWWW WWWWWWWWWWWWWWWWWWW",
      },
    ],
  };
  const paperEscapeReport = fixtures.report(
    preset,
    fourLineLastSection,
    interSource,
  );
  assert.equal(paperEscapeReport.ok, false);
  assert.ok(
    _hasIssue(paperEscapeReport, "sections.1.body", "height-overflow"),
    JSON.stringify(paperEscapeReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, fourLineLastSection, interSource, 36);
  }, /sections\.1\.body/);

  const headerEscapeInput = {
    ...base,
    formatLabel: "PDF",
    showPageNumbers: false,
  };
  const headerEscapeReport = fixtures.report(
    preset,
    headerEscapeInput,
    fixtures.theme("inter"),
  );
  assert.equal(headerEscapeReport.ok, false);
  assert.ok(
    _hasIssue(headerEscapeReport, "formatLabel", "word-overflow"),
    JSON.stringify(headerEscapeReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(
      preset,
      headerEscapeInput,
      fixtures.theme("inter"),
      50,
    );
  }, /formatLabel/);
});

test("report page bind enforces schema-valid accent-bar clearance and additive PagePaper corner insets", () => {
  fixtures.validateDocument({
    atomic: { strokeWidth: { max: 12 } },
    semantic: { stroke: { emphasis: "$atomic.strokeWidth.max" } },
  });
  const defaultInput = stockContracts[preset].defaultInput;
  const narrowBar = _patchSemantic(
    { stroke: { hairline: 0.5, emphasis: 0.5, scale: 0.5 } },
    "inter",
  );
  const defaultBar = _patchSemantic(
    { stroke: { hairline: 1, emphasis: 3, scale: 1 } },
    "inter",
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
    {
      stroke: { hairline: 1, emphasis: 12, scale: 3 },
      text: { graphic: { data: { stroke: 6 } } },
    },
    "inter",
  );
  const thickTheme = makeResolvedVideoThemeFromSource(thickBar);
  const thickScales = makeVideoShapeScalesFromSemanticTokens(
    thickTheme.semantic,
  );
  assert.equal(thickScales.stroke(thickTheme.semantic.stroke.emphasis), 36);
  const fittingControl = {
    ...defaultInput,
    formatLabel: " ",
    showPageNumbers: false,
  };
  assert.equal(fixtures.report(preset, fittingControl, defaultBar).ok, true);
  const thickReport = fixtures.report(preset, fittingControl, thickBar);
  assert.equal(thickReport.ok, false);
  assert.ok(
    _hasIssue(thickReport, "sections.0.heading", "word-overflow") &&
      _hasIssue(thickReport, "sections.0.body", "word-overflow"),
    JSON.stringify(thickReport.issues),
  );

  const squareCorner = _patchSemantic(
    { corner: { chip: 0, scale: 0 } },
    "inter",
  );
  const largeCorner = _patchSemantic(
    { corner: { chip: 12, scale: 3 } },
    "inter",
  );
  const squareHeading = _getBounds(
    fittingControl,
    squareCorner,
    "sections.0.heading",
  );
  const roundedHeading = _getBounds(
    fittingControl,
    largeCorner,
    "sections.0.heading",
  );
  assert.ok(
    roundedHeading.x + roundedHeading.width <
      squareHeading.x + squareHeading.width,
    "PagePaper corner.chip insets shrink heading right bound additively",
  );
});

test("report page bind enforces transitive header clearance across an empty byline", () => {
  const base = stockContracts[preset].defaultInput;
  const emptyBylineTwoLineTitle = {
    ...base,
    reportTitle: "WWWWWWWWWWWWWWWWWWWWWW WWWWWWWWWWWWWWWWWWWW",
    byline: "",
    formatLabel: "PDF",
    showPageNumbers: false,
  };
  const normalSource = _patchSemantic({}, "inter", 1.5);
  const tallSource = _patchSemantic({}, "inter", 2.3);
  const normalReport = fixtures.report(
    preset,
    emptyBylineTwoLineTitle,
    normalSource,
  );
  assert.ok(
    !_hasIssue(normalReport, "reportTitle", "height-overflow"),
    JSON.stringify(normalReport.issues),
  );

  const tallReport = fixtures.report(
    preset,
    emptyBylineTwoLineTitle,
    tallSource,
  );
  assert.ok(
    _hasIssue(tallReport, "reportTitle", "height-overflow"),
    JSON.stringify(tallReport.issues),
  );
});

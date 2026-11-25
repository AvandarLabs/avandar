/** Pipeline Step Splice face, corner, accent bar, and divider bounds checks. */
import assert from "node:assert/strict";
import test from "node:test";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { stockContracts } from "../registry/stockContracts";
import { getChartSource } from "./chartSlots.fixtures";
import { NormalizationFocusLeaseSpliceFixtures as fixtures } from "./NormalizationFocusLeaseSpliceFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextFitReport,
} from "../contracts/stockTextLayout/stockTextLayout.types";

const preset = "pipeline-step-splice";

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

test("pipeline step splice admits JetBrains Mono and rejects Figtree on the same preview value boundary", () => {
  const base = stockContracts[preset].defaultInput;
  const boundaryInput = {
    ...base,
    preview: {
      ...base.preview,
      inputValue: "WWWWWWWWWWWWWWWWWWWWWWWWWWWWWW",
    },
  };
  const valuePatch = {
    text: { graphic: { value: { size: 32, weight: 700 } } },
  };
  const monoSource = _patchSemantic(valuePatch, "jetbrainsMono");
  const figtreeSource = _patchSemantic(valuePatch, "figtreeStudio");
  const monoReport = fixtures.report(preset, boundaryInput, monoSource);
  assert.equal(monoReport.ok, true, JSON.stringify(monoReport.issues));
  assert.doesNotThrow(() => {
    return fixtures.render(preset, boundaryInput, monoSource, 150);
  });
  const figtreeReport = fixtures.report(preset, boundaryInput, figtreeSource);
  assert.equal(figtreeReport.ok, false);
  assert.ok(
    _hasIssue(figtreeReport, "preview.inputValue", "word-overflow"),
    JSON.stringify(figtreeReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, boundaryInput, figtreeSource, 150);
  }, /preview\.inputValue/);
});

test("pipeline step splice applies additive rounded-corner insets, card strokes, and accent bar clearance", () => {
  const dense = stockContracts[preset].fixtures[2].input;
  const square = _patchSemantic(
    {
      corner: { scale: 0 },
      text: { graphic: { data: { weight: 700, letterSpacing: 0.25 } } },
    },
    "inter",
    1.5,
  );
  const rounded = _patchSemantic(
    {
      corner: { scale: 3 },
      text: { graphic: { data: { weight: 700, letterSpacing: 0.25 } } },
    },
    "inter",
    1.5,
  );
  assert.equal(fixtures.report(preset, dense, square).ok, true);

  const squareStep = _getBounds(dense, square, "steps.1.label");
  const roundedStep = _getBounds(dense, rounded, "steps.1.label");
  assert.ok(
    roundedStep.x > squareStep.x &&
      roundedStep.x + roundedStep.width < squareStep.x + squareStep.width,
    "step card rounded corners shrink available bounds additively",
  );

  const base = stockContracts[preset].defaultInput;
  const thinBar = _patchSemantic(
    { stroke: { emphasis: 2, scale: 1 } },
    "inter",
  );
  const thickBar = _patchSemantic(
    { stroke: { emphasis: 12, scale: 3 } },
    "inter",
  );
  assert.equal(fixtures.report(preset, base, thinBar).ok, true);
  const thinStep = _getBounds(base, thinBar, "steps.0.label");
  const thickStep = _getBounds(base, thickBar, "steps.0.label");
  assert.ok(
    thickStep.y > thinStep.y,
    "thick header accent bar pushes step label top bound downward",
  );
  const thickBarReport = fixtures.report(preset, base, thickBar);
  assert.equal(thickBarReport.ok, false);
  assert.ok(
    _hasIssue(thickBarReport, "steps.0.label", "height-overflow"),
    JSON.stringify(thickBarReport.issues),
  );
});

test("pipeline step splice enforces preview panel corners, edit-label parked card clearance, and legacy neighbors", () => {
  const base = stockContracts[preset].defaultInput;
  const square = _patchSemantic({ corner: { scale: 0 } }, "inter");
  const rounded = _patchSemantic({ corner: { scale: 3 } }, "inter");
  assert.equal(fixtures.report(preset, base, square).ok, true);

  const squareInput = _getBounds(base, square, "preview.inputLabel");
  const roundedInput = _getBounds(base, rounded, "preview.inputLabel");
  assert.ok(
    roundedInput.x > squareInput.x,
    "preview panel top-left corner shrinks inputLabel left bound",
  );

  const thinCard = _patchSemantic(
    { stroke: { default: 2, scale: 1 } },
    "inter",
  );
  const thickCard = _patchSemantic(
    { stroke: { default: 12, scale: 3 } },
    "inter",
  );
  const thinEdit = _getBounds(base, thinCard, "editLabel");
  const thickEdit = _getBounds(base, thickCard, "editLabel");
  assert.ok(
    thickEdit.y + thickEdit.height < thinEdit.y + thinEdit.height,
    "thick parked inserted card stroke shrinks editLabel bottom bound",
  );

  const mixedLegacyReport = fixtures.report(
    preset,
    base,
    getChartSource("figtreeStudio"),
  );
  assert.equal(mixedLegacyReport.ok, false);
  assert.ok(
    _hasIssue(mixedLegacyReport, "preview.inputLabel", "unsupported-geometry"),
    JSON.stringify(mixedLegacyReport.issues),
  );
});

/** Cell Normalization face, corner, rail, bracket, and transitive checks. */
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

const preset = "cell-normalization";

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

test("cell normalization admits JetBrains Mono and rejects Figtree on the same literal value boundary", () => {
  const base = stockContracts[preset].defaultInput;
  const boundaryInput = {
    ...base,
    rows: [
      {
        id: "wide",
        before: "WWWWWWWWWWWWWWWWWWWWWWWW",
        after: "Bay A",
        editLabel: "Normalize",
      },
      base.rows[1],
    ],
  };
  const valuePatch = {
    text: { graphic: { value: { size: 22, weight: 700 } } },
  };
  const monoSource = _patchSemantic(valuePatch, "jetbrainsMono");
  const figtreeSource = _patchSemantic(valuePatch, "figtreeStudio");
  const monoReport = fixtures.report(preset, boundaryInput, monoSource);
  assert.equal(monoReport.ok, true, JSON.stringify(monoReport.issues));
  assert.doesNotThrow(() => {
    return fixtures.render(preset, boundaryInput, monoSource, 36);
  });
  const figtreeReport = fixtures.report(preset, boundaryInput, figtreeSource);
  assert.equal(figtreeReport.ok, false);
  assert.ok(
    _hasIssue(figtreeReport, "rows.0.before", "word-overflow"),
    JSON.stringify(figtreeReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, boundaryInput, figtreeSource, 36);
  }, /rows\.0\.before/);
});

test("cell normalization applies additive rounded-corner insets, side rail, and edit bracket clearances", () => {
  const base = stockContracts[preset].defaultInput;
  const square = _patchSemantic(
    { corner: { scale: 0 }, text: { graphic: { value: { size: 22 } } } },
    "inter",
  );
  const rounded = _patchSemantic(
    { corner: { scale: 3 }, text: { graphic: { value: { size: 22 } } } },
    "inter",
  );
  assert.equal(fixtures.report(preset, base, square).ok, true);

  const squareBefore = _getBounds(base, square, "rows.2.before");
  const roundedBefore = _getBounds(base, rounded, "rows.2.before");
  assert.ok(
    roundedBefore.x > squareBefore.x,
    "row corner shrinks left bound additively",
  );
  const squareRetained = _getBounds(base, square, "rows.2.retained");
  const roundedRetained = _getBounds(base, rounded, "rows.2.retained");
  assert.ok(
    roundedRetained.x + roundedRetained.width <
      squareRetained.x + squareRetained.width,
    "row corner shrinks right bound additively",
  );

  const thinRail = _patchSemantic(
    { stroke: { hairline: 1, scale: 1 } },
    "inter",
  );
  const thickRail = _patchSemantic(
    { stroke: { hairline: 12, scale: 3 } },
    "inter",
  );
  const thinRow = _getBounds(base, thinRail, "rows.2.before");
  const thickRow = _getBounds(base, thickRail, "rows.2.before");
  assert.ok(
    thickRow.x + thickRow.width < thinRow.x + thinRow.width,
    "thick side rail narrows left column right bound",
  );
  const thinRetained = _getBounds(base, thinRail, "rows.2.retained");
  const thickRetained = _getBounds(base, thickRail, "rows.2.retained");
  assert.ok(
    thickRetained.x > thinRetained.x,
    "thick side rail pushes right column left bound",
  );

  const changedBounds = _getBounds(base, thinRail, "rows.0.before");
  const unchangedBounds = _getBounds(base, thinRail, "rows.2.before");
  assert.ok(
    changedBounds.x + changedBounds.width <
      unchangedBounds.x + unchangedBounds.width,
    "edit bracket constrains changed row right bound inside side rail",
  );
});

test("cell normalization enforces inline-ghost rail clearance, transitive sublabel skip, and legacy neighbors", () => {
  const base = stockContracts[preset].defaultInput;
  const inlineInput = {
    ...base,
    comparison: "inline-ghost" as const,
    columnLabels: { original: " ", result: "Prepared", change: "Edit" },
    rows: [
      { id: "a", before: "Bay g", after: "Bay g", editLabel: "Note" },
      { id: "b", before: "Bay B", after: "Bay B", editLabel: "Note" },
    ],
  };
  const control = _patchSemantic(
    {
      stroke: { hairline: 1, scale: 1 },
      text: { graphic: { value: { size: 14 } } },
    },
    "inter",
  );
  assert.equal(
    fixtures.report(preset, inlineInput, control).ok,
    true,
    "passing control in inline-ghost mode",
  );

  const thickHorizontalRail = _patchSemantic(
    { stroke: { hairline: 12, scale: 3 } },
    "inter",
  );
  const controlHeading = _getBounds(
    inlineInput,
    control,
    "headings.primary.result",
  );
  const thickHeading = _getBounds(
    inlineInput,
    thickHorizontalRail,
    "headings.primary.result",
  );
  assert.ok(
    thickHeading.y + thickHeading.height <
      controlHeading.y + controlHeading.height,
    "thick inline-ghost horizontal rail shrinks heading bottom bound",
  );

  const emptyBeforeInput = {
    ...inlineInput,
    rows: [
      { id: "a", before: " ", after: " ", editLabel: "Note" },
      inlineInput.rows[1],
    ],
  };
  const withBeforeBounds = _getBounds(inlineInput, control, "rows.0.retained");
  const withoutBeforeBounds = _getBounds(
    emptyBeforeInput,
    control,
    "rows.0.retained",
  );
  assert.ok(
    withBeforeBounds.y > withoutBeforeBounds.y,
    "retained clears before transitively even when retainedSublabel is whitespace",
  );

  const mixedLegacyReport = fixtures.report(
    preset,
    base,
    getChartSource("figtreeStudio"),
  );
  assert.equal(mixedLegacyReport.ok, false);
  assert.ok(
    _hasIssue(mixedLegacyReport, "rows.0.editSublabel", "unsupported-geometry"),
    JSON.stringify(mixedLegacyReport.issues),
  );
});

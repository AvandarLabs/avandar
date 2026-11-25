/** Predicate Pushdown Boundary face, corner, boundary, and row-stack checks. */
import assert from "node:assert/strict";
import test from "node:test";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { stockContracts } from "../registry/stockContracts";
import { getChartSource } from "./chartSlots.fixtures";
import { ReviewPushdownCachePlanFixtures as fixtures } from "./ReviewPushdownCachePlanFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextFitReport,
} from "../contracts/stockTextLayout/stockTextLayout.types";

const preset = "predicate-pushdown-boundary";

function _patchTheme(
  patch: Record<string, unknown>,
  font = "figtreeStudio",
  lineHeight = 1.5,
): VideoThemeSource {
  return getScopedVideoThemeSource({
    outer: getChartSource(font, lineHeight),
    inner: { patches: [{ other: { video: patch } }] },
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

test("predicate pushdown boundary admits JetBrains Mono and rejects Figtree on the same literal row-id boundary", () => {
  const base = stockContracts[preset].defaultInput;
  const boundaryInput = {
    ...base,
    rows: [
      { id: "WWWWWWWWWWWW", value: 7 },
      { id: "b", value: 2 },
    ],
    showTotals: false,
  };
  const dataPatch = {
    semantic: {
      text: {
        graphic: { data: { size: 14, weight: 700, letterSpacing: 1.15 } },
      },
    },
  };
  const monoSource = _patchTheme(dataPatch, "jetbrainsMono");
  const figtreeSource = _patchTheme(dataPatch, "figtreeStudio");
  const monoReport = fixtures.report(preset, boundaryInput, monoSource);
  assert.equal(monoReport.ok, true, JSON.stringify(monoReport.issues));
  assert.doesNotThrow(() => {
    return fixtures.render(preset, boundaryInput, monoSource, 150);
  });
  const figtreeReport = fixtures.report(preset, boundaryInput, figtreeSource);
  assert.equal(figtreeReport.ok, false);
  assert.ok(
    _hasIssue(figtreeReport, "sourceRows.0.id", "word-overflow"),
    JSON.stringify(figtreeReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, boundaryInput, figtreeSource, 150);
  }, /sourceRows\.0\.id|transferRows\.0\.id/);
});

test("predicate pushdown boundary applies additive rounded-corner insets across predicate and row cards", () => {
  const base = stockContracts[preset].defaultInput;
  const rounded = _patchTheme({ semantic: { corner: { scale: 3 } } }, "inter");
  const square = _patchTheme({ semantic: { corner: { scale: 0 } } }, "inter");

  ["predicate.label", "sourceRows.0.id", "transferRows.0.value"].forEach(
    (slotId) => {
      const roundedBounds = _getBounds(base, rounded, slotId);
      const squareBounds = _getBounds(base, square, slotId);
      assert.ok(roundedBounds.x > squareBounds.x, `${slotId}: left inset`);
      assert.ok(
        roundedBounds.x + roundedBounds.width <
          squareBounds.x + squareBounds.width,
        `${slotId}: right inset`,
      );
    },
  );
});

test("predicate pushdown boundary caps copy, headings, and ledger bounds against scaled strokes", () => {
  const base = stockContracts[preset].defaultInput;
  const thin = _patchTheme({ semantic: { stroke: { scale: 1 } } }, "inter");
  const thick = _patchTheme(
    {
      semantic: { stroke: { scale: 3 } },
      components: {
        PredicatePushdownBoundary: {
          defaultProps: {
            boundaryWidth: 12,
            predicateStrokeWidth: 8,
            rowStrokeWidth: 4,
          },
        },
      },
    },
    "inter",
  );
  assert.equal(fixtures.report(preset, base, thin).ok, true);

  const thinCopyResult = _getBounds(base, thin, "copy.result");
  const thickCopyResult = _getBounds(base, thick, "copy.result");
  assert.ok(
    thickCopyResult.y + thickCopyResult.height <
      thinCopyResult.y + thinCopyResult.height,
    "thick predicate stroke lowers copy.result bottom",
  );

  const thinExcluded = _getBounds(base, thin, "ledger.excluded.label");
  const thickExcluded = _getBounds(base, thick, "ledger.excluded.label");
  assert.ok(
    thickExcluded.x + thickExcluded.width < thinExcluded.x + thinExcluded.width,
    "thick boundary stroke shrinks ledger.excluded right",
  );
  assert.ok(
    thickExcluded.y > thinExcluded.y,
    "thick row stroke pushes ledger.excluded top down",
  );
});

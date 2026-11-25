/** Query Column Cache Growth face, corner, plus-mark, and port checks. */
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

const preset = "query-column-cache-growth";

function _patchTheme(
  patch: Record<string, unknown>,
  font = "figtreeStudio",
  lineHeight = 1.5,
): VideoThemeSource {
  return getScopedVideoThemeSource({
    outer: fixtures.theme(font, lineHeight),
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

test("query column cache growth admits JetBrains Mono and rejects Figtree on the same literal cell boundary", () => {
  const base = stockContracts[preset].defaultInput;
  const boundaryInput = {
    ...base,
    columns: [
      { id: "key", label: "Key", cells: ["WWWWWWWW", "B", "B"] },
      { id: "name", label: "Name", cells: ["Ash", "Birch", "Birch"] },
      { id: "value", label: "Items", cells: ["2", "4", "4"] },
    ],
  };
  const dataPatch = {
    semantic: {
      text: {
        graphic: { data: { size: 19, weight: 700, letterSpacing: 0.1 } },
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
    _hasIssue(figtreeReport, "columns.0.cells.0.0", "word-overflow"),
    JSON.stringify(figtreeReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, boundaryInput, figtreeSource, 150);
  }, /columns\.0\.cells\.0\.0/);
});

test("query column cache growth applies outer rounded corners to first, pre-growth last, and union last columns", () => {
  const base = stockContracts[preset].defaultInput;
  const rounded = _patchTheme({ semantic: { corner: { scale: 3 } } }, "inter");
  const square = _patchTheme({ semantic: { corner: { scale: 0 } } }, "inter");

  const firstRounded = _getBounds(base, rounded, "columns.0.label");
  const firstSquare = _getBounds(base, square, "columns.0.label");
  assert.ok(firstRounded.x > firstSquare.x, "column 0 gets left corner inset");

  ["columns.1.label", "columns.2.label"].forEach((slotId) => {
    const roundedBounds = _getBounds(base, rounded, slotId);
    const squareBounds = _getBounds(base, square, slotId);
    assert.ok(
      roundedBounds.x + roundedBounds.width <
        squareBounds.x + squareBounds.width,
      `${slotId}: right corner inset`,
    );
  });
});

test("query column cache growth enforces 2D plus-mark, checkmark, and port-circle clearance", () => {
  const base = stockContracts[preset].defaultInput;
  const control = _patchTheme({}, "inter");
  assert.equal(fixtures.report(preset, base, control).ok, true);

  const wrappedMissing = {
    ...base,
    columns: [
      base.columns[0],
      base.columns[1],
      { id: "value", label: "g".repeat(18), cells: ["2", "4", "4"] },
    ],
  };
  const singleMissingBounds = _getBounds(
    base,
    control,
    "missingColumns.0.label",
  );
  const wrappedMissingBounds = _getBounds(
    wrappedMissing,
    control,
    "missingColumns.0.label",
  );
  assert.ok(
    wrappedMissingBounds.x + wrappedMissingBounds.width <
      singleMissingBounds.x + singleMissingBounds.width,
    "2-line missing label clears plus mark horizontally",
  );

  const thickPort = _patchTheme(
    {
      semantic: { stroke: { scale: 3 } },
      components: {
        QueryColumnCacheGrowth: {
          defaultProps: { routeStrokeWidth: 10 },
        },
      },
    },
    "inter",
  );
  const normalCol1 = _getBounds(base, control, "columns.1.label");
  const thickPortCol1 = _getBounds(base, thickPort, "columns.1.label");
  assert.ok(
    thickPortCol1.y > normalCol1.y,
    "thick request port pushes columns.1.label top down",
  );

  const mixedLegacySource = getChartSource("figtreeStudio");
  const mixedReport = fixtures.report(preset, base, mixedLegacySource);
  assert.equal(mixedReport.ok, false);
  assert.ok(
    _hasIssue(mixedReport, "copy.before", "unsupported-geometry"),
    JSON.stringify(mixedReport.issues),
  );
});

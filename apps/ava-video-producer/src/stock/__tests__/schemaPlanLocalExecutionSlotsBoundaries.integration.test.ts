/** Schema Plan Local Execution face, corner, route, and mark checks. */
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

const preset = "schema-plan-local-execution";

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

test("schema plan local execution admits JetBrains Mono and rejects Figtree on the same literal result category boundary", () => {
  const base = stockContracts[preset].defaultInput;
  const boundaryInput = {
    ...base,
    rows: [
      { id: "a", category: "WWWWWWWWWWWWWWWW", value: 2 },
      { id: "b", category: "South", value: 5 },
    ],
    request: {
      ...base.request,
      question: "Total WWWWWWWWWWWWWWWW?",
      selectedCategory: "WWWWWWWWWWWWWWWW",
    },
  };
  const dataPatch = {
    text: { graphic: { data: { size: 16, weight: 700 } } },
  };
  const monoSource = _patchSemantic(dataPatch, "jetbrainsMono");
  const figtreeSource = _patchSemantic(dataPatch, "figtreeStudio");
  const monoReport = fixtures.report(preset, boundaryInput, monoSource);
  assert.equal(monoReport.ok, true, JSON.stringify(monoReport.issues));
  assert.doesNotThrow(() => {
    return fixtures.render(preset, boundaryInput, monoSource, 150);
  });
  const figtreeReport = fixtures.report(preset, boundaryInput, figtreeSource);
  assert.equal(figtreeReport.ok, false);
  assert.ok(
    _hasIssue(figtreeReport, "localResult.category", "word-overflow"),
    JSON.stringify(figtreeReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, boundaryInput, figtreeSource, 150);
  }, /localResult\.category/);
});

test("schema plan local execution applies additive rounded-corner insets across exchange cards and panels", () => {
  const base = stockContracts[preset].defaultInput;
  const rounded = _patchSemantic(
    { corner: { cell: 12, panel: 16, scale: 3 } },
    "inter",
  );
  const square = _patchSemantic(
    { corner: { cell: 12, panel: 16, scale: 0 } },
    "inter",
  );

  ["outbound.question", "inbound.planLabel"].forEach((slotId) => {
    const roundedBounds = _getBounds(base, rounded, slotId);
    const squareBounds = _getBounds(base, square, slotId);
    assert.ok(roundedBounds.x > squareBounds.x, `${slotId}: left inset`);
    assert.ok(
      roundedBounds.x + roundedBounds.width <
        squareBounds.x + squareBounds.width,
      `${slotId}: right inset`,
    );
  });

  const roundedResult = _getBounds(base, rounded, "boundaryLabels.result");
  const squareResult = _getBounds(base, square, "boundaryLabels.result");
  assert.ok(
    roundedResult.x + roundedResult.width < squareResult.x + squareResult.width,
    "panel top-right corner shrinks boundaryLabels.result right",
  );
});

test("schema plan local execution enforces route, checkmark, and legacy-neighbor clearance", () => {
  const base = stockContracts[preset].defaultInput;
  const control = _patchSemantic({ stroke: { default: 2, scale: 1 } }, "inter");
  const thick = _patchSemantic({ stroke: { default: 12, scale: 3 } }, "inter");
  assert.equal(fixtures.report(preset, base, control).ok, true);

  const controlVal = _getBounds(base, control, "localRows.0.value");
  const thickVal = _getBounds(base, thick, "localRows.0.value");
  assert.ok(
    thickVal.x + thickVal.width < controlVal.x + controlVal.width,
    "thick selection check mark shrinks selected row value right bound",
  );

  const wrappedResult = {
    ...base,
    boundaryLabels: {
      ...base.boundaryLabels,
      result: "W".repeat(30),
    },
  };
  const shortResultBounds = _getBounds(base, control, "boundaryLabels.result");
  const wrappedResultBounds = _getBounds(
    wrappedResult,
    control,
    "boundaryLabels.result",
  );
  assert.ok(
    wrappedResultBounds.x + wrappedResultBounds.width <
      shortResultBounds.x + shortResultBounds.width,
    "multi-line result heading clears horizontal exchange routes at x=550",
  );

  const mixedLegacySource = getChartSource("figtreeStudio");
  const mixedReport = fixtures.report(preset, base, mixedLegacySource);
  assert.equal(mixedReport.ok, false);
  assert.ok(
    _hasIssue(mixedReport, "localResult.category", "unsupported-geometry"),
    JSON.stringify(mixedReport.issues),
  );
});

test("schema plan local execution enforces enclosing panel rounded corners on exchange cards and local rows", () => {
  const base = stockContracts[preset].defaultInput;
  const sixRowInput = {
    ...base,
    boundaryLabels: {
      local: "L",
      remote: "R",
      outbound: "O",
      inbound: "I",
      result: "X",
    },
    columns: { category: "Team", measure: "Items" },
    rows: [
      { id: "r1", category: "North", value: 2 },
      { id: "r2", category: "South", value: 3 },
      { id: "r3", category: "North", value: 4 },
      { id: "r4", category: "East", value: 5 },
      { id: "r5", category: "West", value: 6 },
      { id: "r6", category: "North", value: 7 },
    ],
  };
  const control = _patchSemantic({ corner: { panel: 8, scale: 1 } }, "inter");
  assert.equal(
    fixtures.report(preset, sixRowInput, control).ok,
    true,
    "passing control at default panel corner radius",
  );

  const largePanelCorner = _patchSemantic(
    { corner: { panel: 40, scale: 3 } },
    "inter",
  );
  const cornerReport = fixtures.report(preset, sixRowInput, largePanelCorner);
  assert.equal(cornerReport.ok, false);
  assert.ok(
    cornerReport.issues.some((issue) => {
      return issue.slotId === "outbound.question";
    }) &&
      cornerReport.issues.some((issue) => {
        return issue.slotId === "inbound.planLabel";
      }) &&
      cornerReport.issues.some((issue) => {
        return issue.slotId === "localRows.5.category";
      }),
    JSON.stringify(cornerReport.issues),
  );

  const remoteTopInput = {
    ...sixRowInput,
    request: {
      ...base.request,
      question: "N?",
      selectedCategory: "N",
      planLabel: " ",
    },
    rows: [
      { id: "r1", category: "N", value: 1 },
      { id: "r2", category: "S", value: 2 },
    ],
  };
  assert.equal(
    fixtures.report(preset, remoteTopInput, control).ok,
    true,
    "passing control at default panel corner radius for remote-top waypoint",
  );
  const remoteTopCorner = _patchSemantic(
    { corner: { panel: 32, scale: 3 } },
    "inter",
  );
  const remoteTopReport = fixtures.report(
    preset,
    remoteTopInput,
    remoteTopCorner,
  );
  assert.equal(remoteTopReport.ok, false);
  assert.ok(
    remoteTopReport.issues.some((issue) => {
      return issue.slotId === "outbound.question";
    }),
    JSON.stringify(remoteTopReport.issues),
  );
});

test("schema plan local execution enforces horizontal exchange route clearance on single-line localResult.value", () => {
  const base = stockContracts[preset].defaultInput;
  const routeInput = {
    ...base,
    showRows: false,
    boundaryLabels: { ...base.boundaryLabels, result: " " },
    copy: { context: " ", before: " ", after: " " },
    request: {
      ...base.request,
      question: "Total N?",
      selectedCategory: "N",
    },
    rows: [
      { id: "r1", category: "N", value: 99.12345 },
      { id: "r2", category: "N", value: 10 },
    ],
  };
  const passingControl = _patchSemantic(
    {
      text: { graphic: { data: { size: 42 } } },
      stroke: { default: 2, scale: 1 },
    },
    "inter",
  );
  assert.equal(
    fixtures.report(preset, routeInput, passingControl).ok,
    true,
    "passing control when thin route stays above localResult.value",
  );

  const thickRoute = _patchSemantic(
    {
      text: { graphic: { data: { size: 42 } } },
      stroke: { default: 12, scale: 1 },
    },
    "inter",
  );
  const routeReport = fixtures.report(preset, routeInput, thickRoute);
  assert.equal(routeReport.ok, false);
  assert.ok(
    _hasIssue(routeReport, "localResult.value", "word-overflow"),
    JSON.stringify(routeReport.issues),
  );
});

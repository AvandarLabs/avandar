import assert from "node:assert/strict";
import test from "node:test";
/** Query Column Cache Growth face, corner, plus-mark, and port checks. */
import { propEq } from "@avandar/utils";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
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

function _patchCache(
  semantic?: Record<string, unknown>,
  defaultProps?: Record<string, unknown>,
  font = "inter",
  lineHeight = 1.5,
): VideoThemeSource {
  return getScopedVideoThemeSource({
    outer: fixtures.theme(font, lineHeight),
    inner: {
      patches: [
        {
          ...(semantic ? { other: { video: { semantic } } } : {}),
          ...(defaultProps
            ? { components: { QueryColumnCacheGrowth: { defaultProps } } }
            : {}),
        },
      ],
    },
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

function _assertControlAndRejection(
  input: unknown,
  control: VideoThemeSource,
  failing: VideoThemeSource,
  expectedSlots: readonly string[],
  reason?: string,
): void {
  const controlReport = fixtures.report(preset, input, control);
  assert.equal(controlReport.ok, true, JSON.stringify(controlReport.issues));
  const report = fixtures.report(preset, input, failing);
  assert.equal(report.ok, false);
  expectedSlots.forEach((slotId) => {
    const matched = reason
      ? _hasIssue(report, slotId, reason)
      : report.issues.some((issue) => {
          return issue.slotId === slotId;
        });
    assert.ok(matched, `${slotId}:${JSON.stringify(report.issues)}`);
  });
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
  const semantic = {
    text: { graphic: { data: { size: 19, weight: 700, letterSpacing: 0.1 } } },
  };
  const monoSource = _patchCache(semantic, undefined, "jetbrainsMono");
  const figtreeSource = _patchCache(semantic, undefined, "figtreeStudio");
  assert.equal(fixtures.report(preset, boundaryInput, monoSource).ok, true);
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
  const rounded = _patchCache({ corner: { scale: 3 } });
  const square = _patchCache({ corner: { scale: 0 } });
  assert.ok(
    _getBounds(base, rounded, "columns.0.label").x >
      _getBounds(base, square, "columns.0.label").x,
    "column 0 gets left corner inset",
  );
  ["columns.1.label", "columns.2.label"].forEach((slotId) => {
    const roundedBounds = _getBounds(base, rounded, slotId);
    const squareBounds = _getBounds(base, square, slotId);
    assert.ok(
      roundedBounds.x + roundedBounds.width <
        squareBounds.x + squareBounds.width,
      `${slotId}: right corner inset`,
    );
  });

  const minInput = stockContracts[preset].fixtures.find(
    propEq("id", "minimum"),
  )?.input;
  assert.ok(minInput);
  _assertControlAndRejection(
    {
      ...minInput,
      columns: [
        { ...minInput.columns[0], label: " ", cells: ["", "", "C", "D", ""] },
        { ...minInput.columns[1], cells: ["", "", "3", "4", ""] },
      ],
    },
    _patchCache(undefined, { tableRadius: 20 }),
    _patchCache(undefined, { tableRadius: 115 }),
    ["columns.0.cells.3.0"],
  );
});

test("query column cache growth enforces 2D plus-mark, checkmark, and port-circle clearance", () => {
  const base = stockContracts[preset].defaultInput;
  const control = _patchCache();
  assert.equal(fixtures.report(preset, base, control).ok, true);

  const wrappedMissing = {
    ...base,
    columns: [
      base.columns[0],
      base.columns[1],
      { id: "value", label: "g".repeat(18), cells: ["2", "4", "4"] },
    ],
  };
  const singleMissing = _getBounds(base, control, "missingColumns.0.label");
  const wrappedBounds = _getBounds(
    wrappedMissing,
    control,
    "missingColumns.0.label",
  );
  assert.ok(
    wrappedBounds.x + wrappedBounds.width <
      singleMissing.x + singleMissing.width,
    "2-line missing label clears plus mark horizontally",
  );

  const thickPort = _patchCache(
    { stroke: { scale: 3 } },
    { routeStrokeWidth: 10 },
  );
  assert.equal(
    makeResolvedVideoThemeFromSource(thickPort).components
      .QueryColumnCacheGrowth.routeStrokeWidth,
    10,
  );
  assert.ok(
    _getBounds(base, thickPort, "columns.1.label").y >
      _getBounds(base, control, "columns.1.label").y,
    "thick request port pushes columns.1.label top down",
  );

  const mixedReport = fixtures.report(
    preset,
    base,
    getChartSource("figtreeStudio"),
  );
  assert.equal(mixedReport.ok, false);
  assert.ok(
    _hasIssue(mixedReport, "copy.before", "unsupported-geometry"),
    JSON.stringify(mixedReport.issues),
  );
});

test("query column cache growth catches missing card stroke, missing route stroke, and large port circle intrusions", () => {
  const base = stockContracts[preset].defaultInput;
  const stroked = { text: { graphic: { data: { stroke: 6 } } } };
  _assertControlAndRejection(
    {
      ...base,
      columns: [
        base.columns[0],
        base.columns[1],
        { ...base.columns[2], label: " " },
      ],
    },
    _patchCache(
      { stroke: { scale: 1 }, ...stroked },
      { missingStrokeWidth: 2, tableStrokeWidth: 1 },
    ),
    _patchCache(
      { stroke: { scale: 3 }, ...stroked },
      { missingStrokeWidth: 12, tableStrokeWidth: 1 },
    ),
    ["columns.0.label"],
    "height-overflow",
  );

  const routeText = {
    text: { graphic: { data: { weight: 700, letterSpacing: 0.4 } } },
  };
  _assertControlAndRejection(
    {
      ...base,
      showSetNotation: false,
      requests: [
        base.requests[0],
        { ...base.requests[1], label: "WWWWWWWW WWWWWWWW WWWWWW" },
      ],
      columns: [
        base.columns[0],
        { ...base.columns[1], label: " " },
        { ...base.columns[2], label: " " },
      ],
    },
    _patchCache(
      { stroke: { scale: 1 }, ...routeText },
      { routeStrokeWidth: 1, cardStrokeWidth: 1 },
      "figtreeStudio",
      2.4,
    ),
    _patchCache(
      { stroke: { scale: 3 }, ...routeText },
      { routeStrokeWidth: 12, cardStrokeWidth: 1 },
      "figtreeStudio",
      2.4,
    ),
    ["requests.1.label"],
    "height-overflow",
  );

  const portControl = _patchCache(undefined, { portRadius: 3 });
  _assertControlAndRejection(
    {
      ...base,
      columns: [
        { ...base.columns[0], label: "WWWWWWWWWWWWWWWWW" },
        { ...base.columns[1], label: " " },
        base.columns[2],
      ],
    },
    portControl,
    _patchCache(undefined, { portRadius: 105 }),
    ["columns.1.cells.0.0", "columns.0.label", "columns.2.label"],
    "height-overflow",
  );

  const captionPortInput = {
    ...base,
    showSetNotation: true,
    copy: { context: "W".repeat(38), before: "Before", after: "After" },
    requests: base.requests.map((request) => {
      return { ...request, label: " " };
    }),
    columns: base.columns.map((column) => {
      return { ...column, label: " ", cells: ["", "", ""] };
    }),
  };
  _assertControlAndRejection(
    captionPortInput,
    portControl,
    _patchCache(undefined, { portRadius: 230 }),
    ["copy.before", "setNotation"],
    "height-overflow",
  );
  _assertControlAndRejection(
    captionPortInput,
    portControl,
    _patchCache(undefined, { portRadius: 335 }),
    ["copy.context"],
    "height-overflow",
  );
});

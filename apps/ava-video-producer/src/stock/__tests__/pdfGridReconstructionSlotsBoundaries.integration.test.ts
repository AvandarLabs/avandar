import assert from "node:assert/strict";
import test from "node:test";
/** Geometry, face-boundary, and clearance tests for PDF Grid Reconstruction. */
import { propEq } from "@avandar/utils";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { VideoThemeProvider } from "../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { PdfGridReconstruction } from "../presets/PdfGridReconstruction/PdfGridReconstruction";
import { stockContracts } from "../registry/stockContracts";
import { getChartSource } from "./chartSlots.fixtures";
import { GeneralPdfProvenanceFixtures as fixtures } from "./GeneralPdfProvenanceFixtures";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";

const preset = "pdf-grid-reconstruction";
const roughProfile = { roughness: 2, bowing: 2, seed: 1, randomness: 1 };

function _patchSource(
  semantic: Record<string, unknown>,
  font = "figtreeStudio",
  lineHeight = 1.5,
) {
  return getScopedVideoThemeSource({
    outer: getChartSource(font, lineHeight),
    inner: { patches: [{ other: { video: { semantic } } }] },
  });
}

function _hasIssue(
  report: TextFitReport,
  slotId: string,
  reason: string,
  field?: string,
): boolean {
  return report.issues.some((issue) => {
    return (
      issue.slotId === slotId &&
      issue.reason === reason &&
      (field === undefined || issue.field === field)
    );
  });
}

test("pdf grid reconstruction rejects missing glyphs in preflight and checked drawing while keeping structural checks intact", () => {
  const base = stockContracts[preset].defaultInput;
  const badInput = {
    ...base,
    grid: {
      ...base.grid,
      rows: [
        ["界", "12"],
        ["East", "8"],
      ],
    },
  };
  const report = fixtures.report(preset, badInput);
  assert.equal(report.ok, false);
  assert.ok(
    _hasIssue(
      report,
      "grid.source.rows.0.cells.0.lines.0",
      "unsupported-sequence",
    ),
  );
  assert.ok(
    _hasIssue(
      report,
      "grid.result.rows.0.cells.0.lines.0",
      "unsupported-sequence",
    ),
  );
  assert.throws(() => {
    return fixtures.render(preset, badInput);
  }, /grid\.source\.rows\.0\.cells\.0\.lines\.0/);
  [
    {},
    { ...base, extra: true },
    { ...base, signal: "OCR" },
    { ...base, grid: { ...base.grid, rows: [["only-one"], ["East", "8"]] } },
  ].forEach((invalid) => {
    assert.throws(() => {
      return fixtures.slots(preset, invalid);
    });
  });
});

test("pdf grid reconstruction same-input face boundary passes Mono and rejects Figtree in preflight and checked drawing", () => {
  const base = stockContracts[preset].defaultInput;
  const input = {
    ...base,
    grid: {
      columnLabels: ["Site", "Items"],
      rows: [
        ["W".repeat(18), "12"],
        ["East", "8"],
      ],
    },
  };
  const source = (font: string) => {
    return _patchSource(
      { text: { graphic: { data: { size: 14, letterSpacing: 0.35 } } } },
      font,
      1.5,
    );
  };
  const monoReport = fixtures.report(preset, input, source("jetbrainsMono"));
  assert.equal(monoReport.ok, true, JSON.stringify(monoReport.issues));
  const figtreeReport = fixtures.report(preset, input, source("figtreeStudio"));
  assert.equal(figtreeReport.ok, false);
  assert.ok(
    _hasIssue(
      figtreeReport,
      "grid.source.rows.0.cells.0.lines.2",
      "height-overflow",
    ) ||
      _hasIssue(
        figtreeReport,
        "grid.source.rows.0.cells.0.lines.3",
        "height-overflow",
      ),
    JSON.stringify(figtreeReport.issues),
  );
  assert.throws(() => {
    return renderToStaticMarkup(
      createElement(VideoThemeProvider, {
        source: source("figtreeStudio"),
        element: "none",
        children: createElement(PdfGridReconstruction, {
          id: "pdf-face-boundary",
          input,
          frame: 150,
          accent: "#72d5bd",
        }),
      }),
    );
  }, /grid\.source\.rows\.0\.cells\.0\.lines/);
});

test("pdf grid reconstruction enforces tagged-cell inset, intra-cell line clearance, and source page corner radii", () => {
  const base = stockContracts[preset].defaultInput;
  const multiLineInput = {
    ...base,
    signal: "tagged-cells" as const,
    grid: {
      columnLabels: ["Site", "Items"],
      rows: [
        [`${"W".repeat(12)}gggg`, "12"],
        ["East", "8"],
      ],
    },
  };
  const taggedReport = fixtures.report(
    preset,
    multiLineInput,
    _patchSource(
      { text: { graphic: { data: { letterSpacing: 0.25 } } } },
      "figtreeStudio",
      1.5,
    ),
  );
  assert.ok(
    _hasIssue(
      taggedReport,
      "grid.source.rows.0.cells.0.lines.2",
      "height-overflow",
    ),
    JSON.stringify(taggedReport.issues),
  );
  const ruledSameInput = fixtures.report(
    preset,
    { ...multiLineInput, signal: "ruling-lines" as const },
    _patchSource(
      { text: { graphic: { data: { letterSpacing: 0.25 } } } },
      "figtreeStudio",
      1.5,
    ),
  );
  assert.equal(ruledSameInput.ok, true, JSON.stringify(ruledSameInput.issues));

  const largeFontReport = fixtures.report(
    preset,
    {
      ...base,
      signal: "ruling-lines" as const,
      grid: {
        columnLabels: ["Site", "Items"],
        rows: [
          [`${"g".repeat(7)}WW`, "12"],
          ["East", "8"],
        ],
      },
    },
    _patchSource({ text: { graphic: { data: { size: 20 } } } }),
  );
  assert.ok(
    _hasIssue(
      largeFontReport,
      "grid.source.rows.0.cells.0.lines.0",
      "height-overflow",
    ),
    JSON.stringify(largeFontReport.issues),
  );
  assert.ok(
    _hasIssue(
      largeFontReport,
      "grid.source.rows.0.cells.0.lines.1",
      "height-overflow",
    ),
    JSON.stringify(largeFontReport.issues),
  );

  const roundedPageReport = fixtures.report(
    preset,
    base,
    _patchSource({ corner: { chip: 48, scale: 3 } }),
  );
  assert.ok(
    _hasIssue(roundedPageReport, "grid.source.columnLabels.0", "word-overflow"),
    JSON.stringify(roundedPageReport.issues),
  );
});

test("pdf grid reconstruction attributes rough boxes, ruling lines, and optional source links accurately", () => {
  const base = stockContracts[preset].defaultInput;
  const roughBox = fixtures.report(
    preset,
    base,
    _patchSource({ sketch: { box: roughProfile } }),
  );
  [
    "copy.source",
    "copy.result",
    "grid.source.columnLabels.0",
    "grid.result.columnLabels.0",
    "grid.source.rows.0.cells.0.lines.0",
    "grid.result.rows.0.cells.0.lines.0",
  ].forEach((slotId) => {
    assert.ok(
      _hasIssue(roughBox, slotId, "unsupported-geometry", "sketch.box"),
    );
  });

  const roughShapeRuled = fixtures.report(
    preset,
    { ...base, signal: "ruling-lines", showSourceLinks: true },
    _patchSource({ sketch: { shape: roughProfile } }),
  );
  assert.ok(
    _hasIssue(
      roughShapeRuled,
      "grid.source.columnLabels.0",
      "unsupported-geometry",
      "sketch.shape",
    ),
  );
  assert.ok(
    _hasIssue(
      roughShapeRuled,
      "grid.result.rows.0.cells.0.lines.0",
      "unsupported-geometry",
      "sketch.shape",
    ),
  );
  assert.equal(
    roughShapeRuled.issues.some(
      propEq("slotId", "grid.result.rows.0.cells.1.lines.0"),
    ),
    false,
  );

  const roughShapeTaggedNoLinks = fixtures.report(
    preset,
    { ...base, signal: "tagged-cells", showSourceLinks: false },
    _patchSource({ sketch: { shape: roughProfile } }),
  );
  assert.equal(roughShapeTaggedNoLinks.ok, true);
});

test("pdf grid reconstruction preserves vertical heading clearance when evidenceLabel is whitespace-only", () => {
  const base = stockContracts[preset].defaultInput;
  const input = {
    ...base,
    signal: "whitespace" as const,
    evidenceLabel: " ",
    copy: {
      context: "W".repeat(34),
      source: "A",
      result: "B",
    },
  };
  const source = _patchSource(
    { text: { graphic: { data: { weight: "700", letterSpacing: 0.4 } } } },
    "inter",
    4,
  );
  const report = fixtures.report(preset, input, source);
  assert.equal(report.ok, false);
  assert.ok(
    _hasIssue(report, "copy.context", "height-overflow") &&
      _hasIssue(report, "signal.inferredLayout", "height-overflow"),
    JSON.stringify(report.issues),
  );
});

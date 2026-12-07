/** PDF Grid Reconstruction painted spans and twelve-instance coverage. */
import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Motion } from "../../motion";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { makeVideoMotionFromTokens } from "../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import { VideoThemeProvider } from "../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import { getReconstructionColumnXsFromFrame } from "../presets/PdfGridReconstruction/getReconstructionColumnXsFromFrame";
import { GridLiteralCell } from "../presets/PdfGridReconstruction/GridLiteralCell";
import {
  CELL_HEIGHT,
  CELL_LINE_STEP,
  CELL_START_Y,
  CELL_TEXT_BASELINE_OFFSET,
  CELL_TEXT_INSET_X,
  getPdfGridColumnWidth,
} from "../presets/PdfGridReconstruction/PdfGridTextGeometry";
import { stockContracts } from "../registry/stockContracts";
import { getChartSource } from "./chartSlots.fixtures";
import { GeneralFitTextFixtures } from "./GeneralFitTextFixtures";
import { GeneralPdfProvenanceFixtures as fixtures } from "./GeneralPdfProvenanceFixtures";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";

const preset = "pdf-grid-reconstruction";

function _getPdfGridPaint(font: string) {
  const base = stockContracts[preset].defaultInput;
  const input = {
    ...base,
    signal: "whitespace" as const,
    grid: {
      columnLabels: ["Site", "Notes"],
      rows: [
        ["West", "  \t\n A  "],
        ["", "WWWWWWWWWWWWWWWW"],
      ],
    },
  };
  const source = getChartSource(font);
  const motion = makeVideoMotionFromTokens(
    makeResolvedVideoThemeFromSource(source).semantic.motion,
  );
  const report = fixtures.report(preset, input, source);
  assert.equal(report.ok, true, `${font}:${JSON.stringify(report.issues)}`);
  return { input, source, motion, report };
}

type PdfGridPaint = ReturnType<typeof _getPdfGridPaint>;

function _assertSourceHeaderPaint(paint: PdfGridPaint, markup: string) {
  [
    "copy.context",
    "evidenceLabel",
    "signal.inferredLayout",
    "copy.source",
    "copy.result",
    "grid.source.columnLabels.0",
    "grid.source.columnLabels.1",
  ].forEach((slotId) => {
    assertGeospatialSlotPaint(paint.report.layouts[slotId], markup);
  });
}

function _assertSourceCellsPaint(
  paint: PdfGridPaint,
  markup: string,
  frame: number,
) {
  const { input, motion, report } = paint;
  const sourceXs = getReconstructionColumnXsFromFrame({
    input,
    frame,
    isResult: false,
    motion,
  });
  input.grid.rows.forEach((row, rowIndex) => {
    row.forEach((_, columnIndex) => {
      const registration = Motion.ramp({
        frame,
        at:
          56 +
          (rowIndex * input.grid.columnLabels.length + columnIndex) *
            motion.stagger.list,
        dur: motion.scale(19),
        easing: motion.entrance.easing,
      });
      const shiftY = Motion.mix({ t: registration, from: 8, to: 0 });
      const prefix = `grid.source.rows.${rowIndex}.cells.${columnIndex}.lines.`;
      Object.values(report.layouts)
        .filter((entry) => {
          return entry.slot.slotId.startsWith(prefix);
        })
        .forEach((entry, lineIndex) => {
          assertGeospatialSlotPaint(entry, markup, {
            x: sourceXs[columnIndex] + CELL_TEXT_INSET_X,
            y:
              CELL_START_Y +
              rowIndex * CELL_HEIGHT +
              CELL_TEXT_BASELINE_OFFSET +
              shiftY +
              lineIndex * CELL_LINE_STEP,
          });
        });
    });
  });
}

function _assertResultGridPaint(
  paint: PdfGridPaint,
  markup: string,
  frame: number,
) {
  const { input, motion, report } = paint;
  const columnWidth = getPdfGridColumnWidth(input.grid.columnLabels.length);
  const resultXs = getReconstructionColumnXsFromFrame({
    input,
    frame,
    isResult: true,
    motion,
  });
  input.grid.columnLabels.forEach((_, columnIndex) => {
    const header = report.layouts[`grid.result.columnLabels.${columnIndex}`];
    assertGeospatialSlotPaint(header, markup, {
      x: resultXs[columnIndex] + CELL_TEXT_INSET_X,
      y: header.slot.y,
    });
  });
  input.grid.rows.forEach((row, rowIndex) => {
    row.forEach((_, columnIndex) => {
      const prefix = `grid.result.rows.${rowIndex}.cells.${columnIndex}.lines.`;
      Object.values(report.layouts)
        .filter((entry) => {
          return entry.slot.slotId.startsWith(prefix);
        })
        .forEach((entry) => {
          assertGeospatialSlotPaint(entry, markup, {
            x: resultXs[columnIndex] + CELL_TEXT_INSET_X,
            y: entry.slot.y,
          });
        });
    });
  });
  assert.equal(columnWidth, 200);
}

function _assertGridFramePaint(paint: PdfGridPaint, frame: number) {
  const { input, source } = paint;
  const markup = fixtures.render(preset, input, source, frame);
  _assertSourceHeaderPaint(paint, markup);
  _assertSourceCellsPaint(paint, markup, frame);
  if (frame >= 106) {
    _assertResultGridPaint(paint, markup, frame);
  }
  assert.match(markup, /data-literal-underline=""/);
}

test("pdf grid reconstruction checked paint matches Node preflight across fixed, entering, and moving frames", () => {
  (["figtreeStudio", "inter", "jetbrainsMono"] as const).forEach((font) => {
    const paint = _getPdfGridPaint(font);
    [60, 120, 150].forEach((frame) => {
      _assertGridFramePaint(paint, frame);
    });
  });
});

test("pdf grid reconstruction preserves literal case, markers, and normalized headings across all twelve primary face instances", () => {
  const base = stockContracts[preset].defaultInput;
  const input = {
    ...base,
    evidenceLabel: "Line\n  evidence",
    copy: {
      context: "Sample\tpage",
      source: "Source\ngrid",
      result: "Output\tgrid",
    },
    grid: {
      columnLabels: ["Col\nA", "Col\tB"],
      rows: [
        ["a\tB\n", "12"],
        ["", "c\rD "],
      ],
    },
  };
  ["figtreeStudio", "inter", "jetbrainsMono"].forEach((font) => {
    ["400", "500", "600", "700"].forEach((weight) => {
      const source = GeneralFitTextFixtures.source(font, weight, 0.04);
      const report = fixtures.report(preset, input, source);
      assert.equal(
        report.ok,
        true,
        `${font}/${weight}:${JSON.stringify(report.issues)}`,
      );
      const heading = report.layouts["copy.context"];
      assert.ok(heading.profile === "generic");
      assert.equal(heading.style.font.fontId, font);
      assert.equal(heading.style.font.weight, Number(weight));
      assert.equal(heading.layout.lines[0].text, "SAMPLE PAGE");
      const literalCell = report.layouts["grid.source.rows.0.cells.0.lines.0"];
      assert.ok(literalCell.profile === "generic");
      assert.equal(literalCell.style.textTransform, "none");
      assert.equal(literalCell.slot.text, "a\tB\n");
      const markup = fixtures.render(preset, input, source, 150);
      assertGeospatialSlotPaint(heading, markup);
      assertGeospatialSlotPaint(literalCell, markup);
      assert.match(
        markup,
        /data-literal-value="a&#x9;B&#xA;"|data-literal-value="a\tB\n"/,
      );
      assert.match(markup, /data-literal-underline=""/);
    });
  });
});

test("standalone GridLiteralCell wraps generic literal runs with actual font metrics instead of conservative estimates", () => {
  const value = "WWWWWWWWWWWWWWWWWW";
  const monoMarkup = renderToStaticMarkup(
    createElement(VideoThemeProvider, {
      source: getChartSource("jetbrainsMono"),
      element: "none",
      children: createElement(GridLiteralCell, { value, x: 8, y: 17 }),
    }),
  );
  const figtreeMarkup = renderToStaticMarkup(
    createElement(VideoThemeProvider, {
      source: getChartSource("figtreeStudio"),
      element: "none",
      children: createElement(GridLiteralCell, { value, x: 8, y: 17 }),
    }),
  );
  const monoLines = [
    ...monoMarkup.matchAll(/data-literal-value="([^"]*)"/g),
  ].map(([, line]) => {
    return line;
  });
  const figtreeLines = [
    ...figtreeMarkup.matchAll(/data-literal-value="([^"]*)"/g),
  ].map(([, line]) => {
    return line;
  });
  assert.equal(monoLines.join(""), value);
  assert.equal(figtreeLines.join(""), value);
  assert.ok(monoLines.length < figtreeLines.length);
});

import { match } from "ts-pattern";
import { toPdfSafeText } from "@/views/GisApp/export/toPdfSafeText/toPdfSafeText";
import type { AvaMapConfig } from "$/models/AvaMap/AvaMapConfig/AvaMapConfig";
import type { ExportPdfInput } from "@/views/GisApp/export/composeExportPdf/composeExportPdf";
import type { ExportFeatureTableText } from "@/views/GisApp/export/composeExportPdf/drawExportFeatureTable/drawExportFeatureTable";
import type { ExportLegendEntry } from "@/views/GisApp/export/composeExportPdf/drawExportLegend/drawExportLegend";
import type { jsPDF } from "jspdf";

/** A millimetre rectangle on the printed page. */
export type ExportRectMm = Readonly<{
  x: number;
  y: number;
  width: number;
  height: number;
}>;

/** Page background hex color, hardcoded regardless of the app theme. */
export const EXPORT_PDF_PAGE_BACKGROUND = "#ffffff";

/** Text and stroke ink hex color, hardcoded regardless of the app theme. */
export const EXPORT_PDF_INK_COLOR = "#111111";

/** Header title font size, in points. */
export const EXPORT_PDF_TITLE_FONT_SIZE_PT = 16;

/** Body font size, in points, used for every non-title PDF band. */
export const EXPORT_PDF_BODY_FONT_SIZE_PT = 9;

/** Vertical gap between stacked text lines within a band, in millimetres. */
const LINE_GAP_MM = 5;

/** Paints the page's light background over the full sheet. */
export function paintExportPdfBackground(
  document: jsPDF,
  pageMm: Readonly<{ width: number; height: number }>,
): void {
  document.setFillColor(EXPORT_PDF_PAGE_BACKGROUND);
  document.rect(0, 0, pageMm.width, pageMm.height, "F");
}

/** Draws the title, subtitle, workspace name, and production date. */
export function drawExportPdfHeader(
  document: jsPDF,
  options: Readonly<{ block: ExportRectMm; input: ExportPdfInput }>,
): void {
  const { block, input } = options;
  document.setTextColor(EXPORT_PDF_INK_COLOR);
  document.setFontSize(EXPORT_PDF_TITLE_FONT_SIZE_PT);
  if (input.text.title !== undefined) {
    document.text(
      toPdfSafeText(input.text.title),
      block.x,
      block.y + LINE_GAP_MM,
    );
  }
  document.setFontSize(EXPORT_PDF_BODY_FONT_SIZE_PT);
  const lines = [
    input.text.subtitle,
    input.workspaceName,
    input.producedAtLabel,
  ].filter((line): line is string => {
    return line !== undefined;
  });
  lines.forEach((line, index) => {
    document.text(
      toPdfSafeText(line),
      block.x,
      block.y + LINE_GAP_MM * (2 + index),
    );
  });
}

/** Draws the footer's source line, disclaimer, and filter readout. */
export function drawExportPdfFooter(
  document: jsPDF,
  options: Readonly<{ block: ExportRectMm; input: ExportPdfInput }>,
): void {
  const { block, input } = options;
  const lines = [
    input.text.sourceLine,
    input.disclaimer,
    ...input.filterReadoutLines,
  ];
  document.setTextColor(EXPORT_PDF_INK_COLOR);
  document.setFontSize(EXPORT_PDF_BODY_FONT_SIZE_PT);
  lines.forEach((line, index) => {
    document.text(
      toPdfSafeText(line),
      block.x,
      block.y + LINE_GAP_MM * (1 + index),
    );
  });
}

/** Draws the page number label at the footer's trailing edge, when shown. */
export function drawExportPdfPageNumber(
  document: jsPDF,
  options: Readonly<{
    block: ExportRectMm;
    input: ExportPdfInput;
    page: number;
    total: number;
  }>,
): void {
  const { block, input, page, total } = options;
  if (total <= 1) {
    return;
  }
  document.setTextColor(EXPORT_PDF_INK_COLOR);
  document.setFontSize(EXPORT_PDF_BODY_FONT_SIZE_PT);
  document.text(
    toPdfSafeText(input.pageNumberLabel({ page, total })),
    block.x,
    block.y + block.height,
  );
}

/** Draws one legend swatch at its reflowed position. */
function _drawLegendSwatch(
  options: Readonly<{
    document: jsPDF;
    entry: ExportLegendEntry;
    xMm: number;
    yMm: number;
  }>,
): void {
  const { document, entry, xMm, yMm } = options;
  const swatchSizeMm = 4;
  match(entry.swatch)
    .with({ type: "fill" }, (swatch) => {
      document.setFillColor(swatch.color);
      document.rect(xMm, yMm, swatchSizeMm, swatchSizeMm, "F");
    })
    .with({ type: "line" }, (swatch) => {
      document.setDrawColor(swatch.color);
      document.setLineDashPattern(swatch.isDashed ? [1, 1] : [], 0);
      document.line(
        xMm,
        yMm + swatchSizeMm / 2,
        xMm + swatchSizeMm,
        yMm + swatchSizeMm / 2,
      );
    })
    .with({ type: "circle" }, (swatch) => {
      document.setFillColor(swatch.color);
      const radiusMm = Math.min(2, Math.max(0.8, swatch.radiusPx / 20));
      document.circle(
        xMm + swatchSizeMm / 2,
        yMm + swatchSizeMm / 2,
        radiusMm,
        "F",
      );
    })
    .exhaustive();
}

/** Draws every legend row's swatch and label. */
function _drawLegendRows(
  options: Readonly<{
    document: jsPDF;
    rows: ReadonlyArray<{ entry: ExportLegendEntry; xMm: number; yMm: number }>;
  }>,
): void {
  const { document, rows } = options;
  document.setFontSize(EXPORT_PDF_BODY_FONT_SIZE_PT);
  rows.forEach((row) => {
    _drawLegendSwatch({
      document,
      entry: row.entry,
      xMm: row.xMm,
      yMm: row.yMm,
    });
    document.setTextColor(EXPORT_PDF_INK_COLOR);
    document.text(toPdfSafeText(row.entry.label), row.xMm + 6, row.yMm + 3.5);
  });
}

/** Draws the north arrow at the legend block's foot or right, when shown. */
function _drawNorthArrow(
  options: Readonly<{
    document: jsPDF;
    block: ExportRectMm;
    layout: AvaMapConfig.ExportLayout;
  }>,
): void {
  const { document, block, layout } = options;
  if (!layout.northArrow) {
    return;
  }
  const x = block.x + block.width / 2;
  const yBase = block.y + block.height - 4;
  document.setDrawColor(EXPORT_PDF_INK_COLOR);
  document.line(x, yBase, x, yBase - 6);
  document.setTextColor(EXPORT_PDF_INK_COLOR);
  document.setFontSize(EXPORT_PDF_BODY_FONT_SIZE_PT);
  document.text("N", x + 2, yBase - 6);
}

/** Draws the scale bar's label at the legend block's foot, when shown. */
function _drawScaleBar(
  options: Readonly<{
    document: jsPDF;
    block: ExportRectMm;
    layout: AvaMapConfig.ExportLayout;
    scaleLabel: string | undefined;
  }>,
): void {
  const { document, block, layout, scaleLabel } = options;
  if (!layout.scaleBar || scaleLabel === undefined) {
    return;
  }
  document.setTextColor(EXPORT_PDF_INK_COLOR);
  document.setFontSize(EXPORT_PDF_BODY_FONT_SIZE_PT);
  document.text(toPdfSafeText(scaleLabel), block.x, block.y + block.height - 1);
}

/**
 * Draws the legend (rows plus north arrow and scale bar) into the given
 * block, assuming its entries already fit that block.
 */
export function drawExportPdfLegendBlock(
  document: jsPDF,
  options: Readonly<{
    block: ExportRectMm;
    rows: ReadonlyArray<{ entry: ExportLegendEntry; xMm: number; yMm: number }>;
    layout: AvaMapConfig.ExportLayout;
    scaleLabel: string | undefined;
  }>,
): void {
  const { block, rows, layout, scaleLabel } = options;
  _drawLegendRows({ document, rows });
  _drawNorthArrow({ document, block, layout });
  _drawScaleBar({ document, block, layout, scaleLabel });
}

/** Prints laid-out table text, bold for the header row. */
export function drawExportPdfFeatureTableTexts(
  document: jsPDF,
  texts: readonly ExportFeatureTableText[],
): void {
  document.setTextColor(EXPORT_PDF_INK_COLOR);
  document.setFontSize(EXPORT_PDF_BODY_FONT_SIZE_PT);
  texts.forEach((text) => {
    document.setFont("helvetica", text.isHeader ? "bold" : "normal");
    document.text(text.text, text.xMm, text.yMm);
  });
  document.setFont("helvetica", "normal");
}

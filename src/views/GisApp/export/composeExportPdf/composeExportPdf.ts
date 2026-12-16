import { jsPDF } from "jspdf";
import {
  EXPORT_PDF_BODY_FONT_SIZE_PT,
  EXPORT_PDF_INK_COLOR,
  drawExportPdfFeatureTableTexts,
  drawExportPdfFooter,
  drawExportPdfHeader,
  drawExportPdfLegendBlock,
  drawExportPdfPageNumber,
  paintExportPdfBackground,
} from "@/views/GisApp/export/composeExportPdf/composeExportPdfPrimitives";
import { createPdfTextMeasurer } from "@/views/GisApp/export/composeExportPdf/createPdfTextMeasurer/createPdfTextMeasurer";
import { drawExportFeatureTable } from "@/views/GisApp/export/composeExportPdf/drawExportFeatureTable/drawExportFeatureTable";
import { drawExportLegend } from "@/views/GisApp/export/composeExportPdf/drawExportLegend/drawExportLegend";
import { DisputedBoundary } from "@/views/GisApp/layers/DisputedBoundary/DisputedBoundary";
import type { AvaMapConfig } from "$/models/AvaMap/AvaMapConfig/AvaMapConfig";
import type { ExportRectMm } from "@/views/GisApp/export/composeExportPdf/composeExportPdfPrimitives";
import type {
  ExportFeatureTable,
  ExportFeatureTablePage,
} from "@/views/GisApp/export/composeExportPdf/drawExportFeatureTable/drawExportFeatureTable";
import type { ExportLegendEntry } from "@/views/GisApp/export/composeExportPdf/drawExportLegend/drawExportLegend";
import type { ExportPageGeometry } from "@/views/GisApp/export/ExportPageLayout/ExportPageLayout";
import type { ExportFurnitureText } from "@/views/GisApp/export/getExportFurnitureText/getExportFurnitureText";

/** Everything the page prints, already resolved. */
export type ExportPdfInput = {
  canvas: HTMLCanvasElement;
  page: ExportPageGeometry;
  layout: AvaMapConfig.ExportLayout;
  text: ExportFurnitureText;
  workspaceName: string;
  disclaimer: string;
  filterReadoutLines: readonly string[];
  legendEntries: readonly ExportLegendEntry[];
  hasDrawnDisputedFeature: boolean;
  disputedLegendLabel: string;
  scaleLabel: string | undefined;
  producedAtLabel: string;
  filename: string;
  pageNumberLabel: (options: { page: number; total: number }) => string;
  /** The feature list printed after the map, or unset for none. */
  featureTable: ExportFeatureTable | undefined;
};

/**
 * Appends the locked disputed row, when required, as the legend's last
 * entry. It is reflowed by `drawExportLegend` like any other entry, so it is
 * never dropped by the fitting logic.
 */
function _getLegendEntries(
  input: Readonly<ExportPdfInput>,
): ExportLegendEntry[] {
  if (!input.hasDrawnDisputedFeature) {
    return [...input.legendEntries];
  }
  return [
    ...input.legendEntries,
    {
      label: input.disputedLegendLabel,
      swatch: {
        type: "line",
        color: DisputedBoundary.casingColors.light,
        isDashed: true,
      },
    },
  ];
}

/** The header-to-footer rectangle every page after the map page prints in. */
function _getFullPageBlock(page: ExportPageGeometry): ExportRectMm {
  return {
    x: page.headerMm.x,
    y: page.headerMm.y,
    width: page.headerMm.width,
    height: page.footerMm.y - page.headerMm.y,
  };
}

/**
 * Draws the header, map image, footer, and (when the legend fits) the
 * legend block onto the current page.
 */
function _composePrimaryPage(
  options: Readonly<{
    document: jsPDF;
    input: ExportPdfInput;
    fit: ReturnType<typeof drawExportLegend>;
    totalPages: number;
  }>,
): void {
  const { document, input, fit, totalPages } = options;
  paintExportPdfBackground(document, input.page.pageMm);
  drawExportPdfHeader(document, { block: input.page.headerMm, input });
  document.addImage(
    input.canvas.toDataURL("image/png"),
    "PNG",
    input.page.mapFrameMm.x,
    input.page.mapFrameMm.y,
    input.page.mapFrameMm.width,
    input.page.mapFrameMm.height,
  );
  if (fit.fitsOnPage) {
    drawExportPdfLegendBlock(document, {
      block: input.page.legendMm,
      rows: fit.rows,
      layout: input.layout,
      scaleLabel: input.scaleLabel,
    });
  }
  drawExportPdfFooter(document, { block: input.page.footerMm, input });
  drawExportPdfPageNumber(document, {
    block: input.page.footerMm,
    input,
    page: 1,
    total: totalPages,
  });
}

/**
 * Adds a second page sized to the full header-to-footer span and redraws
 * the legend there, in full, when it did not fit alongside the map.
 */
function _composeOverflowPage(
  options: Readonly<{
    document: jsPDF;
    input: ExportPdfInput;
    entries: readonly ExportLegendEntry[];
    totalPages: number;
  }>,
): void {
  const { document, input, entries, totalPages } = options;
  document.addPage();
  paintExportPdfBackground(document, input.page.pageMm);
  const fullPageBlock = _getFullPageBlock(input.page);
  const fullFit = drawExportLegend({ block: fullPageBlock, entries });
  if (!fullFit.fitsOnPage) {
    throw new Error("The export legend does not fit on a page");
  }
  drawExportPdfLegendBlock(document, {
    block: fullPageBlock,
    rows: fullFit.rows,
    layout: input.layout,
    scaleLabel: input.scaleLabel,
  });
  drawExportPdfFooter(document, { block: input.page.footerMm, input });
  drawExportPdfPageNumber(document, {
    block: input.page.footerMm,
    input,
    page: 2,
    total: totalPages,
  });
}

/** Lays the feature list out at the body font size, or no pages when unset. */
function _layoutFeatureTable(
  options: Readonly<{
    document: jsPDF;
    input: Readonly<ExportPdfInput>;
  }>,
): ExportFeatureTablePage[] {
  const { document, input } = options;
  if (input.featureTable === undefined) {
    return [];
  }
  return drawExportFeatureTable({
    block: _getFullPageBlock(input.page),
    table: input.featureTable,
    measurer: createPdfTextMeasurer({
      document,
      fontSizePt: EXPORT_PDF_BODY_FONT_SIZE_PT,
    }),
  });
}

type ComposeFeatureTablePageOptions = {
  document: jsPDF;
  input: ExportPdfInput;
  tablePage: ExportFeatureTablePage;
  pageNumber: number;
  totalPages: number;
};

/** Adds one feature table page with its header rule, footer, and number. */
function _composeFeatureTablePage(
  options: Readonly<ComposeFeatureTablePageOptions>,
): void {
  const { document, input, tablePage, pageNumber, totalPages } = options;
  const block = _getFullPageBlock(input.page);
  document.addPage();
  paintExportPdfBackground(document, input.page.pageMm);
  drawExportPdfFeatureTableTexts(document, tablePage.texts);
  document.setDrawColor(EXPORT_PDF_INK_COLOR);
  document.setLineDashPattern([], 0);
  document.line(
    block.x,
    tablePage.headerRuleYMm,
    block.x + block.width,
    tablePage.headerRuleYMm,
  );
  drawExportPdfFooter(document, { block: input.page.footerMm, input });
  drawExportPdfPageNumber(document, {
    block: input.page.footerMm,
    input,
    page: pageNumber,
    total: totalPages,
  });
}

/**
 * Composes the map snapshot and furniture into a PDF and saves it.
 *
 * Every displayable string arrives already localized: this module runs
 * outside React and must not reach for a Lingui hook. The page is always
 * painted with hardcoded light surfaces, regardless of the app's theme.
 *
 * The map frame is drawn at `input.page.mapFrameMm` no matter how the legend
 * fits, so it is never shrunk. When the legend's entries do not fit
 * `input.page.legendMm`, the whole legend (never a truncated slice of it)
 * moves to a second page sized to the full header-to-footer span. A feature
 * list, when set, follows on as many pages as it needs. Every page carries
 * the footer, since a field team may print only the list, and every page is
 * numbered "Page n of N" once there is more than one. `document.save()` is
 * the last call in the happy path, so a throw anywhere above it leaves no
 * file written.
 */
export async function composeExportPdf(
  input: Readonly<ExportPdfInput>,
): Promise<void> {
  const entries = _getLegendEntries(input);
  const fit = drawExportLegend({ block: input.page.legendMm, entries });
  const document = new jsPDF({
    unit: "mm",
    format: input.layout.paper,
    orientation: input.layout.orientation,
  });
  document.setProperties({ title: input.text.title ?? "" });
  const tablePages = _layoutFeatureTable({ document, input });
  const overflowPageCount = fit.fitsOnPage ? 0 : 1;
  const totalPages = 1 + overflowPageCount + tablePages.length;

  _composePrimaryPage({ document, input, fit, totalPages });
  if (!fit.fitsOnPage) {
    _composeOverflowPage({ document, input, entries, totalPages });
  }
  tablePages.forEach((tablePage, tablePageIndex) => {
    _composeFeatureTablePage({
      document,
      input,
      tablePage,
      pageNumber: 2 + overflowPageCount + tablePageIndex,
      totalPages,
    });
  });

  document.save(input.filename);
}

import { existsSync } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
import { extractPageGeometry } from "../extractPageGeometry/extractPageGeometry";
import { loadPdfDocument } from "../loadPdfDocument/loadPdfDocument";
import type { BBox, ExtractedTable, PageGeometry } from "../pdfSniff.types";

const GATE_DIR = "public/test-data/pdf/gate";

/** Path to the OCHA Sudan Cholera Operational Update gate PDF. */
export const OCHA = `${GATE_DIR}/ocha-sudan-cholera-update-2025-07-03.pdf`;

/** Path to the IMC Sudan Cholera SitRep #1 gate PDF (gitignored). */
export const IMC = `${GATE_DIR}/imc-sudan-cholera-sitrep-1.pdf`;

/** Path to the committed IMC page-1 geometry JSON snapshot. */
export const IMC_GEOMETRY = `${GATE_DIR}/imc-sudan-cholera-sitrep-1.geometry.json`;

/**
 * The IMC page-1 geometry, committed so that the extraction assertions run
 * on a checkout where the PDF itself is absent.
 */
export type CommittedGeometry = {
  sourcePdfSha256: string;
  info: Record<string, unknown>;
  page1: PageGeometry;
};

/** Whether the optional gitignored IMC PDF is present in this checkout. */
export const IMC_PDF_PRESENT = existsSync(IMC);

/** Extracts page geometry for a 1-based page number of a local PDF. */
export async function pageOf(
  path: string,
  pageNumber: number,
): Promise<PageGeometry> {
  const bytes = await readFile(path);
  const doc = await loadPdfDocument(new Uint8Array(bytes));
  const page = await doc.getPage(pageNumber);
  const geometry = await extractPageGeometry({
    page: page,
    pageIndex: pageNumber - 1,
  });
  await doc.destroy();
  return geometry;
}

/** Reads the PDF info dictionary for a local PDF. */
export async function infoOf(path: string): Promise<Record<string, unknown>> {
  const bytes = await readFile(path);
  const doc = await loadPdfDocument(new Uint8Array(bytes));
  const { info } = await doc.getMetadata();
  await doc.destroy();
  return info as Record<string, unknown>;
}

/** Reads the committed IMC page-1 geometry snapshot from disk. */
export async function committedImcGeometry(): Promise<CommittedGeometry> {
  return JSON.parse(await readFile(IMC_GEOMETRY, "utf8")) as CommittedGeometry;
}

/**
 * Rewrites font names to `font-0`, `font-1`, ... in order of first
 * appearance so committed geometry snapshots are deterministic across runs.
 */
export function canonicalFonts(page: PageGeometry): PageGeometry {
  const names = new Map<string, string>();
  return {
    ...page,
    textItems: page.textItems.map((item) => {
      const existing = names.get(item.fontName);
      const name = existing ?? `font-${names.size}`;
      names.set(item.fontName, name);
      return { ...item, fontName: name };
    }),
  };
}

/** The rows an extractor produced, with its header row removed. */
export function dataRows(
  table: ExtractedTable,
): ReadonlyArray<readonly string[]> {
  return table.cells.slice(table.headerRows);
}

/** Data rows indexed by their first column, for order-independent checks. */
export function byLabel(table: ExtractedTable): Record<string, string> {
  return Object.fromEntries(
    dataRows(table).map((row) => {
      return [row[0] ?? "", row[1] ?? ""];
    }),
  );
}

/** The distinct data rows any flag points at. A region flag is not a row. */
export function flaggedRowIndices(table: ExtractedTable): ReadonlySet<number> {
  return new Set(
    table.flags
      .filter((flag) => {
        return flag.rowIndex >= 0;
      })
      .map((flag) => {
        return flag.rowIndex;
      }),
  );
}

/** Regenerates the committed IMC geometry snapshot when requested via env. */
export async function maybeUpdateImcGateGeometry(): Promise<void> {
  if (process.env["UPDATE_GATE_GEOMETRY"] === undefined || !IMC_PDF_PRESENT) {
    return;
  }
  const { createHash } = await import("node:crypto");
  const regenerated: CommittedGeometry = {
    sourcePdfSha256: createHash("sha256")
      .update(await readFile(IMC))
      .digest("hex"),
    info: await infoOf(IMC),
    page1: canonicalFonts(await pageOf(IMC, 1)),
  };
  await writeFile(IMC_GEOMETRY, `${JSON.stringify(regenerated, null, 2)}\n`);
  console.warn(`[merge gate] rewrote ${IMC_GEOMETRY}`);
}

/** The choropleth panel on OCHA page 1, excluding legend and title. */
export const OCHA_MAP: BBox = [305, 450, 570, 615];

/** The three KPI tiles on OCHA page 1: cases, deaths, case fatality rate. */
export const OCHA_TILES: BBox = [330, 272, 580, 325];

/** The funding-by-pillar bar chart on OCHA page 3. */
export const OCHA_BARS: BBox = [300, 300, 570, 440];

/** The weekly cholera cases trend chart at the foot of OCHA page 1. */
export const OCHA_TREND: BBox = [30, 55, 570, 215];

/** Response pillars left column on OCHA page 2. */
export const OCHA_PILLARS_PAGE2_LEFT: BBox = [30, 40, 295, 790];

/** Response pillars right column on OCHA page 2. */
export const OCHA_PILLARS_PAGE2_RIGHT: BBox = [298, 40, 570, 790];

/** Response pillars left column on OCHA page 3. */
export const OCHA_PILLARS_PAGE3_LEFT: BBox = [30, 690, 295, 800];

/**
 * Every cumulative death count printed on the choropleth, read off the map by
 * hand. KNOWN DEFECT pinned deliberately: North Kordofan's key is
 * "NORTH KORDOFAN Khartoum" due to the adjacent city annotation.
 */
export const OCHA_MAP_DEATHS: Readonly<Record<string, string>> = {
  "RED SEA": "25",
  NORTHERN: "29",
  "RIVER NILE": "83",
  "NORTH DARFUR": "1",
  KASSALA: "200",
  KHARTOUM: "408",
  GEDAREF: "225",
  "AJ JAZIRAH": "238",
  "NORTH KORDOFAN Khartoum": "224",
  "WEST KORDOFAN": "1",
  SENNAR: "202",
  "WHITE NILE": "432",
  "EAST DARFUR": "15",
  "SOUTH KORDOFAN": "11",
  "BLUE NILE": "6",
  "SOUTH DARFUR": "24",
};

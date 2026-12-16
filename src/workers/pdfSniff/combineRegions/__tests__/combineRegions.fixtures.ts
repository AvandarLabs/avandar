import { expect } from "vitest";
import { combineRegions } from "../combineRegions";
import type { ExtractedTable } from "../../pdfSniff.types";
import type { CombinedTable } from "../combineRegions";

/** Shared document metadata fixture for combineRegions tests. */
export const DOC = {
  /** Title used by the combine regions test assertions. */
  title: "Sudan Cholera Operational Update",
  /** Organisation used by the combine regions test assertions. */
  organisation: "OCHA",
  /** Report number used by the combine regions test assertions. */
  reportNumber: null,
  /** Published at used by the combine regions test assertions. */
  publishedAt: "2025-07-03",
};

/** Header row for repeating-blocks pillar tables. */
export const PILLAR_HEADER = ["number", "heading", "Responses", "Challenges"];

/** Builds an ExtractedTable fixture with default provenance and headerRows. */
export function createExtractedTable(
  regionId: string,
  cells: ReadonlyArray<readonly string[]>,
): ExtractedTable {
  return {
    regionId,
    cells,
    headerRows: 1,
    flags: [],
    extractedBy: "rules",
    rowProvenance: cells.slice(1).map(() => {
      return { page: 0, bbox: [0, 0, 1, 1] as const };
    }),
  };
}

/** Looks a column up by name, as the review grid would. */
export function columnOf(result: CombinedTable, name: string): number {
  const index = result.cells[0]!.indexOf(name);
  expect(index).toBeGreaterThanOrEqual(0);
  return index;
}

/** Combines a pillars row with an unrelated region, forcing observations. */
export function pillarsWith(pillarRow: readonly string[]): CombinedTable {
  const result = combineRegions({
    tables: [
      createExtractedTable("pillars", [PILLAR_HEADER, pillarRow]),
      createExtractedTable("kpi", [
        ["label", "value"],
        ["Cases", "83000"],
      ]),
    ],
    regionLabels: { pillars: "Response pillars", kpi: "Headline figures" },
    documentMetadata: DOC,
  });

  expect(result.outputMode).toBe("observations");
  return result;
}

/** Filters combined observation rows belonging to the pillars region. */
export function rowsFromPillars(
  result: CombinedTable,
): ReadonlyArray<readonly string[]> {
  const labelIndex = columnOf(result, "region_label");
  return result.cells.slice(1).filter((row) => {
    return row[labelIndex] === "Response pillars";
  });
}

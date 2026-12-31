/** The blocks of the page the page filter specs open, and finding them. */
import { BEDS_FILE, CASES_FILE, CLINICS_FILE } from "./pageFilterRowsHelpers";
import type { Locator, Page } from "@playwright/test";

/** What a spec writes to the workspace before it opens the page. */
export type SeededPageFilterData = {
  workspaceId?: string;
  mapId?: string;

  /** The id of the dataset imported from each file. */
  datasetIds: Record<string, string>;
};

/** The id of each block of that page. */
export const PAGE_FILTER_BLOCK_IDS = {
  /** Total cases number. */
  total: crypto.randomUUID(),
  /** Cases by month chart. */
  months: crypto.randomUUID(),
  /** Share of cases chart. */
  shares: crypto.randomUUID(),
  /** Beds by county chart. */
  beds: crypto.randomUUID(),
  /** Doses by clinic chart. */
  doses: crypto.randomUUID(),
  /** Case locations map. */
  map: crypto.randomUUID(),
};

function _makeChart(
  options: Readonly<{
    id: string;
    name: string;
    sql: string;
    vizConfig: object;
  }>,
): object {
  const { id, name, sql, vizConfig } = options;
  return {
    type: "gadget",
    id,
    kind: "chart",
    name,
    settings: {
      query: { sql },
      columns: { keyedBy: "columnName", vizConfig },
    },
  };
}

/** The number and charts over the cases. */
function _makeCaseBlocks(cases: string): object[] {
  return [
    {
      type: "gadget",
      id: PAGE_FILTER_BLOCK_IDS.total,
      kind: "number",
      name: "Total cases",
      settings: {
        query: { sql: `SELECT SUM("cases") AS "cases" FROM "${cases}"` },
      },
    },
    _makeChart({
      id: PAGE_FILTER_BLOCK_IDS.months,
      name: "Cases by month",
      sql:
        `SELECT "date", SUM("cases") AS "cases" FROM "${cases}" ` +
        `GROUP BY "date" ORDER BY "date"`,
      vizConfig: { vizType: "table" },
    }),
    _makeChart({
      id: PAGE_FILTER_BLOCK_IDS.shares,
      name: "Share of cases",
      sql:
        `SELECT "county", SUM("cases") * 100.0 / SUM(SUM("cases")) OVER () ` +
        `AS "share" FROM "${cases}" GROUP BY "county" ORDER BY "county"`,
      vizConfig: {
        vizType: "bar",
        xAxisKey: "county",
        series: [{ renderAs: "bar", key: "share" }],
        withLegend: false,
      },
    }),
  ];
}

/** The blocks over data that a filter on the cases does not target. */
function _makeOtherBlocks({
  datasetIds,
  mapId,
}: Readonly<SeededPageFilterData>): object[] {
  return [
    _makeChart({
      id: PAGE_FILTER_BLOCK_IDS.beds,
      name: "Beds by county",
      sql:
        `SELECT "county", SUM("beds") AS "beds" ` +
        `FROM "${datasetIds[BEDS_FILE]}" ` +
        `GROUP BY "county" ORDER BY "county"`,
      vizConfig: { vizType: "table" },
    }),
    _makeChart({
      id: PAGE_FILTER_BLOCK_IDS.doses,
      name: "Doses by clinic",
      sql:
        `SELECT "clinic", SUM("doses") AS "doses" ` +
        `FROM "${datasetIds[CLINICS_FILE]}" ` +
        `GROUP BY "clinic" ORDER BY "clinic"`,
      vizConfig: { vizType: "table" },
    }),
    {
      type: "gadget",
      id: PAGE_FILTER_BLOCK_IDS.map,
      kind: "map",
      name: "Where cases are",
      settings: {
        mapId,
        view: { type: "saved" },
        showLegend: true,
        isInteractive: true,
      },
    },
  ];
}

/** The blocks of the page the page filter specs open. */
export function makePageFilterBlocks(
  seeded: Readonly<SeededPageFilterData>,
): object[] {
  return [
    ..._makeCaseBlocks(seeded.datasetIds[CASES_FILE]!),
    ..._makeOtherBlocks(seeded),
  ];
}

/** One block of the page, by what it shows. */
export function getPageFilterBlock({
  page,
  name,
}: {
  page: Page;
  name: keyof typeof PAGE_FILTER_BLOCK_IDS;
}): Locator {
  return page.locator(`[data-tile-id="${PAGE_FILTER_BLOCK_IDS[name]}"]`);
}

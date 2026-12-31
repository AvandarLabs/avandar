/** The datasets, filter, blocks and loads of the page filter tests. */
import { QueryResult } from "$/models/queries/QueryResult/QueryResult";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";

/** The dataset the filter targets. */
export const A = "00000000-0000-4000-8000-000000000001";

/** A dataset the filter does not target. */
export const B = "00000000-0000-4000-8000-000000000002";

/** A page filter by county, with nothing chosen. */
export const COUNTY = {
  id: "county",
  label: "County",
  targets: [{ datasetId: A, columnName: "county" }],
  mode: "select_multi",
  options: [],
  defaults: [],
} satisfies DataPageDocument.Filter;

/** A load that brought back one row. */
export const READY = {
  /** Indicates the query returned data. */
  status: "ready",
  /** The query result with one county row. */
  result: {
    type: "rows",
    rows: {
      ...QueryResult.makeEmpty(),
      columns: [{ name: "county", dataType: "varchar" }],
      data: [{}],
      numRows: 1,
    },
  },
} as const;

/** A load that failed. */
export const FAILED = {
  /** Indicates the query could not return data. */
  status: "unavailable",
  /** Distinguishes a failed query from deleted or restricted data. */
  reason: "failed",
} as const;

/** The fields of the two datasets. */
export const FIELDS = {
  /** Field names keyed by dataset ID. */
  datasets: { [A]: ["county"], [B]: ["district"] },
  /** No case types are used in these fixtures. */
  caseTypes: {},
};

/** A chart block that counts the rows of one dataset. */
export function makeChart({
  id,
  datasetId,
}: {
  id: string;
  datasetId: string;
}): DataPageDocument.GadgetBlock {
  return {
    id,
    type: "gadget",
    kind: "chart",
    settings: {
      query: { sql: `SELECT count(*) AS n FROM "${datasetId}"` },
      columns: { keyedBy: "columnName", vizConfig: { vizType: "table" } },
    },
  };
}

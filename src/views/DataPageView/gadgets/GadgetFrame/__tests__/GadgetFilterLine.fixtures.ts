/** The datasets, filters and blocks that the filter line's tests share. */
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";

type SelectFilter = Extract<
  DataPageDocument.Filter,
  { mode: "select_single" | "select_multi" }
>;

/** The dataset the filters target. */
export const A = "00000000-0000-4000-8000-000000000001";

/** A dataset with no field of a filter's name. */
export const B = "00000000-0000-4000-8000-000000000002";

/** A dataset with such a field that no filter targets. */
export const C = "00000000-0000-4000-8000-000000000003";

/** A page filter by county, which starts at one county. */
export const COUNTY: SelectFilter = {
  id: "county",
  label: "County",
  targets: [{ datasetId: A, columnName: "county" }],
  mode: "select_multi",
  options: [],
  defaults: ["Kern"],
};

/** A page filter by month, which starts at one month. */
export const MONTH: SelectFilter = {
  id: "month",
  label: "Month",
  targets: [{ datasetId: A, columnName: "month" }],
  mode: "select_multi",
  options: [],
  defaults: ["May"],
};

/** The county filter as a block's own. */
export const OWN_COUNTY: SelectFilter = { ...COUNTY, id: "own" };

/** The fields of each of the three datasets. */
export const FIELDS = {
  /** Field names keyed by dataset ID. */
  datasets: {
    [A]: ["county", "month", "cases"],
    [B]: ["beds"],
    [C]: ["County", "beds"],
  },
  /** No case types are used in these fixtures. */
  caseTypes: {},
};

/** A chart block that counts the rows of one dataset. */
export function makeChart({
  datasetId,
  changes = {},
  sql = `SELECT count(*) AS n FROM "${datasetId}"`,
}: {
  datasetId: string;
  changes?: Partial<DataPageDocument.GadgetBlock>;
  sql?: string;
}): DataPageDocument.GadgetBlock {
  return {
    id: "chart",
    type: "gadget",
    kind: "chart",
    settings: {
      query: { sql },
      columns: { keyedBy: "columnName", vizConfig: { vizType: "table" } },
    },
    ...changes,
  };
}

/** A map block, which follows no filter. */
export const MAP: DataPageDocument.GadgetBlock = {
  id: "map",
  type: "gadget",
  kind: "map",
  settings: {
    mapId: "00000000-0000-4000-8000-00000000000a",
    view: { type: "saved" },
    showLegend: true,
    isInteractive: true,
  },
};

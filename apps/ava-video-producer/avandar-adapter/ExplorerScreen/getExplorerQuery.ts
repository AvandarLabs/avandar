import { Model } from "@avandar/models";
import { EXPLORER_SELECTED_COLUMNS } from "../Explorer.constants";
import { emptyFilter } from "./ExplorerTimeline";
import type { StructuredQuery } from "$/models/queries/StructuredQuery/StructuredQuery";
/** Construct the fixture query used by native sorting and limit controls. */
export function getExplorerQuery({
  filters,
}: Readonly<{
  filters: StructuredQuery.FilterGroup;
}>): StructuredQuery.Partial {
  /* oxlint-disable-next-line avandar/no-double-assertion --
     The fixture sets only the query columns, filters, having, joins and limit
     that the native sort and limit controls use. PartialStructuredQuery also
     requires id and dataSource, which Model.make does not return here, so no
     single assertion compiles. */
  return Model.make("StructuredQuery", {
    queryColumns: EXPLORER_SELECTED_COLUMNS,
    aggregations: {},
    filters,
    having: emptyFilter,
    joins: [],
    limit: undefined,
  }) as unknown as StructuredQuery.Partial;
}

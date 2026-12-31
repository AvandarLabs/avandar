import { useState } from "react";
import { BlockFilterScope } from "$/models/DataPage/filters/BlockFilterScope/BlockFilterScope";
import { GadgetDescriptors } from "$/models/DataPage/gadgets/GadgetDescriptors/GadgetDescriptors";
import { GadgetSql } from "$/models/DataPage/gadgets/GadgetSql/GadgetSql";
import { useSourceFields } from "@/views/DataPageView/page/filters/useSourceFields/useSourceFields";
import { bindChartColumns } from "@/views/DataPageView/gadgets/ChartGadget/bindChartColumns/bindChartColumns";
import { useGadgetResult } from "@/views/DataPageView/gadgets/data/useGadgetResult/useGadgetResult";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { FilterChoices } from "$/models/DataPage/filters/FilterChoices/FilterChoices";
import type { OpenedGadgetDescriptor } from "$/models/DataPage/gadgets/defineGadgetDescriptor/defineGadgetDescriptor";
import type { ChartGadgetSettings } from "$/models/DataPage/gadgets/ChartGadgetDescriptor/ChartGadgetDescriptor";
import type { QueryResult } from "$/models/queries/QueryResult/QueryResult";
import type { Json } from "$/types/database.types";
import type { GadgetDataSource } from "@/views/DataPageView/gadgets/GadgetDataSource.types";

const NO_SOURCES = { datasetIds: [], caseTypeIds: [], mapIds: [] };
const NO_FILTERS: never[] = [];

/** A chart whose SQL cannot be read is matched to what it returns. */
function _needsResultColumns(
  opened: OpenedGadgetDescriptor | undefined,
): boolean {
  return (
    opened?.kind === "chart" &&
    opened.loadRequest.type === "rows" &&
    !GadgetSql.canFilterSourceRows(opened.loadRequest.sql)
  );
}

/** A copy of a chart whose stored columns are those of its current result. */
function _matchToResult({
  block,
  result,
}: Readonly<{
  block: DataPageDocument.GadgetBlock;
  result: QueryResult.T;
}>): DataPageDocument.GadgetBlock {
  const settings = block.settings as ChartGadgetSettings;
  const bound = bindChartColumns({
    blockId: block.id,
    settings,
    columns: result.columns,
  });
  return {
    ...block,
    settings: {
      ...settings,
      columns: {
        keyedBy: "columnId",
        vizConfig: bound.vizConfig,
        registry: bound.registry,
      },
    } as unknown as Json,
  };
}

/**
 * The block as its filters are matched to it. It reads the result without
 * filters only for a chart that needs it, and the copy is never stored.
 */
function _useMatchedBlock({
  block,
  data,
  isEnabled,
}: Readonly<{
  block: DataPageDocument.GadgetBlock;
  data: GadgetDataSource;
  isEnabled: boolean;
}>): { matched: DataPageDocument.GadgetBlock; isLoading: boolean } {
  const { load, isPlaceholderData } = useGadgetResult({
    block,
    data,
    filters: NO_FILTERS,
    isReady: isEnabled,
  });
  if (!isEnabled) {
    return { matched: block, isLoading: false };
  }
  if (!load || isPlaceholderData) {
    return { matched: block, isLoading: true };
  }
  const result =
    load.status === "ready" || load.status === "paused"
      ? load.result
      : undefined;
  return {
    matched:
      result?.type === "rows"
        ? _matchToResult({ block, result: result.rows })
        : block,
    isLoading: false,
  };
}

/**
 * Which filters one block follows, reading the fields of its data only while a
 * filter is in use. While that is being read, `scope` stays the one that was
 * there.
 */
export function useBlockFilterScope({
  block,
  data,
  filters,
  choices,
}: Readonly<{
  block: DataPageDocument.GadgetBlock;
  data: GadgetDataSource;
  filters: readonly DataPageDocument.Filter[];
  choices: FilterChoices;
}>): {
  scope: BlockFilterScope;
  isLoading: boolean;
  hasFailed: boolean;
  retry: () => void;
} {
  const opened = GadgetDescriptors.openBlock(block);
  const isFiltering =
    !!opened?.isReady &&
    [...filters, ...(block.ownFilters ?? [])].some((filter) => {
      return choices[filter.id] !== undefined;
    });
  const source = useSourceFields({
    data,
    sources: opened?.sources ?? NO_SOURCES,
    isEnabled: isFiltering,
  });
  const result = _useMatchedBlock({
    block,
    data,
    isEnabled: isFiltering && _needsResultColumns(opened),
  });
  const isLoading = source.isLoading || result.isLoading;
  const next =
    isFiltering && source.fields
      ? BlockFilterScope.get({
          block: result.matched,
          filters,
          choices,
          fields: source.fields,
        })
      : BlockFilterScope.empty;
  const [scope, setScope] = useState(BlockFilterScope.empty);
  // Compared by content, so that an equal scope keeps its identity.
  const isChanged =
    !isLoading &&
    !source.hasFailed &&
    JSON.stringify(next) !== JSON.stringify(scope);
  if (isChanged) {
    setScope(next);
  }
  return {
    scope,
    isLoading,
    hasFailed: source.hasFailed,
    retry: source.retry,
  };
}

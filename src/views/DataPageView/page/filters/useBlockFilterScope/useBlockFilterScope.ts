import { useMemo, useState } from "react";
import { BlockFilterScope } from "$/models/DataPage/filters/BlockFilterScope/BlockFilterScope";
import { GadgetDescriptors } from "$/models/DataPage/gadgets/GadgetDescriptors/GadgetDescriptors";
import { GadgetSql } from "$/models/DataPage/gadgets/GadgetSql/GadgetSql";
import { useSourceFields } from "@/views/DataPageView/page/filters/useSourceFields/useSourceFields";
import { bindChartColumns } from "@/views/DataPageView/gadgets/ChartGadget/bindChartColumns/bindChartColumns";
import { useGadgetResult } from "@/views/DataPageView/gadgets/data/useGadgetResult/useGadgetResult";
import { Logger } from "@/utils/Logger";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { FilterChoices } from "$/models/DataPage/filters/FilterChoices/FilterChoices";
import type { OpenedGadgetDescriptor } from "$/models/DataPage/gadgets/defineGadgetDescriptor/defineGadgetDescriptor";
import type { ChartGadgetSettings } from "$/models/DataPage/gadgets/ChartGadgetDescriptor/ChartGadgetDescriptor";
import type { QueryResult } from "$/models/queries/QueryResult/QueryResult";
import type { Json } from "$/types/database.types";
import type { GadgetDataSource } from "@/views/DataPageView/gadgets/GadgetDataSource.types";

const NO_SOURCES = { datasetIds: [], caseTypeIds: [], mapIds: [] };
const NO_FILTERS: never[] = [];
const NO_FIELDS = { datasets: {}, caseTypes: {} };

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

/**
 * A copy of a chart whose stored columns are those of its current result, or
 * the chart as it is when its saved drawing is too incomplete to match.
 */
function _matchToResult({
  block,
  result,
}: Readonly<{
  block: DataPageDocument.GadgetBlock;
  result: QueryResult.T;
}>): DataPageDocument.GadgetBlock {
  const settings = block.settings as ChartGadgetSettings;
  try {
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
  } catch (error) {
    Logger.error(error, { devMsg: "Matching a chart to its result failed" });
    return block;
  }
}

/**
 * The block as its filters are matched to it. It reads the result without
 * filters only for a chart that needs it, and the copy is never stored.
 * `matched` is undefined when such a chart has no rows to tell its fields by.
 */
function _useMatchedBlock({
  block,
  data,
  isEnabled,
}: Readonly<{
  block: DataPageDocument.GadgetBlock;
  data: GadgetDataSource;
  isEnabled: boolean;
}>): {
  matched: DataPageDocument.GadgetBlock | undefined;
  isLoading: boolean;
} {
  const { load, isPlaceholderData } = useGadgetResult({
    block,
    data,
    filters: NO_FILTERS,
    isReady: isEnabled,
    isReleased: !isEnabled,
  });
  const result =
    !isPlaceholderData &&
    (load?.status === "ready" || load?.status === "paused") &&
    load.result?.type === "rows"
      ? load.result.rows
      : undefined;
  const copy = useMemo(() => {
    return result && _matchToResult({ block, result });
  }, [block, result]);
  if (!isEnabled) {
    return { matched: block, isLoading: false };
  }
  return { matched: copy, isLoading: !load || isPlaceholderData };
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
  // A block that reads no rows follows nothing whatever its data holds.
  const readsFields = isFiltering && opened.loadRequest.type === "rows";
  const source = useSourceFields({
    data,
    sources: opened?.sources ?? NO_SOURCES,
    isEnabled: readsFields,
  });
  const result = _useMatchedBlock({
    block,
    data,
    isEnabled: isFiltering && _needsResultColumns(opened),
  });
  const isLoading = source.isLoading || result.isLoading;
  const fields = readsFields ? source.fields : NO_FIELDS;
  const next =
    isFiltering && fields && result.matched
      ? BlockFilterScope.get({
          block: result.matched,
          filters,
          choices,
          fields,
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
    retry: () => {
      if (readsFields) {
        source.retry();
      }
    },
  };
}

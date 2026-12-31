import { useMemo, useState } from "react";
import { BlockFilterScope } from "$/models/DataPage/filters/BlockFilterScope/BlockFilterScope";
import { GadgetDescriptors } from "$/models/DataPage/gadgets/GadgetDescriptors/GadgetDescriptors";
import { useGadgetResult } from "@/views/DataPageView/gadgets/data/useGadgetResult/useGadgetResult";
import { useSourceFields } from "@/views/DataPageView/page/filters/useSourceFields/useSourceFields";
import { ChartResultMatch } from "./ChartResultMatch";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { FilterChoices } from "$/models/DataPage/filters/FilterChoices/FilterChoices";
import type { GadgetDataSource } from "@/views/DataPageView/gadgets/GadgetDataSource.types";

const NO_SOURCES = { datasetIds: [], caseTypeIds: [], mapIds: [] };
const NO_FILTERS: never[] = [];
const NO_FIELDS = { datasets: {}, caseTypes: {} };

/**
 * The block as its filters are matched to it. It reads the result without
 * filters only for a chart that needs it, and the copy is never stored.
 * `matched` is undefined when such a chart has no rows to tell its fields by.
 */
function useMatchedBlock({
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
  const result = isPlaceholderData ? undefined : ChartResultMatch.getRows(load);
  const copy = useMemo(() => {
    return result && ChartResultMatch.match({ block, result });
  }, [block, result]);
  if (!isEnabled) {
    return { matched: block, isLoading: false };
  }
  return { matched: copy, isLoading: !load || isPlaceholderData };
}

/**
 * What a block's filters are matched against: the fields of its data and the
 * block itself. Neither is read while no filter is in use.
 */
function _useScopeInputs({
  block,
  data,
  opened,
  isFiltering,
}: Readonly<{
  block: DataPageDocument.GadgetBlock;
  data: GadgetDataSource;
  opened: ReturnType<typeof GadgetDescriptors.openBlock>;
  isFiltering: boolean;
}>) {
  // A block that reads no rows follows nothing whatever its data holds.
  const readsFields = isFiltering && opened?.loadRequest.type === "rows";
  const source = useSourceFields({
    data,
    sources: opened?.sources ?? NO_SOURCES,
    isEnabled: readsFields,
  });
  const result = useMatchedBlock({
    block,
    data,
    isEnabled: isFiltering && ChartResultMatch.isNeeded(opened),
  });
  return {
    fields: readsFields ? source.fields : NO_FIELDS,
    matched: result.matched,
    isLoading: source.isLoading || result.isLoading,
    hasFailed: source.hasFailed,
    retry: () => {
      if (readsFields) {
        source.retry();
      }
    },
  };
}

/** The last scope that could be told, kept while the next one is read. */
function _useSettledScope({
  nextScope,
  isSettled,
}: Readonly<{
  nextScope: BlockFilterScope;
  isSettled: boolean;
}>): BlockFilterScope {
  const [scope, setScope] = useState(BlockFilterScope.empty);
  // Compared by content, so that an equal scope keeps its identity.
  if (isSettled && JSON.stringify(nextScope) !== JSON.stringify(scope)) {
    setScope(nextScope);
  }
  return scope;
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
  const { fields, matched, isLoading, hasFailed, retry } = _useScopeInputs({
    block,
    data,
    opened,
    isFiltering,
  });
  const nextScope =
    isFiltering && fields && matched
      ? BlockFilterScope.get({ block: matched, filters, choices, fields })
      : BlockFilterScope.empty;
  const scope = _useSettledScope({
    nextScope,
    isSettled: !isLoading && !hasFailed,
  });
  return { scope, isLoading, hasFailed, retry };
}

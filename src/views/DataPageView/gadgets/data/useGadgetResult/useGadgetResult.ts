import { useQuery } from "@avandar/query-hooks";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { AppliedFilter } from "$/models/DataPage/filters/AppliedFilter.types";
import type { GadgetDataSource, GadgetLoad } from "../../GadgetDataSource.types";

/** Loads a gadget and retains its last result while its settings refresh. */
export function useGadgetResult({ block, data, filters, isReady }: Readonly<{
  block: DataPageDocument.GadgetBlock;
  data: GadgetDataSource;
  filters: readonly AppliedFilter[];
  isReady: boolean;
}>): { load: GadgetLoad | undefined; isLoading: boolean; retry: () => void } {
  const [load, , query] = useQuery({
    enabled: isReady,
    queryKey: ["data-page-gadget", data.key, block.kind, block.settings, filters],
    queryFn: () => data.load(block, filters),
    placeholderData: (previous, previousQuery) => previousQuery?.queryKey[1] === data.key ? previous : undefined,
    meta: { persist: false },
  });
  return { load, isLoading: isReady && query.isFetching, retry: () => { void query.refetch(); } };
}

import { useQuery } from "@avandar/query-hooks";
import { getRouteApi } from "@tanstack/react-router";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { AppliedFilter } from "$/models/DataPage/filters/AppliedFilter.types";
import type { GadgetDataSource, GadgetLoad } from "../../GadgetDataSource.types";

const ROOT_ROUTE = getRouteApi("__root__");

/** Loads a gadget and retains its last result while its settings refresh. */
export function useGadgetResult({ block, data, filters, isReady }: Readonly<{
  block: DataPageDocument.GadgetBlock;
  data: GadgetDataSource;
  filters: readonly AppliedFilter[];
  isReady: boolean;
}>): { load: GadgetLoad | undefined; isLoading: boolean; retry: () => void } {
  const { user } = ROOT_ROUTE.useRouteContext();
  const actorId = user?.id;
  const [load, , query] = useQuery({
    enabled: isReady,
    queryKey: ["data-page-gadget", data.key, actorId, block.kind, block.settings, filters],
    queryFn: () => data.load(block, filters),
    placeholderData: (previous, previousQuery) => {
      if (previousQuery?.queryKey[1] !== data.key || previousQuery.queryKey[2] !== actorId || (previous?.status === "unavailable" && previous.reason === "failed")) {
        return undefined;
      }
      return previous;
    },
    gcTime: 0,
    refetchOnMount: (cached) => cached.state.data?.status === "unavailable" && cached.state.data.reason === "failed" ? "always" : true,
    meta: { persist: false },
  });
  return { load, isLoading: isReady && query.isFetching, retry: () => { void query.refetch(); } };
}

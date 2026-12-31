import { useQuery } from "@avandar/query-hooks";
import { getRouteApi } from "@tanstack/react-router";
import { makeGadgetDataRequestFromBlock } from "../makeGadgetDataRequestFromBlock";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { AppliedFilter } from "$/models/DataPage/filters/AppliedFilter.types";
import type {
  GadgetDataSource,
  GadgetLoad,
} from "../../GadgetDataSource.types";

const ROOT_ROUTE = getRouteApi("__root__");

function _retryFailedMount(cached: {
  state: { data?: GadgetLoad };
}): "always" | true {
  return cached.state.data?.status === "unavailable" &&
    cached.state.data.reason === "failed"
    ? "always"
    : true;
}

function _makePlaceholderLoad({
  dataKey,
  actorId,
}: Readonly<{
  dataKey: GadgetDataSource["key"];
  actorId: string | undefined;
}>) {
  return (
    previous: GadgetLoad | undefined,
    previousQuery?: {
      queryKey: readonly unknown[];
    },
  ): GadgetLoad | undefined => {
    if (
      previousQuery?.queryKey[1] !== dataKey ||
      previousQuery.queryKey[2] !== actorId ||
      (previous?.status === "unavailable" && previous.reason === "failed")
    ) {
      return undefined;
    }
    return previous;
  };
}

/** Loads a gadget's requested data and retains its result during refresh. */
export function useGadgetResult({
  block,
  data,
  filters,
  isReady,
}: Readonly<{
  block: DataPageDocument.GadgetBlock;
  data: GadgetDataSource;
  filters: readonly AppliedFilter[];
  isReady: boolean;
}>): {
  load: GadgetLoad | undefined;
  isLoading: boolean;
  isPlaceholderData: boolean;
  retry: () => void;
} {
  const { user } = ROOT_ROUTE.useRouteContext();
  const actorId = user?.id;
  const request = makeGadgetDataRequestFromBlock(block);
  const [load, , query] = useQuery({
    enabled: isReady,
    queryKey: ["data-page-gadget", data.key, actorId, request, filters],
    queryFn: () => {
      return data.load(request, filters);
    },
    placeholderData: _makePlaceholderLoad({ dataKey: data.key, actorId }),
    gcTime: 0,
    // A result on screen is kept until its inputs change. Without this, waiting
    // for a filter's fields, or a second reader of the same result, would load
    // it again.
    staleTime: Number.POSITIVE_INFINITY,
    refetchOnMount: _retryFailedMount,
    meta: { persist: false },
  });
  return {
    load,
    isLoading: isReady && query.isFetching,
    isPlaceholderData: query.isPlaceholderData,
    retry: () => {
      void query.refetch();
    },
  };
}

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

function _isFailed(load: GadgetLoad | undefined): boolean {
  return load?.status === "unavailable" && load.reason === "failed";
}

function _retryFailedMount(cached: {
  state: { data?: GadgetLoad };
}): "always" | true {
  return _isFailed(cached.state.data) ? "always" : true;
}

/**
 * A result is kept until its inputs change: without this, waiting for a
 * filter's fields, or a second reader of the same result, would load it again.
 * A failure is loaded again by whoever next asks for it.
 */
function _getStaleTime(cached: { state: { data?: GadgetLoad } }): number {
  return _isFailed(cached.state.data) ? 0 : Number.POSITIVE_INFINITY;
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
      _isFailed(previous)
    ) {
      return undefined;
    }
    return previous;
  };
}

/** Where a result is held while something on screen reads it. */
export function makeGadgetResultQueryKey({
  dataKey,
  actorId,
  request,
  filters,
}: Readonly<{
  dataKey: GadgetDataSource["key"];
  actorId: string | undefined;
  request: ReturnType<typeof makeGadgetDataRequestFromBlock>;
  filters: readonly AppliedFilter[];
}>): readonly unknown[] {
  return [
    "data-page-gadget",
    dataKey,
    actorId,
    request,
    // Only what narrows the rows, so that renaming a filter loads nothing.
    filters.map(({ target, test }) => {
      return { target, test };
    }),
  ];
}

type UseGadgetResultOptions = {
  block: DataPageDocument.GadgetBlock;
  data: GadgetDataSource;
  filters: readonly AppliedFilter[];
  isReady: boolean;

  /**
   * Holds on to no result at all, for a caller that only sometimes reads along.
   * A result nothing else shows is then dropped.
   */
  isReleased?: boolean;
};

type UseGadgetResultOutput = {
  load: GadgetLoad | undefined;
  isLoading: boolean;
  isPlaceholderData: boolean;
  retry: () => void;
};

/** Loads a gadget's requested data and retains its result during refresh. */
export function useGadgetResult({
  block,
  data,
  filters,
  isReady,
  isReleased = false,
}: Readonly<UseGadgetResultOptions>): UseGadgetResultOutput {
  const { user } = ROOT_ROUTE.useRouteContext();
  const actorId = user?.id;
  const request = makeGadgetDataRequestFromBlock(block);
  const isLocal = request.loadRequest.type === "none";
  const [load, , query] = useQuery({
    enabled: isReady && !isLocal,
    /* oxlint-disable-next-line @tanstack/query/exhaustive-deps --
       A released reader must not share a key with the result it left, so that
       the result is dropped. */
    queryKey: isReleased
      ? ["data-page-gadget-released"]
      : makeGadgetResultQueryKey({
          dataKey: data.key,
          actorId,
          request,
          filters,
        }),
    queryFn: () => {
      return data.load(request, filters);
    },
    placeholderData: _makePlaceholderLoad({ dataKey: data.key, actorId }),
    gcTime: 0,
    staleTime: _getStaleTime,
    refetchOnMount: _retryFailedMount,
    meta: { persist: false },
  });
  return {
    load: isLocal
      ? isReady
        ? { status: "ready", result: { type: "none" } }
        : undefined
      : load,
    isLoading: !isLocal && isReady && query.isFetching,
    isPlaceholderData: !isLocal && query.isPlaceholderData,
    retry: () => {
      if (!isLocal) {
        void query.refetch();
      }
    },
  };
}

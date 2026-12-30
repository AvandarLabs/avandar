import { useQuery } from "@avandar/query-hooks";
import { getRouteApi } from "@tanstack/react-router";
import { GadgetDescriptors } from "$/models/DataPage/gadgets/GadgetDescriptors/GadgetDescriptors";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { AppliedFilter } from "$/models/DataPage/filters/AppliedFilter.types";
import type {
  GadgetDataSource,
  GadgetLoad,
} from "../../GadgetDataSource.types";

const ROOT_ROUTE = getRouteApi("__root__");

type GadgetResultOptions = Readonly<{
  block: DataPageDocument.GadgetBlock;
  data: GadgetDataSource;
  filters: readonly AppliedFilter[];
  isReady: boolean;
}>;

function _retryFailedMount(cached: {
  state: { data?: GadgetLoad };
}): "always" | true {
  return cached.state.data?.status === "unavailable" &&
    cached.state.data.reason === "failed"
    ? "always"
    : true;
}

/** Loads a gadget's requested data and retains its result during refresh. */
export function useGadgetResult({
  block,
  data,
  filters,
  isReady,
}: GadgetResultOptions): {
  load: GadgetLoad | undefined;
  isLoading: boolean;
  isPlaceholderData: boolean;
  retry: () => void;
} {
  const { user } = ROOT_ROUTE.useRouteContext();
  const actorId = user?.id;
  const loadRequest = { kind: block.kind, settings: block.settings };
  const dataRequest = {
    kind: block.kind,
    request: GadgetDescriptors.openBlock(block)?.loadRequest,
  };
  const [load, , query] = useQuery({
    enabled: isReady,
    queryKey: ["data-page-gadget", data.key, actorId, dataRequest, filters],
    queryFn: () => {
      return data.load(loadRequest, filters);
    },
    placeholderData: (previous, previousQuery) => {
      if (
        previousQuery?.queryKey[1] !== data.key ||
        previousQuery.queryKey[2] !== actorId ||
        (previous?.status === "unavailable" && previous.reason === "failed")
      ) {
        return undefined;
      }
      return previous;
    },
    gcTime: 0,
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

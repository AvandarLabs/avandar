import { where } from "@avandar/utils";
import { useMemo, useState } from "react";
import { CrosswalkClient } from "@/clients/crosswalks/CrosswalkClient";
import { CrosswalkColumnClient } from "@/clients/crosswalks/CrosswalkColumnClient";
import { CrosswalkDatasetClient } from "@/clients/crosswalks/CrosswalkDatasetClient";
import { CrosswalkLayoutClient } from "@/clients/crosswalks/CrosswalkLayoutClient";
import { ALWAYS_REFETCH_ON_MOUNT } from "@/config/queryOptions.constants";
import { useIsOnline } from "@/lib/hooks/browser/useIsOnline/useIsOnline";
import type { Crosswalk } from "$/models/crosswalks/Crosswalk/Crosswalk";
import type { CrosswalkDraft } from "@/lib/crosswalks/CrosswalkDraft/CrosswalkDraft";

/** Where loading a crosswalk stands. */
export type CrosswalkContentsStatus =
  | "loading"
  | "ready"
  | "missing"
  | "failed";

/**
 * Whether a query holds current data: fetched since this view mounted, or
 * paused on its cached data because the device is offline.
 */
function _isSettled(query: {
  data: unknown;
  isFetchedAfterMount: boolean;
  fetchStatus: string;
}): boolean {
  return (
    query.data !== undefined &&
    (query.isFetchedAfterMount || query.fetchStatus === "paused")
  );
}

/** Reads a fresh count when online and withholds cached or failed counts. */
function useHiddenLayoutCount({
  crosswalkId,
  isOnline,
}: Readonly<{ crosswalkId: Crosswalk.Id; isOnline: boolean }>) {
  const [hiddenLayoutCount, , countQuery] =
    CrosswalkClient.useCountHiddenLayouts({
      crosswalkId,
      useQueryOptions: {
        ...ALWAYS_REFETCH_ON_MOUNT,
        enabled: isOnline,
        networkMode: "online",
        staleTime: 0,
      },
    });
  const hasFreshCount =
    isOnline &&
    countQuery.fetchStatus === "idle" &&
    countQuery.isFetchedAfterMount &&
    !countQuery.isError;
  return {
    hiddenLayoutCount: hasFreshCount ? hiddenLayoutCount : undefined,
    countQuery,
  };
}

/**
 * The five tables' queries for one crosswalk and its hidden-layout count,
 * each refetched on mount.
 */
function useContentsQueries({
  crosswalkId,
  isOnline,
}: Readonly<{ crosswalkId: Crosswalk.Id; isOnline: boolean }>) {
  const options = { useQueryOptions: ALWAYS_REFETCH_ON_MOUNT };
  const ofCrosswalk = {
    ...where("crosswalk_id", "eq", crosswalkId),
    ...options,
  };
  const [crosswalks, , crosswalkQuery] = CrosswalkClient.useGetAll({
    ...where("id", "eq", crosswalkId),
    ...options,
  });
  const [columns, , columnsQuery] =
    CrosswalkColumnClient.useGetAll(ofCrosswalk);
  const [layouts, , layoutsQuery] =
    CrosswalkLayoutClient.useGetAll(ofCrosswalk);
  const [datasets, , datasetsQuery] =
    CrosswalkDatasetClient.useGetAll(ofCrosswalk);
  const [mappings, , mappingsQuery] = CrosswalkClient.useListMappings({
    crosswalkId,
    ...options,
  });
  const { hiddenLayoutCount, countQuery } = useHiddenLayoutCount({
    crosswalkId,
    isOnline,
  });
  return {
    data: {
      crosswalk: crosswalks?.[0],
      columns,
      layouts,
      datasets,
      mappings,
      hiddenLayoutCount,
    },
    crosswalkQuery,
    childQueries: [columnsQuery, layoutsQuery, datasetsQuery, mappingsQuery],
    countQuery,
  };
}

/** Determines whether the crosswalk exists before checking child queries. */
function _getStatus({
  queries,
  canOpenWithoutCount,
}: Readonly<{
  queries: ReturnType<typeof useContentsQueries>;
  canOpenWithoutCount: boolean;
}>): CrosswalkContentsStatus {
  const { data, crosswalkQuery, childQueries, countQuery } = queries;
  if (crosswalkQuery.isLoadingError) {
    return "failed";
  }
  if (!_isSettled(crosswalkQuery)) {
    return "loading";
  }
  if (!data.crosswalk) {
    return "missing";
  }
  const isCountFailed =
    countQuery.isLoadingError ||
    (countQuery.isError &&
      countQuery.isFetchedAfterMount &&
      countQuery.fetchStatus === "idle");
  if (
    childQueries.some((query) => {
      return query.isLoadingError;
    }) ||
    (!canOpenWithoutCount && isCountFailed)
  ) {
    return "failed";
  }
  if (
    !childQueries.every(_isSettled) ||
    (!canOpenWithoutCount && data.hiddenLayoutCount === undefined)
  ) {
    return "loading";
  }
  return "ready";
}

/**
 * Loads one crosswalk's five tables and how many of its layouts the user
 * cannot see. Tables must have fetched since mount or have cached data
 * while offline. Once local rows open, they stay open while the count
 * refreshes. Controls that depend on it stay locked until it is known.
 */
export function useCrosswalkContents(crosswalkId: Crosswalk.Id): {
  status: CrosswalkContentsStatus;
  contents: CrosswalkDraft.Contents | undefined;
} {
  const isOnline = useIsOnline();
  const queries = useContentsQueries({ crosswalkId, isOnline });
  const { crosswalk, columns, layouts, datasets, mappings, hiddenLayoutCount } =
    queries.data;
  const [openedCrosswalkId, setOpenedCrosswalkId] = useState<Crosswalk.Id>();
  const status = _getStatus({
    queries,
    canOpenWithoutCount:
      openedCrosswalkId === crosswalkId ||
      !isOnline ||
      queries.countQuery.fetchStatus === "paused",
  });
  const contents = useMemo(() => {
    return crosswalk && columns && layouts && datasets && mappings
      ? { crosswalk, columns, layouts, datasets, mappings, hiddenLayoutCount }
      : undefined;
  }, [crosswalk, columns, layouts, datasets, mappings, hiddenLayoutCount]);
  if (status === "ready" && openedCrosswalkId !== crosswalkId) {
    setOpenedCrosswalkId(crosswalkId);
  }
  return { status, contents: status === "ready" ? contents : undefined };
}

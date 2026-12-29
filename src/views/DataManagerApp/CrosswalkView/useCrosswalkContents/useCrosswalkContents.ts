import { where } from "@avandar/utils";
import { useMemo } from "react";
import { CrosswalkClient } from "@/clients/crosswalks/CrosswalkClient";
import { CrosswalkColumnClient } from "@/clients/crosswalks/CrosswalkColumnClient";
import { CrosswalkDatasetClient } from "@/clients/crosswalks/CrosswalkDatasetClient";
import { CrosswalkLayoutClient } from "@/clients/crosswalks/CrosswalkLayoutClient";
import { ALWAYS_REFETCH_ON_MOUNT } from "@/config/queryOptions.constants";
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

/**
 * The five tables' queries for one crosswalk and its hidden-layout count,
 * each refetched on mount.
 */
function useContentsQueries(crosswalkId: Crosswalk.Id) {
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
  const [count, , countQuery] = CrosswalkClient.useCountHiddenLayouts({
    crosswalkId,
    useQueryOptions: { ...ALWAYS_REFETCH_ON_MOUNT, networkMode: "online" },
  });
  return {
    data: {
      crosswalk: crosswalks?.[0],
      columns,
      layouts,
      datasets,
      mappings,
      hiddenLayoutCount:
        countQuery.fetchStatus === "paused" ? undefined : count,
    },
    crosswalkQuery,
    childQueries: [columnsQuery, layoutsQuery, datasetsQuery, mappingsQuery],
    countQuery,
  };
}

/**
 * Loads one crosswalk's five tables and how many of its layouts the user
 * cannot see. Tables must have fetched since mount or have cached data
 * while offline. A paused count is unknown so the user can view local
 * rows while controls that depend on the count stay locked.
 */
export function useCrosswalkContents(crosswalkId: Crosswalk.Id): {
  status: CrosswalkContentsStatus;
  contents: CrosswalkDraft.Contents | undefined;
} {
  const { data, crosswalkQuery, childQueries, countQuery } =
    useContentsQueries(crosswalkId);
  const { crosswalk, columns, layouts, datasets, mappings, hiddenLayoutCount } =
    data;
  const contents = useMemo(() => {
    return crosswalk && columns && layouts && datasets && mappings
      ? { crosswalk, columns, layouts, datasets, mappings, hiddenLayoutCount }
      : undefined;
  }, [crosswalk, columns, layouts, datasets, mappings, hiddenLayoutCount]);
  if (crosswalkQuery.isLoadingError) {
    return { status: "failed", contents: undefined };
  }
  if (!_isSettled(crosswalkQuery)) {
    return { status: "loading", contents: undefined };
  }
  if (!crosswalk) {
    return { status: "missing", contents: undefined };
  }
  if (
    countQuery.isLoadingError ||
    childQueries.some((query) => {
      return query.isLoadingError;
    })
  ) {
    return { status: "failed", contents: undefined };
  }
  if (
    !contents ||
    !childQueries.every(_isSettled) ||
    (countQuery.fetchStatus !== "paused" && !_isSettled(countQuery))
  ) {
    return { status: "loading", contents: undefined };
  }
  return { status: "ready", contents };
}

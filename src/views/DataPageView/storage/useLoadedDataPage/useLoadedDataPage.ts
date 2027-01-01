import { useQuery } from "@avandar/query-hooks";
import { useCallback, useId, useState } from "react";
import { dataPageDraftKeys } from "@/clients/dataPages/drafts/dataPageDraftQueries";
import { useCurrentUser } from "@/hooks/users/useCurrentUser";
import { Logger } from "@/utils/Logger";
import { OfflineDraftUnavailableError } from "@/views/DataPageView/storage/OfflineDraftUnavailableError";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { DataPageStore } from "@/views/DataPageView/storage/DataPageStore.types";
import type { UseQueryResult } from "@tanstack/react-query";

type LoadedDataPage = Awaited<ReturnType<DataPageStore["load"]>>;

/** What has come of loading a page so far. */
export type DataPageLoading =
  | { status: "loading" }
  | { status: "failed" }
  | { status: "unavailable-offline" }
  | { status: "loaded"; result: LoadedDataPage };

type GetEditorQueryKeyOptions = {
  dataPageId: DataPage.Id | undefined;
  accountId: string | undefined;
  mountId: string;
  attempt: number;
  enabled: boolean;
};

function _getEditorQueryKey(
  options: Readonly<GetEditorQueryKeyOptions>,
): readonly unknown[] {
  const { dataPageId, accountId, mountId, attempt, enabled } = options;
  return dataPageId === undefined
    ? ["data-page-editor", "browser", mountId, attempt]
    : [
        ...dataPageDraftKeys.draft(dataPageId),
        accountId,
        "editor",
        mountId,
        attempt,
        enabled,
      ];
}

function _getLoadingState(
  options: Readonly<{
    enabled: boolean;
    query: UseQueryResult<LoadedDataPage>;
  }>,
): DataPageLoading {
  const { enabled, query } = options;
  return !enabled || query.isPending
    ? { status: "loading" }
    : query.isError
      ? {
          status:
            query.error instanceof OfflineDraftUnavailableError
              ? "unavailable-offline"
              : "failed",
        }
      : { status: "loaded", result: query.data };
}

const EDITOR_LOAD_QUERY_DEFAULTS = {
  staleTime: Infinity,
  gcTime: 0,
  retry: false,
  meta: { persist: false },
} as const;

/** Loads a fresh editor without sharing documents across signed-in accounts. */
export function useLoadedDataPage(
  options: Readonly<{
    store: DataPageStore;
    dataPageId: DataPage.Id | undefined;
  }>,
): { loading: DataPageLoading; attempt: number; onLoadAgain: () => void } {
  const { store, dataPageId } = options;
  const user = useCurrentUser();
  // A remount can occur before TanStack Query collects the previous load.
  const mountId = useId();
  const [accountId] = useState(user?.id);
  const [attempt, setAttempt] = useState(0);
  const enabled =
    dataPageId === undefined ||
    (accountId !== undefined && accountId === user?.id);
  const [, , query] = useQuery({
    queryKey: _getEditorQueryKey({
      dataPageId,
      accountId,
      mountId,
      attempt,
      enabled,
    }),
    queryFn: async ({ signal }) => {
      try {
        const result = await store.load();
        signal.throwIfAborted();
        return result;
      } catch (error) {
        if (!signal.aborted) {
          Logger.error(error, { devMsg: "A page could not be loaded" });
        }
        throw error;
      }
    },
    enabled,
    ...EDITOR_LOAD_QUERY_DEFAULTS,
  });
  const onLoadAgain = useCallback(() => {
    setAttempt((current) => {
      return current + 1;
    });
  }, []);
  const loading = _getLoadingState({ enabled, query });
  return { loading, attempt, onLoadAgain };
}

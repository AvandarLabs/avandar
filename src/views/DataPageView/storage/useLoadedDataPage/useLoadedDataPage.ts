import { useQuery } from "@avandar/query-hooks";
import { useCallback, useState } from "react";
import { dataPageDraftKeys } from "@/clients/dataPages/drafts/dataPageDraftQueries";
import { useCurrentUser } from "@/hooks/users/useCurrentUser";
import { Logger } from "@/utils/Logger";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { DataPageStore } from "@/views/DataPageView/storage/DataPageStore.types";

type LoadedDataPage = Awaited<ReturnType<DataPageStore["load"]>>;

/** What has come of loading a page so far. */
export type DataPageLoading =
  | { status: "loading" }
  | { status: "failed" }
  | { status: "loaded"; result: LoadedDataPage };

/** Loads a fresh editor without sharing documents across signed-in accounts. */
export function useLoadedDataPage(options: Readonly<{
  store: DataPageStore;
  dataPageId: DataPage.Id | undefined;
}>): { loading: DataPageLoading; attempt: number; onLoadAgain: () => void } {
  const { store, dataPageId } = options;
  const user = useCurrentUser();
  const [accountId] = useState(user?.id);
  const [attempt, setAttempt] = useState(0);
  const enabled = dataPageId === undefined || (accountId !== undefined && accountId === user?.id);
  const [, , query] = useQuery({
    queryKey: dataPageId === undefined
      ? ["data-page-editor", "browser", attempt]
      : [...dataPageDraftKeys.draft(dataPageId), accountId, "editor", attempt, enabled],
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
    staleTime: Infinity,
    gcTime: 0,
    retry: false,
    meta: { persist: false },
  });
  const onLoadAgain = useCallback(() => {
    setAttempt((current) => current + 1);
  }, []);
  const loading: DataPageLoading = !enabled || query.isPending
    ? { status: "loading" }
    : query.isError
      ? { status: "failed" }
      : { status: "loaded", result: query.data };
  return { loading, attempt, onLoadAgain };
}

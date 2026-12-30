import { useCallback, useEffect, useState } from "react";
import { Logger } from "@/utils/Logger";
import type { DataPageStore } from "@/views/DataPageView/storage/DataPageStore.types";

type LoadedDataPage = Awaited<ReturnType<DataPageStore["load"]>>;

/** What has come of loading a page so far. */
export type DataPageLoading =
  | { status: "loading" }
  | { status: "failed" }
  | { status: "loaded"; result: LoadedDataPage };

/** Loads a page once, and again when asked to after a failure. */
export function useLoadedDataPage(store: DataPageStore): {
  loading: DataPageLoading;
  onRetry: () => void;
} {
  const [loading, setLoading] = useState<DataPageLoading>({
    status: "loading",
  });
  const [attempt, setAttempt] = useState(0);
  useEffect(
    function loadInitialDataPage() {
      let isCurrent = true;
      const load = async () => {
        try {
          const result = await store.load();
          if (isCurrent) {
            setLoading({ status: "loaded", result });
          }
        } catch (error) {
          Logger.error("A page could not be loaded", { error });
          if (isCurrent) {
            setLoading({ status: "failed" });
          }
        }
      };
      void load();
      return () => {
        isCurrent = false;
      };
    },
    [store, attempt],
  );
  const onRetry = useCallback(() => {
    setLoading({ status: "loading" });
    setAttempt((current) => {
      return current + 1;
    });
  }, []);
  return { loading, onRetry };
}

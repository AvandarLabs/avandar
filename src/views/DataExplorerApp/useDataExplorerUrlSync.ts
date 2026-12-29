import { where } from "@avandar/utils";
import { useEffect, useMemo, useRef, useState } from "react";
import { DatasetClient } from "@/clients/datasets/DatasetClient/DatasetClient";
import { DatasetColumnClient } from "@/clients/datasets/DatasetColumnClient";
import { ConceptAttributeClient } from "@/clients/ontology/ConceptAttributeClient";
import { ConceptClient } from "@/clients/ontology/ConceptClient";
import { useCurrentWorkspace } from "@/hooks/workspaces/useCurrentWorkspace";
import { DataExplorerStateManager } from "@/views/DataExplorerApp/DataExplorerStateManager/DataExplorerStateManager";
import { runAsyncUrlHydration } from "@/views/DataExplorerApp/dataExplorerUrlHydration/applyHydratedUrlDispatches";
import {
  shouldDeferUrlHydrationForStructuredLoading,
  urlSearchHasHydrateableExplorerKeys,
} from "@/views/DataExplorerApp/dataExplorerUrlHydration/dataExplorerUrlHydration";
import {
  areExplorerUrlSearchParamsEqual,
  EMPTY_EXPLORER_URL_SEARCH,
  isDefaultExplorerState,
  parseUrlSearch,
  serializeStateToUrl,
} from "@/views/DataExplorerApp/DataExplorerUrlState";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { UrlSyncSourceData } from "@/views/DataExplorerApp/dataExplorerUrlHydration/applyHydratedUrlDispatches";
import type {
  DataExplorerUrlSearch,
  ParsedUrlState,
} from "@/views/DataExplorerApp/DataExplorerUrlState";

type UseDataExplorerUrlSyncOptions = {
  urlSearch: DataExplorerUrlSearch;
  navigate: (options: {
    search: DataExplorerUrlSearch;
    replace: boolean;
  }) => void;
};

type UrlSyncDataSourceLookup = Pick<
  UrlSyncSourceData,
  "datasets" | "restoredDataSource" | "isDatasetSource"
> & { isConceptSource: boolean };

function useUrlSyncDataSourceLookup({
  dsId,
  workspaceId,
}: {
  dsId: string | undefined;
  workspaceId: Workspace.Id;
}): UrlSyncDataSourceLookup {
  // Data source lookup. These are already fetched by QueryDataSourceSelect
  // so TanStack Query will return cached results with no extra network call.
  const [datasets] = DatasetClient.useGetAll(
    where("workspace_id", "eq", workspaceId),
  );
  const [concepts] = ConceptClient.useGetAll(
    where("workspace_id", "eq", workspaceId),
  );
  const restoredDataSource = useMemo(() => {
    if (!dsId) {
      return undefined;
    }
    return [...(datasets ?? []), ...(concepts ?? [])].find((ds) => {
      return ds.id === dsId;
    });
  }, [dsId, datasets, concepts]);

  const isDatasetSource = Boolean(
    restoredDataSource &&
    datasets?.some((dataset) => {
      return dataset.id === restoredDataSource.id;
    }),
  );
  const isConceptSource = Boolean(
    restoredDataSource &&
    concepts?.some((concept) => {
      return concept.id === restoredDataSource.id;
    }),
  );
  return { datasets, restoredDataSource, isDatasetSource, isConceptSource };
}

function useUrlSyncSources({
  urlState,
  workspaceId,
}: {
  urlState: ParsedUrlState;
  workspaceId: Workspace.Id;
}): UrlSyncSourceData {
  const { datasets, restoredDataSource, isDatasetSource, isConceptSource } =
    useUrlSyncDataSourceLookup({ dsId: urlState.dsId, workspaceId });
  const needsColumns =
    (urlState.colNames?.length ?? 0) > 0 && Boolean(urlState.dsId);
  const [datasetColumns] = DatasetColumnClient.useGetAll({
    ...where("dataset_id", "eq", restoredDataSource?.id),
    useQueryOptions: { enabled: needsColumns && isDatasetSource },
  });
  const [conceptAttributes] = ConceptAttributeClient.useGetAll({
    ...where("concept_id", "eq", restoredDataSource?.id),
    useQueryOptions: { enabled: needsColumns && isConceptSource },
  });
  const [allDatasetColumns] = DatasetColumnClient.useGetAll(
    where("workspace_id", "eq", workspaceId),
  );
  return useMemo(() => {
    return {
      datasets,
      allDatasetColumns,
      restoredDataSource,
      isDatasetSource,
      needsColumns,
      datasetColumns,
      conceptAttributes,
      sqlMappingMetadataLoaded:
        datasets !== undefined && allDatasetColumns !== undefined,
    };
  }, [
    datasets,
    allDatasetColumns,
    restoredDataSource,
    isDatasetSource,
    needsColumns,
    datasetColumns,
    conceptAttributes,
  ]);
}

function useSyncUrlFromExplorerState(params: {
  isHydrated: boolean;
  urlSearch: DataExplorerUrlSearch;
  navigate: UseDataExplorerUrlSyncOptions["navigate"];
}): void {
  const state = DataExplorerStateManager.useState();
  const { isHydrated, urlSearch, navigate } = params;
  const urlParams = useMemo(() => {
    return serializeStateToUrl(state);
  }, [state]);
  const lastSyncedRef = useRef<string | undefined>(undefined);

  useEffect(
    function syncUrlFromState() {
      if (!isHydrated) {
        return;
      }
      const serialized = JSON.stringify(urlParams);
      if (serialized === lastSyncedRef.current) {
        return;
      }
      if (areExplorerUrlSearchParamsEqual(urlSearch, urlParams)) {
        lastSyncedRef.current = serialized;
        return;
      }
      lastSyncedRef.current = serialized;
      const searchToWrite =
        Object.keys(urlParams).length === 0
          ? EMPTY_EXPLORER_URL_SEARCH
          : urlParams;
      navigate({ search: searchToWrite, replace: true });
    },
    [isHydrated, urlParams, urlSearch, navigate],
  );
}

function useShouldHydrateOnce(urlState: ParsedUrlState): boolean {
  const state = DataExplorerStateManager.useState();
  // Capture once on first render so mid-hydration dispatches do not re-trigger.
  const shouldHydrateRef = useRef<boolean | null>(null);
  if (shouldHydrateRef.current === null) {
    shouldHydrateRef.current =
      urlSearchHasHydrateableExplorerKeys(urlState) &&
      isDefaultExplorerState(state);
  }
  return shouldHydrateRef.current;
}

function useHydrateExplorerFromUrl(params: {
  urlState: ParsedUrlState;
  sources: UrlSyncSourceData;
  workspaceId: Workspace.Id;
}): boolean {
  const state = DataExplorerStateManager.useState();
  const dispatch = DataExplorerStateManager.useDispatch();
  const { urlState, sources, workspaceId } = params;
  const [isHydrated, setIsHydrated] = useState(false);
  const shouldHydrate = useShouldHydrateOnce(urlState);

  useEffect(
    function hydrateStateFromUrl() {
      if (isHydrated || !shouldHydrate) {
        if (!isHydrated) {
          setIsHydrated(true);
        }
        return;
      }
      if (
        shouldDeferUrlHydrationForStructuredLoading({ urlState, ...sources })
      ) {
        return;
      }
      let isActive = true;
      void runAsyncUrlHydration({
        urlState,
        sources,
        previousQuery: state.query,
        workspaceId,
        dispatch,
        isEffectActive: () => {
          return isActive;
        },
        onHydrated: () => {
          setIsHydrated(true);
        },
      });
      return () => {
        isActive = false;
      };
    },
    // Intentionally omitting `state` from deps: `shouldHydrate` is captured
    // once on mount.
    // oxlint-disable-next-line react/exhaustive-deps
    [isHydrated, shouldHydrate, urlState, sources, workspaceId, dispatch],
  );

  return isHydrated;
}

/**
 * Manages two-way sync between the Data Explorer's in-memory state and the
 * URL search params:
 *
 * - **Hydration (URL -> state):** On first mount, if the store is still at
 *   its default empty state, the hook restores data source, column
 *   selections, aggregations, order-by, raw SQL, and viz config from the URL
 *   params. If `sql` is present in the URL, only raw SQL (plus viz / open
 *   dataset) is applied: `ds` and `cols` are ignored so a stale Manual Query
 *   cannot block restore or conflict with the SQL text.
 *
 * - **Persistence (state -> URL):** After hydration is complete, every state
 *   change is serialised back to the URL using `replace: true` so the browser
 *   history stays clean. Failed queries do not write `sql` to the URL.
 */
export function useDataExplorerUrlSync({
  urlSearch,
  navigate,
}: UseDataExplorerUrlSyncOptions): void {
  const workspace = useCurrentWorkspace();
  const urlState = useMemo(() => {
    return parseUrlSearch(urlSearch);
  }, [urlSearch]);
  const sources = useUrlSyncSources({ urlState, workspaceId: workspace.id });
  const isHydrated = useHydrateExplorerFromUrl({
    urlState,
    sources,
    workspaceId: workspace.id,
  });
  useSyncUrlFromExplorerState({ isHydrated, urlSearch, navigate });
}

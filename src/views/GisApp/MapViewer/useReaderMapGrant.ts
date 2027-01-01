import { useQuery } from "@avandar/query-hooks";
import { where } from "@avandar/utils";
import { useQueryClient } from "@tanstack/react-query";
import { useId, useMemo } from "react";
import { DatasetClient } from "@/clients/datasets/DatasetClient/DatasetClient";
import { DatasetColumnClient } from "@/clients/datasets/DatasetColumnClient";
import { VirtualDatasetClient } from "@/clients/datasets/source-datasets/VirtualDatasetClient";
import { AvaMapClient } from "@/clients/maps/AvaMapClient/AvaMapClient";
import { ConceptAttributeClient } from "@/clients/ontology/ConceptAttributeClient";
import { resolveRenderJitterSalt } from "@/views/GisApp/layers/resolveRenderJitterSalt/resolveRenderJitterSalt";
import { hasMapDatasetAccess } from "@/views/GisApp/MapViewer/hasMapDatasetAccess";
import { loadReaderMapVirtualSnapshot } from "./loadReaderMapVirtualSnapshot";
import {
  getDatasetIdsFromReaderMapConcepts,
  getReaderMapDependenciesFromConfig,
  loadReaderMapConcepts,
} from "./readerMapDependencyHelpers";
import type { AvaMap } from "$/models/AvaMap/AvaMap";
import type { User } from "$/models/User/User";
import type { VirtualDatasetSnapshot } from "@/clients/qetl/QueryMediator/QueryMediator.types";
import type { MapLayerMetadata } from "@/views/GisApp/layers/useMapLayerRendering";
import type {
  MapViewerSource,
  ReaderLiveMapViewerResult,
} from "@/views/GisApp/MapViewer/MapViewer.types";
import type { UseQueryResult } from "@tanstack/react-query";

type ReaderMapGrant =
  | Exclude<ReaderLiveMapViewerResult, { kind: "ready" }>
  | {
      kind: "ready";
      avaMap: AvaMap.T;
      jitterSalt: string;
      metadata: MapLayerMetadata & { virtualDatasetSnapshot: VirtualDatasetSnapshot };
    };

const ACCESS_QUERY_OPTIONS = {
  staleTime: 0,
  gcTime: 0,
  refetchOnMount: "always",
  refetchOnReconnect: "always",
  refetchOnWindowFocus: "always",
  meta: { persist: false },
} as const;

function _isSettled(query: UseQueryResult): boolean {
  return query.isFetchedAfterMount && !query.isFetching && !query.isPaused;
}

/**
 * Checks the map and all its input datasets for ReaderMapViewerAccess.
 * Every observation is private to this reader and retains its client's
 * query key prefix, so workspace invalidation triggers a fresh check.
 */
export function useReaderMapGrant({
  source,
  userId,
  checkingRoles,
}: Readonly<{
  source: Extract<MapViewerSource, { type: "live" }>;
  userId: User.Id;
  checkingRoles: boolean;
}>): ReaderMapGrant {
  const { mapId, workspaceId } = source;
  const readerId = useId();
  const queryClient = useQueryClient();
  const scope = ["data-page-map-reader", readerId, userId, workspaceId];
  const [, , mapQuery] = useQuery({
    ...ACCESS_QUERY_OPTIONS,
    // Leave the active key while roles refresh. Returning to it starts a
    // fresh map check while preserving this reader's interaction state.
    queryKey: [
      ...AvaMapClient.QueryKeys.getById({ id: mapId }),
      ...scope,
      checkingRoles,
    ],
    enabled: !checkingRoles,
    queryFn: async () => {
      return { map: await AvaMapClient.getById({ id: mapId }) };
    },
  });
  const map =
    _isSettled(mapQuery) && mapQuery.isSuccess ? mapQuery.data.map : undefined;
  const readableMap =
    map?.id === mapId && map.workspaceId === workspaceId ? map : undefined;
  const dependencies = useMemo(() => {
    return readableMap
      ? getReaderMapDependenciesFromConfig(readableMap.config)
      : undefined;
  }, [readableMap]);
  const inWorkspace = where("workspace_id", "eq", workspaceId);
  const conceptIds = dependencies?.conceptIds ?? [];
  const [, , conceptQuery] = useQuery({
    ...ACCESS_QUERY_OPTIONS,
    queryKey: [
      ...ConceptAttributeClient.QueryKeys.getAll(inWorkspace),
      ...scope,
      mapId,
      mapQuery.dataUpdatedAt,
      conceptIds,
    ],
    enabled: conceptIds.length > 0,
    queryFn: async () => {
      const { attributes, sources } = await loadReaderMapConcepts(workspaceId);
      return {
        attributes: attributes.filter((field) => conceptIds.includes(field.conceptId)),
        sources,
      };
    },
  });
  const concepts =
    _isSettled(conceptQuery) && conceptQuery.isSuccess
      ? conceptQuery.data
      : undefined;
  const mappedIds = conceptIds.length === 0
    ? []
    : concepts && getDatasetIdsFromReaderMapConcepts({
        conceptIds,
        sources: concepts.sources,
      });
  const datasetIds = dependencies && mappedIds
    ? [...new Set([...dependencies.datasetIds, ...mappedIds])]
    : [];
  const [, , datasetQuery] = useQuery({
    ...ACCESS_QUERY_OPTIONS,
    queryKey: [
      ...DatasetClient.QueryKeys.getAll(inWorkspace),
      ...scope,
      mapId,
      mapQuery.dataUpdatedAt,
      datasetIds,
    ],
    enabled: datasetIds.length > 0,
    queryFn: () => {
      return DatasetClient.getAll(inWorkspace);
    },
  });
  const [, , saltQuery] = useQuery({
    ...ACCESS_QUERY_OPTIONS,
    queryKey: [...AvaMapClient.QueryKeys.getJitterSalt({ mapId }), ...scope],
    enabled: readableMap !== undefined,
    queryFn: async () => {
      return { salt: await AvaMapClient.getJitterSalt({ mapId }) };
    },
  });

  const mapSalt = saltQuery.data?.salt;
  const jitterSalt = useMemo(() => {
    return resolveRenderJitterSalt(mapSalt);
  }, [mapSalt]);
  const datasets = datasetIds.length === 0
    ? []
    : _isSettled(datasetQuery) && datasetQuery.isSuccess
      ? datasetQuery.data
      : undefined;
  const granted = datasets && hasMapDatasetAccess(datasetIds, datasets);
  // An empty set of virtual definitions also scopes execution. A changed
  // case type mapping must not introduce an unchecked virtual source.
  const needsSnapshot = Boolean(granted && dependencies && mappedIds);
  const snapshotKey = [
    ...VirtualDatasetClient.QueryKeys.getAll(inWorkspace),
    ...scope,
    mapId,
    datasetQuery.dataUpdatedAt,
    conceptQuery.dataUpdatedAt,
    datasetIds,
  ];
  const [, , virtualQuery] = useQuery({
    ...ACCESS_QUERY_OPTIONS,
    queryKey: snapshotKey,
    enabled: needsSnapshot,
    queryFn: () => {
      return loadReaderMapVirtualSnapshot({
        workspaceId,
        userId,
        rootIds: datasetIds,
        datasets: datasets ?? [],
        conceptSources: concepts?.sources,
      });
    },
  });
  const virtualDatasetSnapshot =
    needsSnapshot && _isSettled(virtualQuery) && virtualQuery.isSuccess
      ? virtualQuery.data
      : undefined;
  const needsColumns = Boolean(virtualDatasetSnapshot && datasetIds.length > 0);
  const [, , columnQuery] = useQuery({
    ...ACCESS_QUERY_OPTIONS,
    queryKey: [
      ...DatasetColumnClient.QueryKeys.getAll(inWorkspace),
      ...scope,
      mapId,
      datasetQuery.dataUpdatedAt,
    ],
    enabled: needsColumns,
    queryFn: () => {
      return DatasetColumnClient.getAll(inWorkspace);
    },
  });

  if (checkingRoles || !_isSettled(mapQuery)) {
    return { kind: "loading" };
  }
  if (mapQuery.isError) {
    return {
      kind: "failed",
      retry: () => {
        void mapQuery.refetch();
      },
    };
  }
  if (
    !readableMap ||
    !dependencies ||
    (concepts && !mappedIds) ||
    virtualDatasetSnapshot === false ||
    (datasets && !granted)
  ) {
    return { kind: "noAccess" };
  }

  const checks: UseQueryResult[] = [saltQuery];
  if (conceptIds.length > 0) {
    checks.push(conceptQuery);
  }
  if (datasetIds.length > 0) {
    checks.push(datasetQuery);
  }
  if (needsSnapshot) {
    checks.push(virtualQuery);
  }
  if (needsColumns) {
    checks.push(columnQuery);
  }
  const failures = checks.filter((query) => {
    return _isSettled(query) && query.isError;
  });
  if (failures.length > 0) {
    return {
      kind: "failed",
      retry: () => {
        failures.forEach((query) => {
          void query.refetch();
        });
      },
    };
  }
  const ready = checks.every((query) => {
    return _isSettled(query) && query.isSuccess;
  });
  if (!datasets || !virtualDatasetSnapshot || !ready) {
    return { kind: "loading" };
  }
  return {
    kind: "ready",
    avaMap: readableMap,
    jitterSalt,
    metadata: {
      datasets,
      virtualDatasetSnapshot,
      onGrantDenied: (grantId) => {
        // A previous zoom can finish after a fresh grant under this key.
        // Only withdraw the exact snapshot the failing layer used.
        queryClient.setQueryData<VirtualDatasetSnapshot | false>(
          snapshotKey,
          (current) => current && current.grantId === grantId ? false : undefined,
        );
      },
      datasetColumns: needsColumns ? columnQuery.data : [],
      conceptAttributes: concepts?.attributes,
    },
  };
}

import { useQuery } from "@avandar/query-hooks";
import { where } from "@avandar/utils";
import { useQueryClient } from "@tanstack/react-query";
import { useId, useMemo } from "react";
import { DatasetClient } from "@/clients/datasets/DatasetClient/DatasetClient";
import { DatasetColumnClient } from "@/clients/datasets/DatasetColumnClient";
import { AvaMapClient } from "@/clients/maps/AvaMapClient/AvaMapClient";
import { ConceptAttributeClient } from "@/clients/ontology/ConceptAttributeClient";
import { resolveRenderJitterSalt } from "@/views/GisApp/layers/resolveRenderJitterSalt/resolveRenderJitterSalt";
import { hasMapDatasetAccess } from "@/views/GisApp/MapViewer/hasMapDatasetAccess";
import { getReaderMapSnapshotQuery } from "./getReaderMapSnapshotQuery";
import {
  getDatasetIdsFromReaderMapConcepts,
  getReaderMapDependenciesFromConfig,
  loadReaderMapConcepts,
} from "./readerMapDependencyHelpers";
import type { AvaMap } from "$/models/AvaMap/AvaMap";
import type { User } from "$/models/User/User";
import type { MapViewerSource } from "@/views/GisApp/MapViewer/MapViewer.types";
import type { UseQueryResult } from "@tanstack/react-query";

const ACCESS_QUERY_OPTIONS = {
  staleTime: 0,
  gcTime: 0,
  refetchOnMount: "always",
  refetchOnReconnect: "always",
  refetchOnWindowFocus: "always",
  meta: { persist: false },
} as const;

/** Checks that an access observation completed after mount. */
export function isReaderObservationSettled(query: UseQueryResult): boolean {
  return query.isFetchedAfterMount && !query.isFetching && !query.isPaused;
}

type LiveSource = Extract<MapViewerSource, { type: "live" }>;
type Scope = readonly [string, string, User.Id, LiveSource["workspaceId"]];
type Observation = Pick<LiveSource, "mapId" | "workspaceId"> & { scope: Scope };
type Dependencies = ReturnType<typeof getReaderMapDependenciesFromConfig>;

function useReaderMapObservation({
  mapId,
  workspaceId,
  scope,
  checkingRoles,
}: Readonly<Observation & { checkingRoles: boolean }>) {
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
    isReaderObservationSettled(mapQuery) && mapQuery.isSuccess
      ? mapQuery.data.map
      : undefined;
  const readableMap =
    map?.id === mapId && map.workspaceId === workspaceId ? map : undefined;
  const dependencies = useMemo(() => {
    return readableMap
      ? getReaderMapDependenciesFromConfig(readableMap.config)
      : undefined;
  }, [readableMap]);
  return { mapQuery, readableMap, dependencies };
}

function _getMappedDatasetIds({
  conceptIds,
  concepts,
}: Readonly<{
  conceptIds: NonNullable<Dependencies>["conceptIds"];
  concepts: Awaited<ReturnType<typeof loadReaderMapConcepts>> | undefined;
}>) {
  return conceptIds.length === 0
    ? []
    : concepts &&
        getDatasetIdsFromReaderMapConcepts({
          conceptIds,
          sources: concepts.sources,
        });
}

function useReaderConceptObservation({
  mapId,
  workspaceId,
  scope,
  mapUpdatedAt,
  dependencies,
}: Readonly<
  Observation & { mapUpdatedAt: number; dependencies: Dependencies }
>) {
  const [, readerId, userId] = scope;
  const inWorkspace = where("workspace_id", "eq", workspaceId);
  const conceptIds = dependencies?.conceptIds ?? [];
  const [, , conceptQuery] = useQuery({
    ...ACCESS_QUERY_OPTIONS,
    queryKey: [
      ...ConceptAttributeClient.QueryKeys.getAll(inWorkspace),
      "data-page-map-reader",
      readerId,
      userId,
      workspaceId,
      mapId,
      mapUpdatedAt,
      conceptIds,
    ],
    enabled: conceptIds.length > 0,
    queryFn: async () => {
      const { attributes, sources } = await loadReaderMapConcepts(workspaceId);
      return {
        attributes: attributes.filter((field) => {
          return conceptIds.includes(field.conceptId);
        }),
        sources,
      };
    },
  });
  const concepts =
    isReaderObservationSettled(conceptQuery) && conceptQuery.isSuccess
      ? conceptQuery.data
      : undefined;
  const mappedIds = _getMappedDatasetIds({ conceptIds, concepts });
  return { conceptQuery, conceptIds, concepts, mappedIds };
}

type ConceptObservation = ReturnType<typeof useReaderConceptObservation>;

type DatasetParameters = Observation &
  Pick<ConceptObservation, "mappedIds"> & {
    dependencies: Dependencies;
    mapUpdatedAt: number;
  };

function useReaderDatasetObservation({
  mapId,
  workspaceId,
  scope,
  mapUpdatedAt,
  dependencies,
  mappedIds,
}: Readonly<DatasetParameters>) {
  const inWorkspace = where("workspace_id", "eq", workspaceId);
  const datasetIds =
    dependencies && mappedIds
      ? [...new Set([...dependencies.datasetIds, ...mappedIds])]
      : [];
  const [, , datasetQuery] = useQuery({
    ...ACCESS_QUERY_OPTIONS,
    queryKey: [
      ...DatasetClient.QueryKeys.getAll(inWorkspace),
      ...scope,
      mapId,
      mapUpdatedAt,
      datasetIds,
    ],
    enabled: datasetIds.length > 0,
    queryFn: () => {
      return DatasetClient.getAll(inWorkspace);
    },
  });
  const datasets =
    datasetIds.length === 0
      ? []
      : isReaderObservationSettled(datasetQuery) && datasetQuery.isSuccess
        ? datasetQuery.data
        : undefined;
  const granted = datasets && hasMapDatasetAccess(datasetIds, datasets);
  return { datasetIds, datasetQuery, datasets, granted };
}

type DatasetObservation = ReturnType<typeof useReaderDatasetObservation>;

function useReaderSalt({
  mapId,
  scope,
  readableMap,
}: Readonly<
  Pick<Observation, "mapId" | "scope"> & { readableMap: AvaMap.T | undefined }
>) {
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
  return { saltQuery, jitterSalt };
}

type SnapshotParameters = Observation &
  Pick<ConceptObservation, "concepts" | "conceptQuery" | "mappedIds"> &
  DatasetObservation & { dependencies: Dependencies };

function useReaderSnapshot({
  mapId,
  workspaceId,
  scope,
  datasetIds,
  datasetQuery,
  datasets,
  granted,
  concepts,
  conceptQuery,
  mappedIds,
  dependencies,
}: Readonly<SnapshotParameters>) {
  const userId = scope[2];
  // An empty set of virtual definitions also scopes execution. A changed
  // case type mapping must not introduce an unchecked virtual source.
  const needsSnapshot = Boolean(granted && dependencies && mappedIds);
  const snapshotQuery = getReaderMapSnapshotQuery({
    mapId,
    workspaceId,
    userId,
    scope,
    rootIds: datasetIds,
    datasets: { data: datasets, dataUpdatedAt: datasetQuery.dataUpdatedAt },
    concepts: {
      data: concepts?.sources,
      dataUpdatedAt: conceptQuery.dataUpdatedAt,
    },
  });
  const [, , virtualQuery] = useQuery({
    ...ACCESS_QUERY_OPTIONS,
    ...snapshotQuery,
    enabled: needsSnapshot,
  });
  const virtualDatasetSnapshot =
    needsSnapshot &&
    isReaderObservationSettled(virtualQuery) &&
    virtualQuery.isSuccess
      ? virtualQuery.data
      : undefined;
  return { snapshotQuery, virtualQuery, virtualDatasetSnapshot, needsSnapshot };
}

type SnapshotObservation = ReturnType<typeof useReaderSnapshot>;

type ColumnParameters = Observation &
  Pick<DatasetObservation, "datasetIds" | "datasetQuery"> &
  Pick<SnapshotObservation, "virtualDatasetSnapshot">;

function useReaderColumns({
  mapId,
  workspaceId,
  scope,
  datasetIds,
  datasetQuery,
  virtualDatasetSnapshot,
}: Readonly<ColumnParameters>) {
  const inWorkspace = where("workspace_id", "eq", workspaceId);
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

  return { columnQuery, needsColumns };
}

type ReaderMapObservations = {
  checkingRoles: boolean;
  map: ReturnType<typeof useReaderMapObservation>;
  concept: ConceptObservation;
  dataset: DatasetObservation;
  salt: ReturnType<typeof useReaderSalt>;
  snapshot: SnapshotObservation;
  column: ReturnType<typeof useReaderColumns>;
  queryClient: ReturnType<typeof useQueryClient>;
};

/** Starts the map's access observations in dependency order. */
export function useReaderMapObservations({
  source,
  userId,
  checkingRoles,
}: Readonly<{
  source: LiveSource;
  userId: User.Id;
  checkingRoles: boolean;
}>): ReaderMapObservations {
  const { mapId, workspaceId } = source;
  const readerId = useId();
  const queryClient = useQueryClient();
  const scope: Scope = ["data-page-map-reader", readerId, userId, workspaceId];
  const observation = { mapId, workspaceId, scope };
  const map = useReaderMapObservation({ ...observation, checkingRoles });
  const { dependencies, mapQuery, readableMap } = map;
  const catalog = {
    ...observation,
    mapUpdatedAt: mapQuery.dataUpdatedAt,
    dependencies,
  };
  const concept = useReaderConceptObservation(catalog);
  const dataset = useReaderDatasetObservation({
    ...catalog,
    mappedIds: concept.mappedIds,
  });
  const salt = useReaderSalt({ mapId, scope, readableMap });
  const snapshot = useReaderSnapshot({
    ...observation,
    ...concept,
    ...dataset,
    dependencies,
  });
  const column = useReaderColumns({ ...observation, ...dataset, ...snapshot });
  return {
    checkingRoles,
    map,
    concept,
    dataset,
    salt,
    snapshot,
    column,
    queryClient,
  };
}

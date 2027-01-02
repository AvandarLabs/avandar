import {
  isReaderObservationSettled,
  useReaderMapObservations,
} from "./useReaderMapObservations";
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
      metadata: MapLayerMetadata & {
        virtualDatasetSnapshot: VirtualDatasetSnapshot;
      };
    };

type ReaderGrantObservation = ReturnType<typeof useReaderMapObservations>;

function _getInputChecks({
  concept,
  dataset,
  salt,
  snapshot,
  column,
}: Readonly<
  Omit<ReaderGrantObservation, "checkingRoles" | "map" | "queryClient">
>): UseQueryResult[] {
  const { saltQuery } = salt;
  const { conceptIds, conceptQuery } = concept;
  const { datasetIds, datasetQuery } = dataset;
  const { needsSnapshot, virtualQuery } = snapshot;
  const { needsColumns, columnQuery } = column;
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
  return checks;
}

function _getInputFailure(
  checks: readonly UseQueryResult[],
): ReaderMapGrant | undefined {
  const failures = checks.filter((query) => {
    return isReaderObservationSettled(query) && query.isError;
  });
  return failures.length > 0
    ? {
        kind: "failed",
        retry: () => {
          failures.forEach((query) => {
            void query.refetch();
          });
        },
      }
    : undefined;
}

function _hasCompletedChecks(checks: readonly UseQueryResult[]): boolean {
  return checks.every((query) => {
    return isReaderObservationSettled(query) && query.isSuccess;
  });
}

function _readObservedAccess(
  options: Readonly<ReaderGrantObservation>,
): ReaderMapGrant {
  const { checkingRoles, map, concept, dataset, snapshot } = options;
  const { mapQuery, readableMap, dependencies } = map;
  const { concepts, mappedIds } = concept;
  const { datasets, granted } = dataset;
  const { virtualDatasetSnapshot } = snapshot;
  if (checkingRoles || !isReaderObservationSettled(mapQuery)) {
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

  const checks = _getInputChecks(options);
  const failure = _getInputFailure(checks);
  if (failure) {
    return failure;
  }

  if (!datasets || !virtualDatasetSnapshot || !_hasCompletedChecks(checks)) {
    return { kind: "loading" };
  }
  return _createReaderGrant({
    ...options,
    readableMap,
    datasets,
    virtualDatasetSnapshot,
  });
}

type ReadyGrant = Pick<
  ReaderGrantObservation,
  "concept" | "salt" | "snapshot" | "column" | "queryClient"
> & {
  readableMap: AvaMap.T;
  datasets: NonNullable<ReaderGrantObservation["dataset"]["datasets"]>;
  virtualDatasetSnapshot: VirtualDatasetSnapshot;
};

function _createReaderGrant(options: Readonly<ReadyGrant>): ReaderMapGrant {
  const { readableMap, datasets, virtualDatasetSnapshot, queryClient } =
    options;
  const { jitterSalt } = options.salt;
  const { snapshotQuery } = options.snapshot;
  const { columnQuery, needsColumns } = options.column;
  const { concepts } = options.concept;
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
          snapshotQuery.queryKey,
          (current) => {
            return current && current.grantId === grantId ? false : undefined;
          },
        );
      },
      datasetColumns: needsColumns ? columnQuery.data : [],
      conceptAttributes: concepts?.attributes,
    },
  };
}

/**
 * Checks the map and all its input datasets for ReaderMapViewerAccess.
 * Every observation is private to this reader and retains its client's
 * query key prefix, so workspace invalidation triggers a fresh check.
 */
export function useReaderMapGrant(
  options: Readonly<{
    source: Extract<MapViewerSource, { type: "live" }>;
    userId: User.Id;
    checkingRoles: boolean;
  }>,
): ReaderMapGrant {
  return _readObservedAccess(useReaderMapObservations(options));
}

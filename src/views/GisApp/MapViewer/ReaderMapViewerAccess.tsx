import { useQuery } from "@avandar/query-hooks";
import { where } from "@avandar/utils";
import { useId } from "react";
import { DatasetClient } from "@/clients/datasets/DatasetClient/DatasetClient";
import { AvaMapClient } from "@/clients/maps/AvaMapClient/AvaMapClient";
import { getDatasetIdsFromMapConfig } from "@/clients/maps/getDatasetIdsFromMapConfig/getDatasetIdsFromMapConfig";
import { resolveRenderJitterSalt } from "@/views/GisApp/layers/resolveRenderJitterSalt/resolveRenderJitterSalt";
import { hasMapDatasetAccess } from "@/views/GisApp/MapViewer/hasMapDatasetAccess";
import { LiveMapViewerCanvas } from "@/views/GisApp/MapViewer/LiveMapViewerCanvas";
import type { User } from "$/models/User/User";
import type {
  MapViewerSource,
  ReaderLiveMapViewerResult,
} from "@/views/GisApp/MapViewer/MapViewer.types";
import type { UseQueryResult } from "@tanstack/react-query";
import type { ReactNode } from "react";

type Props = {
  source: Extract<MapViewerSource, { type: "live" }>;
  userId: User.Id;
  render: (result: ReaderLiveMapViewerResult) => ReactNode;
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

/** Authorizes ReaderLiveMapViewer's drawing from fresh map and layer metadata. */
export function ReaderMapViewerAccess({
  source,
  userId,
  render,
}: Readonly<Props>): ReactNode {
  const { mapId, workspaceId } = source;
  const readerId = useId();
  const scope = ["data-page-map-reader", readerId, userId, workspaceId];
  const [, , mapQuery] = useQuery({
    ...ACCESS_QUERY_OPTIONS,
    queryKey: [...AvaMapClient.QueryKeys.getById({ id: mapId }), ...scope],
    queryFn: async () => {
      return { map: await AvaMapClient.getById({ id: mapId }) };
    },
  });
  const map =
    _isSettled(mapQuery) && mapQuery.isSuccess ? mapQuery.data.map : undefined;
  const readableMap =
    map?.id === mapId && map.workspaceId === workspaceId ? map : undefined;
  const datasetIds = readableMap
    ? getDatasetIdsFromMapConfig(readableMap.config)
    : [];
  const inWorkspace = where("workspace_id", "eq", workspaceId);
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

  if (!_isSettled(mapQuery)) {
    return render({ kind: "loading" });
  }
  if (mapQuery.isError) {
    return render({
      kind: "failed",
      retry: () => {
        void mapQuery.refetch();
      },
    });
  }
  if (!readableMap) {
    return render({ kind: "noAccess" });
  }

  const checks = datasetIds.length > 0 ? [datasetQuery, saltQuery] : [saltQuery];
  const failures = checks.filter((query) => {
    return _isSettled(query) && query.isError;
  });
  const datasets = datasetIds.length === 0
    ? []
    : _isSettled(datasetQuery) && datasetQuery.isSuccess
      ? datasetQuery.data
      : undefined;
  if (datasets && !hasMapDatasetAccess(datasetIds, datasets)) {
    return render({ kind: "noAccess" });
  }
  if (failures.length > 0) {
    return render({
      kind: "failed",
      retry: () => {
        failures.forEach((query) => {
          void query.refetch();
        });
      },
    });
  }
  if (!datasets || !_isSettled(saltQuery) || !saltQuery.isSuccess) {
    return render({ kind: "loading" });
  }
  return render({
    kind: "ready",
    draw: (display) => {
      return (
        <LiveMapViewerCanvas
          avaMap={readableMap}
          jitterSalt={resolveRenderJitterSalt(saltQuery.data.salt)}
          display={display}
        />
      );
    },
  });
}

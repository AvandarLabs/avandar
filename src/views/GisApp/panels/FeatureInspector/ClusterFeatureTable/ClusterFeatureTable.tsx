import { useLingui } from "@lingui/react/macro";
import { Group, Loader, Text } from "@mantine/core";
import { useState } from "react";
import { MapInstanceHelpers } from "@/views/GisApp/MapCanvas/MapInstanceHelpers/MapInstanceHelpers";
import { ClusterFeatureTableBody } from "@/views/GisApp/panels/FeatureInspector/ClusterFeatureTable/ClusterFeatureTableBody";
import { ClusterFeatureTableToolbar } from "@/views/GisApp/panels/FeatureInspector/ClusterFeatureTable/ClusterFeatureTableToolbar";
import {
  CLUSTER_LEAVES_PAGE_SIZE,
  useClusterLeavesPage,
} from "@/views/GisApp/panels/FeatureInspector/ClusterFeatureTable/useClusterLeavesPage/useClusterLeavesPage";
import type { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import type { ClusterSelection } from "@/views/GisApp/MapCanvas/MapInstanceHelpers/MapInstanceHelpers";
import type { Map as MapLibreMap } from "maplibre-gl";
import type { ReactNode, RefObject } from "react";

type Props = {
  cluster: ClusterSelection;
  layer: MapLayer.T | undefined;
  mapRef: RefObject<MapLibreMap | undefined>;
  onRowClick: (feature: GeoJSON.Feature) => void;

  /** Columns never shown, even when the layer's popup would show them. */
  hiddenColumnNames?: readonly string[];
};

function useClusterZoomAction(
  mapRef: RefObject<MapLibreMap | undefined>,
  cluster: ClusterSelection,
): { hasZoomError: boolean; onZoomToCluster: () => void } {
  const [hasZoomError, setHasZoomError] = useState(false);
  const onZoomToCluster = (): void => {
    const map = mapRef.current;
    if (!map) {
      return;
    }
    setHasZoomError(false);
    MapInstanceHelpers.zoomToCluster(map, cluster).catch(() => {
      setHasZoomError(true);
    });
  };
  return { hasZoomError, onZoomToCluster };
}

/**
 * One page of a cluster's member features, fetched with
 * `getClusterLeaves` and paginated with native `limit`/`offset` support so a
 * cluster of hundreds of thousands of points stays cheap to browse.
 */
export function ClusterFeatureTable(props: Readonly<Props>): ReactNode {
  const { cluster, layer, mapRef, onRowClick, hiddenColumnNames } = props;
  const { t } = useLingui();
  const [page, setPage] = useState(1);
  const totalPages = Math.max(
    1,
    Math.ceil(cluster.pointCount / CLUSTER_LEAVES_PAGE_SIZE),
  );
  const { hasZoomError, onZoomToCluster } = useClusterZoomAction(
    mapRef,
    cluster,
  );
  const pageState = useClusterLeavesPage({
    mapRef,
    sourceId: cluster.sourceId,
    clusterId: cluster.clusterId,
    page,
  });

  return (
    <div>
      <ClusterFeatureTableToolbar
        pointCount={cluster.pointCount}
        hasZoomError={hasZoomError}
        onZoomToCluster={onZoomToCluster}
      />
      {pageState.status === "loading" ? (
        <Group justify="center" p="md">
          <Loader role="status" aria-label={t`Loading features`} size="sm" />
        </Group>
      ) : pageState.status === "error" ? (
        <Text c="red" size="sm" p="md">
          {t`Could not load this cluster's features.`}
        </Text>
      ) : (
        <ClusterFeatureTableBody
          leaves={pageState.leaves}
          layer={layer}
          page={page}
          totalPages={totalPages}
          onPageChange={setPage}
          onRowClick={onRowClick}
          hiddenColumnNames={hiddenColumnNames}
        />
      )}
    </div>
  );
}

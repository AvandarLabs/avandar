import { useMemo } from "react";
import { useLocatedDatasets } from "@/views/GisApp/layers/locatedDatasets/useLocatedDatasets/useLocatedDatasets";
import { withLocatedDatasetDefaults } from "@/views/GisApp/layers/locatedDatasets/withLocatedDatasetDefaults/withLocatedDatasetDefaults";
import { useMapConfigWithPlaceIds } from "@/views/GisApp/places/useMapConfigWithPlaceIds";
import type { AvaMapConfig } from "$/models/AvaMap/AvaMapConfig/AvaMapConfig";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { Workspace } from "$/models/Workspace/Workspace";

/** The two render-only copies of a saved map config. */
export type RenderedMapConfigs = {
  /** The saved config with located datasets' defaults applied. */
  locatedMapConfig: AvaMapConfig.T;

  /** `locatedMapConfig` with places layers also loading `place_id`. */
  renderedMapConfig: AvaMapConfig.T;
};

/**
 * The configs a live map loads and draws from: layers of datasets with
 * location settings spread stacked points by default and show
 * `location_match`, then places layers load `place_id`. Neither copy is ever
 * saved.
 *
 * It reads the workspace's private catalog, so never call it for a public
 * snapshot, whose layers already carry their choices.
 */
export function useRenderedMapConfigs(
  options: Readonly<{
    mapConfig: AvaMapConfig.T;
    workspaceId: Workspace.Id;
    datasetColumns: readonly DatasetColumn.T[];
  }>,
): RenderedMapConfigs {
  const { mapConfig, workspaceId, datasetColumns } = options;
  const locatedDatasets = useLocatedDatasets({
    layers: mapConfig.layers,
    workspaceId,
  });
  const locatedMapConfig = useMemo(() => {
    return withLocatedDatasetDefaults({
      mapConfig,
      locatedDatasets,
      datasetColumns,
    });
  }, [mapConfig, locatedDatasets, datasetColumns]);
  const renderedMapConfig = useMapConfigWithPlaceIds({
    mapConfig: locatedMapConfig,
    workspaceId,
    datasetColumns,
  });
  return { locatedMapConfig, renderedMapConfig };
}

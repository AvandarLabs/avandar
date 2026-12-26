import { DuckDbClient } from "@/clients/DuckDbClient/DuckDbClient";
import { AvaMapClient } from "@/clients/maps/AvaMapClient/AvaMapClient";
import { compileMapSnapshot } from "@/clients/maps/MapSnapshot/compileMapSnapshot/compileMapSnapshot";
import {
  getMapForPublish,
  loadMapQueryInputs,
} from "@/clients/maps/MapSnapshot/loadMapQueryInputs/loadMapQueryInputs";
import { MapSnapshotPublishError } from "@/clients/maps/MapSnapshot/MapSnapshotPublishError";
import { isSpatialMapLayerBinding } from "@/views/GisApp/layers/useMapLayersData/runMapLayerQuery";
import type { AvaMap } from "$/models/AvaMap/AvaMap";
import type { AvaMapConfig } from "$/models/AvaMap/AvaMapConfig/AvaMapConfig";
import type { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { MapSnapshotQueryContext } from "@/clients/maps/MapSnapshot/compileMapSnapshot/compileMapSnapshot";
import type { MapQueryInputs } from "@/clients/maps/MapSnapshot/loadMapQueryInputs/loadMapQueryInputs";
import type { MapSnapshot } from "@/clients/maps/MapSnapshot/MapSnapshot.types";

/** True when a visible layer's query uses DuckDB Spatial functions. */
function _layerNeedsSpatial({
  layer,
  config,
}: {
  layer: MapLayer.T;
  config: Readonly<AvaMapConfig.T>;
}): boolean {
  if (!layer.isVisible) {
    return false;
  }
  if (isSpatialMapLayerBinding(layer) || layer.spatialFilter !== undefined) {
    return true;
  }
  return (
    layer.geoBinding?.type === "latLngColumns" &&
    layer.applyAoiFilter &&
    config.aoi !== undefined
  );
}

async function _assertSpatialAvailable(
  config: Readonly<AvaMapConfig.T>,
): Promise<void> {
  const needsSpatial = config.layers.some((layer) => {
    return _layerNeedsSpatial({ layer, config });
  });
  if (needsSpatial && !(await DuckDbClient.ensureSpatial())) {
    throw new Error(
      "Cannot publish: this map needs DuckDB Spatial, which this browser could not load.",
    );
  }
}

/**
 * Reads the map's secret displacement salt. Only a map editor can read it, and
 * a snapshot compiled without it would publish exact locations, so a
 * non-editor's publish stops here.
 */
async function _getJitterSaltForPublish(avaMap: AvaMap.T): Promise<string> {
  const jitterSalt = await AvaMapClient.getJitterSalt({ mapId: avaMap.id });
  if (jitterSalt === undefined) {
    throw new MapSnapshotPublishError({
      reason: "cannotEditMap",
      mapId: avaMap.id,
      mapName: avaMap.name,
      layerNames: [],
    });
  }
  return jitterSalt;
}

/**
 * The query context the GIS app builds for a map at its saved view: the zoom
 * band and simplification latitude come from the saved camera, and jittered
 * points are keyed by the map's own salt.
 */
function _createQueryContext(
  options: Readonly<{
    avaMap: AvaMap.T;
    inputs: MapQueryInputs;
    jitterSalt: string;
  }>,
): MapSnapshotQueryContext {
  const { config, datasets, datasetColumns } = options.inputs;
  return {
    workspaceId: options.avaMap.workspaceId,
    zoomBand: Math.max(0, Math.min(24, Math.floor(config.view.zoom))),
    simplificationReferenceLatitude: config.view.center[1],
    datasets,
    datasetColumns,
    jitterSalt: options.jitterSalt,
  };
}

/**
 * Loads a map the publisher can read, hydrates its saved config like the GIS
 * app does, and compiles it at its saved view. Throws when the map is
 * missing, outside the dashboard's workspace, or cannot be queried, so a
 * publish never goes out with a map silently left behind.
 *
 * @throws MapSnapshotPublishError when a saved filter no longer matches the
 * map's data, so the snapshot would show rows the author filtered out, when
 * the publisher cannot edit the map and so cannot read its salt, or when
 * publishing a layer's color would disclose private values.
 */
export async function createMapSnapshotFromMapId(
  options: Readonly<{ mapId: AvaMap.Id; workspaceId: Workspace.Id }>,
): Promise<MapSnapshot> {
  const avaMap = await getMapForPublish(options);
  const jitterSalt = await _getJitterSaltForPublish(avaMap);
  const inputs = await loadMapQueryInputs(avaMap);
  await _assertSpatialAvailable(inputs.config);
  return await compileMapSnapshot({
    mapId: avaMap.id,
    mapName: avaMap.name,
    mapConfig: inputs.config,
    queryContext: _createQueryContext({ avaMap, inputs, jitterSalt }),
    placesDatasetIds: inputs.placesDatasetIds,
  });
}

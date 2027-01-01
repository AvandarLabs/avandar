import { prop } from "@avandar/utils";
import { MapPublishDependenciesError } from "@/clients/dashboards/DashboardClient/MapPublishDependenciesError";
import { getDerivedDatasetReads } from "@/clients/dashboards/getDerivedDatasetReads/getDerivedDatasetReads";
import { getMapDatasetReads } from "@/clients/maps/MapSnapshot/getMapDatasetReads/getMapDatasetReads";
import type { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import type { DatasetColumnMapping } from "$/models/ontology/AttributeMapping/DatasetColumnMapping/DatasetColumnMapping";
import type {
  LoadedMapQueryInputs,
  WorkspaceMapQueryMetadata,
} from "@/clients/maps/MapSnapshot/MapQueryInputsLoader/MapQueryInputsLoader";

type MapDependencyInputs = Readonly<{
  metadata: WorkspaceMapQueryMetadata;
  datasetColumnMappings: readonly DatasetColumnMapping.T[];
}>;

/**
 * Whether every dataset one layer reads, through saved queries too, is known.
 */
function _canTraceLayer(
  options: MapDependencyInputs &
    Readonly<{ layer: MapLayer.T; loadedMap: LoadedMapQueryInputs }>,
): boolean {
  const { datasetColumnMappings, layer, loadedMap, metadata } = options;
  try {
    const reads = getMapDatasetReads({
      config: { ...loadedMap.inputs.config, layers: [layer] },
      conceptAttributes: metadata.conceptAttributes,
      datasetColumnMappings,
    });
    getDerivedDatasetReads({
      datasetIds: reads.map(prop("datasetId")),
      metadata,
      datasetColumnMappings,
    });
    return true;
  } catch {
    return false;
  }
}

/**
 * Runs a step that works out what a publish reads. When it fails because of a
 * map, throws a `MapPublishDependenciesError` that names the first such map
 * and its layers at fault. Any other failure is rethrown.
 */
export function runWithMapDependencyErrors<Result>(
  options: MapDependencyInputs &
    Readonly<{
      loadedMaps: readonly LoadedMapQueryInputs[];
      resolveReads: () => Result;
    }>,
): Result {
  try {
    return options.resolveReads();
  } catch (cause: unknown) {
    options.loadedMaps.forEach((loadedMap) => {
      const layerNames = loadedMap.inputs.config.layers
        .filter((layer) => {
          return !_canTraceLayer({ ...options, layer, loadedMap });
        })
        .map(prop("name"));
      if (layerNames.length > 0) {
        throw new MapPublishDependenciesError({
          mapId: loadedMap.avaMap.id,
          mapName: loadedMap.avaMap.name,
          layerNames,
          cause,
        });
      }
    });
    throw cause;
  }
}

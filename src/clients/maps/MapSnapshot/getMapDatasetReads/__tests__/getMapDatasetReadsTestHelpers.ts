import {
  AvaMapConfig,
} from "$/models/AvaMap/AvaMapConfig/AvaMapConfig";
import {
  MapLayer,
} from "$/models/AvaMap/MapLayer/MapLayer";
import {
  getMapDatasetReads,
} from "@/clients/maps/MapSnapshot/getMapDatasetReads/getMapDatasetReads";


/** Shared values and setup for publication tests. */
export function getMapReads(
  layers: readonly MapLayer.T[],
): ReturnType<typeof getMapDatasetReads> {
  return getMapDatasetReads({
    config: { ...AvaMapConfig.makeEmpty(), layers: [...layers] },
    conceptAttributes: [],
    datasetColumnMappings: [],
  });
}

/** Shared values and setup for publication tests. */
export function getMapReadsWithMetadata(
  options: Readonly<
    { layers: readonly MapLayer.T[] } & Partial<
      Parameters<typeof getMapDatasetReads>[0]
    >
  >,
): ReturnType<typeof getMapDatasetReads> {
  const { layers, ...metadata } = options;
  return getMapDatasetReads({
    config: { ...AvaMapConfig.makeEmpty(), layers: [...layers] },
    conceptAttributes: [],
    datasetColumnMappings: [],
    ...metadata,
  });
}

import { AvaMapConfig } from "$/models/AvaMap/AvaMapConfig/AvaMapConfig";
import { getMapDatasetReads } from "@/clients/maps/MapSnapshot/getMapDatasetReads/getMapDatasetReads";
import type { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";

/** Helper to get map reads in tests. */
export function getMapReads(
  layers: readonly MapLayer.T[],
): ReturnType<typeof getMapDatasetReads> {
  return getMapDatasetReads({
    config: { ...AvaMapConfig.makeEmpty(), layers: [...layers] },
    conceptAttributes: [],
    datasetColumnMappings: [],
  });
}

/** Helper to get map reads with metadata in tests. */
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

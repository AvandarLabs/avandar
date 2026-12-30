import { uuidType } from "$/lib/zodHelpers";
import { DEFAULT_MAP_PBLOCK_SETTINGS } from "@/views/DashboardApp/AvaPage/pblocks/MapPBlock/parseMapPBlockSettings/parseMapPBlockSettings";
import type { AvaMap } from "$/models/AvaMap/AvaMap";
import type { AvaPageData } from "@/views/DashboardApp/AvaPage/AvaPage.types";

/**
 * Builds one Map Puck item from a map id and a caller-supplied block id.
 * Use it when a confirmed dashboard card must place a saved map with a
 * stable id so retries stay idempotent.
 */
export function makePendingMapBlockFromMapId(
  options: Readonly<{ mapId: string; blockId: string }>,
): AvaPageData["content"][number] {
  return {
    type: "Map",
    props: {
      ...DEFAULT_MAP_PBLOCK_SETTINGS,
      id: options.blockId,
      mapId: uuidType<AvaMap.Id>().parse(options.mapId),
    },
  };
}

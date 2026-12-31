import { isDefined, isPlainObject, isString, traverse } from "@avandar/utils";
import { parseMapPBlockSettings } from "@/views/DataPagesApp/AvaPage/pblocks/MapPBlock/parseMapPBlockSettings/parseMapPBlockSettings";
import type { AvaMap } from "$/models/AvaMap/AvaMap";
import type { MapPBlockSettings } from "@/views/DataPagesApp/AvaPage/pblocks/MapPBlock/parseMapPBlockSettings/parseMapPBlockSettings";

/** One Map block found in a saved data page. */
export type DataPageMapBlock = {
  blockId: string;
  settings: MapPBlockSettings;
};

function _getMapBlocks(dataPageConfig: unknown): DataPageMapBlock[] {
  const blocks: DataPageMapBlock[] = [];
  traverse(dataPageConfig, (node) => {
    if (!isPlainObject(node) || node["type"] !== "Map") {
      return;
    }
    const props: unknown = node["props"];
    if (!isPlainObject(props) || !isString(props["id"])) {
      return;
    }
    const settings = parseMapPBlockSettings(props);
    if (settings) {
      blocks.push({ blockId: props["id"], settings });
    }
  });
  return blocks;
}

function _getMapIds(dataPageConfig: unknown): AvaMap.Id[] {
  return Array.from(
    new Set(
      _getMapBlocks(dataPageConfig)
        .map((block) => {
          return block.settings.mapId;
        })
        .filter(isDefined),
    ),
  );
}

/** Reads the Map blocks out of a saved data page, at any depth. */
export const DataPageMapBlocks = {
  /** Every readable Map block, in document order. */
  getMapBlocks: _getMapBlocks,

  /** Each map the page's blocks show, once, in first-use order. */
  getMapIds: _getMapIds,
};

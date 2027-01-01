import { isPlainObject, traverse } from "@avandar/utils";
import { DataPageMapBlocks } from "@/clients/dataPages/DataPageMapBlocks/DataPageMapBlocks";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";

function _collectOldMaps(config: unknown) {
  const oldMaps = new Map<
    object,
    ReturnType<typeof DataPageMapBlocks.getMapBlocks>[number]
  >();
  traverse(config, (node) => {
    if (
      !isPlainObject(node) ||
      node.type !== "Map" ||
      !isPlainObject(node.props)
    ) {
      return;
    }
    const block = DataPageMapBlocks.getMapBlocks(node)[0];
    if (block) {
      oldMaps.set(node.props, block);
    }
  });
  return oldMaps;
}

type CompareMapReadersOptions = {
  config: unknown;
  visible: ReadonlyMap<object, { type: string; id: string }>;
  suppressed: ReadonlySet<object>;
  maps: readonly DataPageDocument.GadgetBlock[];
  mapIds: ReadonlyMap<object, string>;
};

/** Compares the converted maps and map references to the legacy reader. */
export function compareMapReaders({
  config,
  visible,
  suppressed,
  maps,
  mapIds,
}: Readonly<CompareMapReadersOptions>): string[] {
  const mismatches: string[] = [];
  const oldMaps = _collectOldMaps(config);
  const usedMaps = new Set<string>();
  visible.forEach((_, props) => {
    const block = oldMaps.get(props);
    if (!block) {
      return;
    }
    const id = mapIds.get(props);
    if (id !== undefined) {
      usedMaps.add(id);
    }
    const converted = maps.find((map) => {
      return map.id === id;
    });
    if (!converted) {
      mismatches.push(`Missing map ${block.blockId}`);
    } else if (
      !isPlainObject(converted.settings) ||
      converted.settings.mapId !== block.settings.mapId
    ) {
      mismatches.push(`Map ${block.blockId} has a different map id`);
    }
  });
  oldMaps.forEach((block, props) => {
    if (!visible.has(props) && !suppressed.has(props)) {
      mismatches.push(`Missing map ${block.blockId}`);
    }
  });
  maps
    .filter((map) => {
      return !usedMaps.has(map.id);
    })
    .forEach((map) => {
      return mismatches.push(`Unexpected map ${map.id}`);
    });

  return mismatches;
}

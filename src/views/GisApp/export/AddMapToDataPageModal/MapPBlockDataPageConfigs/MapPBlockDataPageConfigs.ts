import { uuid } from "$/lib/uuid";
import { DataPageConfigs } from "$/models/DataPage/DataPageConfig/DataPageConfigs";
import { DEFAULT_MAP_PBLOCK_SETTINGS } from "@/views/DataPagesApp/AvaPage/pblocks/MapPBlock/parseMapPBlockSettings/parseMapPBlockSettings";
import type { AvaMap } from "$/models/AvaMap/AvaMap";
import type { AvaPageData } from "@/views/DataPagesApp/AvaPage/AvaPage.types";

type AvaPageItem = AvaPageData["content"][number];

/** A Map block showing `mapId`, with a fresh id and the default settings. */
function _createMapPBlockItem(mapId: AvaMap.Id): AvaPageItem {
  return {
    type: "Map",
    props: { ...DEFAULT_MAP_PBLOCK_SETTINGS, id: uuid(), mapId },
  };
}

function _appendToPageData(
  options: Readonly<{ pageData: AvaPageData; mapId: AvaMap.Id }>,
): AvaPageData {
  return {
    ...options.pageData,
    content: [...options.pageData.content, _createMapPBlockItem(options.mapId)],
  };
}

function _createPageData(
  options: Readonly<{ dataPageName: string; mapId: AvaMap.Id }>,
): AvaPageData {
  const emptyPageData = DataPageConfigs.makeEmpty() as AvaPageData;
  return {
    ...emptyPageData,
    root: {
      ...emptyPageData.root,
      props: { ...emptyPageData.root.props, title: options.dataPageName },
    },
    content: [_createMapPBlockItem(options.mapId)],
  } as AvaPageData;
}

/** Builds data pages that show a map, for the GIS "Add to data page". */
export const MapPBlockDataPageConfigs = {
  /** A page with a new Map block after its existing blocks. */
  appendToPageData: _appendToPageData,

  /** A new page titled with the data page's name, holding one Map block. */
  createPageData: _createPageData,
};

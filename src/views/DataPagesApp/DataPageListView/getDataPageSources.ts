import { isPlainObject, isString, traverse } from "@avandar/utils";
import { collectDatasetIds } from "$/models/DataPage/collectDatasetIds/collectDatasetIds";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { GadgetDescriptors } from "$/models/DataPage/gadgets/GadgetDescriptors/GadgetDescriptors";
import { DataPageMapBlocks } from "@/clients/dataPages/DataPageMapBlocks/DataPageMapBlocks";
import type { AvaMap } from "$/models/AvaMap/AvaMap";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";

/** The persisted sources a page needs to display offline. */
export type DataPageSources = {
  datasetIds: Dataset.Id[];
  mapIds: AvaMap.Id[];
  hasPictures: boolean;
};

function _getDocumentSources(document: DataPageDocument.T): DataPageSources {
  const sources = DataPageDocument.getGadgetBlocks(document).flatMap(
    (block) => {
      const opened = GadgetDescriptors.openBlock(block);
      return opened ? [opened.sources] : [];
    },
  );
  return {
    datasetIds: [
      ...new Set(
        sources.flatMap((source) => {
          return source.datasetIds as Dataset.Id[];
        }),
      ),
    ],
    mapIds: [
      ...new Set(
        sources.flatMap((source) => {
          return source.mapIds as AvaMap.Id[];
        }),
      ),
    ],
    hasPictures: DataPageDocument.getPictures(document).length > 0,
  };
}

/** Finds the data and pictures needed to display a page offline. */
export function getDataPageSources({
  dataPage,
  document,
  workspaceDatasetIds,
}: {
  dataPage: DataPage.T;
  document: DataPageDocument.T | undefined;
  workspaceDatasetIds: readonly Dataset.Id[];
}): DataPageSources {
  if (document) {
    return _getDocumentSources(document);
  }
  let hasPictures = false;
  traverse(dataPage.config, (node) => {
    if (
      isPlainObject(node) &&
      node["type"] === "FigureBlock" &&
      isPlainObject(node["props"])
    ) {
      const src = node["props"]["src"];
      hasPictures ||= isString(src) && src.trim() !== "";
    }
  });
  return {
    datasetIds: [...new Set(collectDatasetIds(dataPage, workspaceDatasetIds))],
    mapIds: DataPageMapBlocks.getMapIds(dataPage.config),
    hasPictures,
  };
}

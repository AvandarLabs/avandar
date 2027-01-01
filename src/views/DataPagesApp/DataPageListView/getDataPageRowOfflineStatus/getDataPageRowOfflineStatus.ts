import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { isNewFormatConfig } from "@/clients/dataPages/drafts/isNewFormatConfig/isNewFormatConfig";
import { getDataPageSources } from "../getDataPageSources";
import type { AvaMap } from "$/models/AvaMap/AvaMap";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";

type GetDataPageRowOfflineStatusOptions = {
  hasDraft?: boolean;
  dataPage: DataPage.T;
  localDraft: unknown;
  workspaceDatasetIds: readonly Dataset.Id[];
  localDatasetIds: ReadonlySet<Dataset.Id>;
  datasetIdsByMap: ReadonlyMap<AvaMap.Id, readonly Dataset.Id[]>;
};

/** How much of a page and its data is available on this computer. */
export function getDataPageRowOfflineStatus({
  dataPage,
  localDraft,
  workspaceDatasetIds,
  localDatasetIds,
  datasetIdsByMap,
  hasDraft = false,
}: GetDataPageRowOfflineStatusOptions): "full" | "partial" | "none" {
  const isNew =
    isNewFormatConfig(dataPage.config) || hasDraft || localDraft !== undefined;
  const read = DataPageDocument.fromJson(localDraft);
  const document = read.status === "ready" ? read.document : undefined;
  if (isNew && document === undefined) {
    return "none";
  }
  const { datasetIds, mapIds, hasPictures } = getDataPageSources({
    dataPage,
    document,
    workspaceDatasetIds,
  });
  const isHere = [
    ...(isNew ? [true] : []),
    ...datasetIds.map((id) => {
      return localDatasetIds.has(id);
    }),
    ...mapIds.map((id) => {
      return (
        datasetIdsByMap.get(id)?.every((datasetId) => {
          return localDatasetIds.has(datasetId);
        }) ?? false
      );
    }),
  ];
  if (isHere.every(Boolean)) {
    return hasPictures ? "partial" : "full";
  }
  return isHere.some(Boolean) ? "partial" : "none";
}

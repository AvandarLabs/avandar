import { where } from "@avandar/utils";
import { DatasetColumnClient } from "@/clients/datasets/DatasetColumnClient";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";

function _containsDataset({
  params,
  datasetId,
}: {
  params: unknown;
  datasetId: Dataset.Id;
}): boolean {
  if (!params || typeof params !== "object") {
    return false;
  }
  const filters = Reflect.get(params, "where");
  if (
    !filters ||
    typeof filters !== "object" ||
    Object.keys(filters).length !== 1
  ) {
    return false;
  }
  const dataset = Reflect.get(filters, "dataset_id");
  if (!dataset || typeof dataset !== "object") {
    return false;
  }
  const ids = Reflect.get(dataset, "in");
  return (
    Reflect.get(dataset, "eq") === datasetId ||
    (Array.isArray(ids) && ids.includes(datasetId))
  );
}

/** Seeds fresh saved choices into query caches before workbook publication. */
export async function refreshWorkbookColumnCache({
  datasetId,
  columns,
}: {
  datasetId: Dataset.Id;
  columns: readonly DatasetColumn.T[];
}): Promise<void> {
  const prefix = DatasetColumnClient.QueryKeys.getAll();
  await AvaQueryClient.cancelQueries({ queryKey: prefix });
  AvaQueryClient.getQueriesData<DatasetColumn.T[]>({
    queryKey: prefix,
  }).forEach(([key, rows]) => {
    if (rows && _containsDataset({ params: key[2], datasetId })) {
      AvaQueryClient.setQueryData(key, [
        ...rows.filter((column) => {
          return column.datasetId !== datasetId;
        }),
        ...columns,
      ]);
    }
  });
  AvaQueryClient.setQueryData(
    DatasetColumnClient.QueryKeys.getAll(
      where("dataset_id", "in", [datasetId]),
    ),
    [...columns],
  );
  await AvaQueryClient.invalidateQueries({
    queryKey: prefix,
    refetchType: "none",
  });
}

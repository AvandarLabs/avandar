import { prop } from "@avandar/utils";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";

/** Whether all dataset IDs a map needs are in the viewer's readable results. */
export function hasMapDatasetAccess(
  requiredIds: readonly Dataset.Id[],
  datasets: ReadonlyArray<Pick<Dataset.T, "id">>,
): boolean {
  const readableIds = new Set(datasets.map(prop("id")));
  return requiredIds.every((id) => {
    return readableIds.has(id);
  });
}

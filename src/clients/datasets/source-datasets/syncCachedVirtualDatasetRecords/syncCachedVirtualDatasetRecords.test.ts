/** Fresh virtual records update matching query-cache entries. */
import { Model } from "@avandar/models";
import { where } from "@avandar/utils";
import { QueryClient } from "@tanstack/react-query";
import { expect, it } from "vitest";
import { uuid } from "$/lib/uuid";
import { VirtualDatasetClient } from "@/clients/datasets/source-datasets/VirtualDatasetClient";
import { syncCachedVirtualDatasetRecords } from "./syncCachedVirtualDatasetRecords";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { VirtualDataset } from "$/models/datasets/VirtualDataset/VirtualDataset";
import type { Workspace } from "$/models/Workspace/Workspace";

function _record(): VirtualDataset.T {
  return Model.make("VirtualDataset", {
    id: uuid<VirtualDataset.Id>(),
    datasetId: uuid<Dataset.Id>(),
    workspaceId: uuid<Workspace.Id>(),
    rawSql: "SELECT 1",
    createdAt: "2026-12-27",
    updatedAt: "2026-12-27",
    isPlaces: false,
    linkedSourceDatasetId: undefined,
  });
}

it("updates matching single and list entries and retains unrelated records", () => {
  const queryClient = new QueryClient();
  const saved = _record();
  const other = _record();
  const current = { ...saved, rawSql: "SELECT 2" };
  const allKey = VirtualDatasetClient.QueryKeys.getAll();
  const oneKey = VirtualDatasetClient.QueryKeys.getOne(
    where("dataset_id", "eq", saved.datasetId),
  );
  const otherKey = VirtualDatasetClient.QueryKeys.getAll(
    where("dataset_id", "in", [other.datasetId]),
  );
  queryClient.setQueryData(allKey, [saved, other]);
  queryClient.setQueryData(oneKey, saved);
  queryClient.setQueryData(otherKey, [other]);
  const untouched = queryClient.getQueryData(otherKey);
  syncCachedVirtualDatasetRecords(queryClient, [current]);
  expect(
    queryClient.getQueryData(
      VirtualDatasetClient.QueryKeys.getAll(
        where("dataset_id", "in", [saved.datasetId]),
      ),
    ),
  ).toEqual([current]);
  expect(queryClient.getQueryData(allKey)).toEqual([current, other]);
  expect(queryClient.getQueryData(oneKey)).toEqual(current);
  expect(queryClient.getQueryData(otherKey)).toBe(untouched);
});

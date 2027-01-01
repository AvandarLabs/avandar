import { expect, it, vi } from "vitest";
import { DatasetColumnClient } from "@/clients/datasets/DatasetColumnClient";
import { OfflineColumnCatalog } from "@/clients/datasets/OfflineColumnCatalog/OfflineColumnCatalog";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import {
  mocks,
  A,
  COLUMN_CACHE_KEY,
  source,
  COUNTY_COLUMN,
} from "./liveGadgetData.fixtures";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";

it("warms the workspace column cache after an online field read", async () => {
  mocks.datasets.mockResolvedValue([{ id: A }]);
  mocks.columns.mockResolvedValue([COUNTY_COLUMN]);
  await source.getFields({ datasetIds: [A], mapIds: [], caseTypeIds: [] });
  expect(AvaQueryClient.getQueryData(COLUMN_CACHE_KEY)).toEqual({
    datasets: [{ id: A }],
    columns: [COUNTY_COLUMN],
  });
});

it("stops serving cached offline fields and query columns after dataset column invalidation", async () => {
  mocks.datasets.mockResolvedValue([{ id: A }]);
  mocks.columns.mockResolvedValue([COUNTY_COLUMN]);
  const fields = { datasetIds: [A], mapIds: [], caseTypeIds: [] };
  const ids = [A as Dataset.Id];
  await source.getFields(fields);
  mocks.online = false;
  await expect(source.getFields(fields)).resolves.toMatchObject({
    datasets: { [A]: [COUNTY_COLUMN.name] },
  });
  await expect(OfflineColumnCatalog.getDatasetColumns(ids)).resolves.toEqual([
    COUNTY_COLUMN,
  ]);
  await AvaQueryClient.invalidateQueries({
    queryKey: [DatasetColumnClient.getClientName()],
  });

  await expect(source.getFields(fields)).rejects.toThrow(
    "Columns are not available",
  );
  await expect(
    OfflineColumnCatalog.getDatasetColumns(ids),
  ).resolves.toBeUndefined();
  expect(mocks.columns).toHaveBeenCalledOnce();
});

it.each(["cold", "warm", "invalidated"])(
  "rejects an offline catalog invalidated mid-read after a %s start",
  async (start) => {
    const fields = { datasetIds: [A], mapIds: [], caseTypeIds: [] };
    const ids = [A as Dataset.Id];
    const invalidate = () => {
      return AvaQueryClient.invalidateQueries({
        queryKey: [DatasetColumnClient.getClientName()],
      });
    };
    mocks.datasets.mockResolvedValue([{ id: A }]);
    if (start !== "cold") {
      AvaQueryClient.setQueryData(COLUMN_CACHE_KEY, {
        datasets: [{ id: A }],
        columns: [COUNTY_COLUMN],
      });
    }
    if (start === "invalidated") {
      await invalidate();
    }
    const pending = Promise.withResolvers<Array<typeof COUNTY_COLUMN>>();
    mocks.columns.mockReturnValueOnce(pending.promise);
    const onlineRead = source.getFields(fields);
    await vi.waitFor(() => {
      return expect(mocks.columns).toHaveBeenCalledOnce();
    });
    await invalidate();
    pending.resolve([COUNTY_COLUMN]);
    await expect(onlineRead).resolves.toMatchObject({
      datasets: { [A]: [COUNTY_COLUMN.name] },
    });
    await expect(
      OfflineColumnCatalog.getDatasetColumns(ids),
    ).resolves.toBeUndefined();

    const freshColumn = { ...COUNTY_COLUMN, name: "renamed_county" };
    mocks.columns.mockResolvedValueOnce([freshColumn]);
    await source.getFields(fields);
    await expect(OfflineColumnCatalog.getDatasetColumns(ids)).resolves.toEqual([
      freshColumn,
    ]);
  },
);

it("does not publish an in-flight column read after an account change", async () => {
  mocks.datasets.mockResolvedValue([{ id: A }]);
  const pending = Promise.withResolvers<Array<typeof COUNTY_COLUMN>>();
  mocks.columns.mockReturnValue(pending.promise);
  const read = source.getFields({
    datasetIds: [A],
    mapIds: [],
    caseTypeIds: [],
  });
  await vi.waitFor(() => {
    return expect(mocks.columns).toHaveBeenCalled();
  });
  const callback = mocks.subscribe.mock.calls[0]?.[0];
  expect(callback).toBeDefined();
  callback("SIGNED_IN", { user: { id: "account-b" } });
  mocks.session.mockResolvedValue({ user: { id: "account-b" } });
  pending.resolve([COUNTY_COLUMN]);
  await read.catch(() => {
    return undefined;
  });
  expect(AvaQueryClient.getQueryData(COLUMN_CACHE_KEY)).toBeUndefined();
});

it("does not serve another account's cached fields", async () => {
  AvaQueryClient.setQueryData(COLUMN_CACHE_KEY, {
    datasets: [{ id: A }],
    columns: [COUNTY_COLUMN],
  });
  mocks.session.mockResolvedValue({ user: { id: "account-b" } });
  mocks.online = false;
  await expect(
    source.getFields({ datasetIds: [A], mapIds: [], caseTypeIds: [] }),
  ).rejects.toThrow();
  expect(mocks.columns).not.toHaveBeenCalled();
});

it("rejects distinct values if the account changes during the query", async () => {
  AvaQueryClient.setQueryData(COLUMN_CACHE_KEY, {
    datasets: [{ id: A }],
    columns: [COUNTY_COLUMN],
  });
  mocks.online = false;
  const pending = Promise.withResolvers<{
    values: Array<{ value: string; count: number }>;
    hasMore: boolean;
  }>();
  mocks.distinct.mockReturnValue(pending.promise);
  const result = source.getFieldValues({
    targets: [{ datasetId: A, columnName: COUNTY_COLUMN.name }],
    limit: 10,
  });
  await vi.waitFor(() => {
    return expect(mocks.distinct).toHaveBeenCalled();
  });
  const callback = mocks.subscribe.mock.calls[0]?.[0];
  callback("SIGNED_IN", { user: { id: "account-b" } });
  mocks.session.mockResolvedValue({ user: { id: "account-b" } });
  pending.resolve({ values: [{ value: "private", count: 1 }], hasMore: false });
  await expect(result).rejects.toThrow("account changed");
});

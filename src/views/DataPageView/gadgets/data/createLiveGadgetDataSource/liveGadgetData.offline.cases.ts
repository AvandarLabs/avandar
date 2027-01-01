import { where } from "@avandar/utils";
import { describe, expect, it } from "vitest";
import { AvaMapConfig } from "$/models/AvaMap/AvaMapConfig/AvaMapConfig";
import { DatasetClient } from "@/clients/datasets/DatasetClient/DatasetClient";
import { AvaMapClient } from "@/clients/maps/AvaMapClient/AvaMapClient";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import { createQueryableLayer } from "@/views/GisApp/layers/useMapLayersData/useMapLayersData.fixtures";
import { makeGadgetDataRequestFromBlock } from "../makeGadgetDataRequestFromBlock";
import {
  mocks,
  A,
  B,
  workspaceId,
  COLUMN_CACHE_KEY,
  source,
  _load,
  _chart,
  _map,
  KERN,
  COUNTY_COLUMN,
} from "./liveGadgetData.fixtures";
import type { AvaMap } from "$/models/AvaMap/AvaMap";

describe("offline gadget reads", () => {
  it("uses cached datasets, columns and maps for all three reads", async () => {
    mocks.online = false;
    mocks.datasets.mockRejectedValue(new Error("offline"));
    mocks.columns.mockRejectedValue(new Error("offline"));
    mocks.map.mockRejectedValue(new Error("offline"));
    const filter = where("workspace_id", "eq", workspaceId);
    AvaQueryClient.setQueryData(DatasetClient.QueryKeys.getAll(filter), [
      { id: A },
    ]);
    AvaQueryClient.setQueryData(COLUMN_CACHE_KEY, {
      datasets: [{ id: A }],
      columns: [COUNTY_COLUMN],
    });
    AvaQueryClient.setQueryData(
      AvaMapClient.QueryKeys.getById({ id: A as AvaMap.Id }),
      {
        id: A,
        workspaceId,
      },
    );
    mocks.query.mockResolvedValue({
      result: { id: "result", columns: [], data: [{ n: 1 }], numRows: 1 },
    });
    mocks.distinct.mockResolvedValue({
      values: [{ value: "Kern", count: 1 }],
      hasMore: false,
    });
    expect(
      (
        await source.load(
          makeGadgetDataRequestFromBlock(_chart(`SELECT * FROM "${A}"`)),
          [KERN],
        )
      ).status,
    ).toBe("ready");
    expect(
      (
        await _load({
          kind: "number",
          settings: { query: { sql: `SELECT count(*) FROM "${A}"` } },
        })
      ).status,
    ).toBe("ready");
    expect((await _load(_map())).status).toBe("ready");
    expect(
      await source.getFields({ datasetIds: [A], mapIds: [], caseTypeIds: [] }),
    ).toEqual({ datasets: { [A]: ["county"] }, caseTypes: {} });
    expect(
      await source.getFieldValues({
        targets: [{ datasetId: A, columnName: "county" }],
        limit: 10,
      }),
    ).toEqual({ values: ["Kern"], hasMore: false });
    expect(mocks.datasets).not.toHaveBeenCalled();
    expect(mocks.columns).not.toHaveBeenCalled();
    expect(mocks.map).not.toHaveBeenCalled();
  });
  it("fails without asking the server when a dataset is missing locally", async () => {
    mocks.online = false;
    expect(await _load(_chart(`SELECT * FROM "${A}"`))).toEqual({
      status: "unavailable",
      reason: "failed",
    });
    expect(mocks.datasets).not.toHaveBeenCalled();
    expect(mocks.reasons).not.toHaveBeenCalled();
    expect(mocks.query).not.toHaveBeenCalled();
  });
});

it("does not invoke live clients on missing offline map or column cache entries", async () => {
  mocks.online = false;
  expect(await _load(_map())).toEqual({
    status: "unavailable",
    reason: "failed",
  });
  AvaQueryClient.setQueryData(
    DatasetClient.QueryKeys.getAll(where("workspace_id", "eq", workspaceId)),
    [{ id: A }],
  );
  await expect(
    source.getFields({ datasetIds: [A], mapIds: [], caseTypeIds: [] }),
  ).rejects.toThrow();
  await expect(
    source.getFieldValues({
      targets: [{ datasetId: A, columnName: "county" }],
      limit: 10,
    }),
  ).rejects.toThrow();
  expect(mocks.datasets).not.toHaveBeenCalled();
  expect(mocks.columns).not.toHaveBeenCalled();
  expect(mocks.map).not.toHaveBeenCalled();
  expect(mocks.distinct).not.toHaveBeenCalled();
});

it("continues to read live clients on every online request", async () => {
  mocks.datasets.mockResolvedValue([{ id: A }]);
  mocks.columns.mockResolvedValue([COUNTY_COLUMN]);
  mocks.map.mockResolvedValue({ id: A, workspaceId });
  mocks.query.mockResolvedValue({
    result: { id: "result", columns: [], data: [{ n: 1 }], numRows: 1 },
  });
  mocks.distinct.mockResolvedValue({ values: [], hasMore: false });
  await _load(_chart(`SELECT * FROM "${A}"`));
  await _load(_map());
  await source.getFields({ datasetIds: [A], mapIds: [], caseTypeIds: [] });
  await source.getFieldValues({
    targets: [{ datasetId: A, columnName: "county" }],
    limit: 10,
  });
  expect(mocks.datasets).toHaveBeenCalledTimes(3);
  expect(mocks.columns).toHaveBeenCalledTimes(2);
  expect(mocks.map).toHaveBeenCalledTimes(1);
  expect(mocks.query).toHaveBeenCalledTimes(1);
  expect(mocks.distinct).toHaveBeenCalledTimes(1);
});

it("rejects offline fields and values when requested records are missing from warm metadata", async () => {
  mocks.online = false;
  const filter = where("workspace_id", "eq", workspaceId);
  AvaQueryClient.setQueryData(DatasetClient.QueryKeys.getAll(filter), [
    { id: A },
  ]);
  AvaQueryClient.setQueryData(COLUMN_CACHE_KEY, {
    datasets: [{ id: A }],
    columns: [COUNTY_COLUMN],
  });
  await expect(
    source.getFields({ datasetIds: [A, B], mapIds: [], caseTypeIds: [] }),
  ).rejects.toThrow();
  await expect(
    source.getFieldValues({
      targets: [{ datasetId: B, columnName: "county" }],
      limit: 10,
    }),
  ).rejects.toThrow();
  await expect(
    source.getFieldValues({
      targets: [{ datasetId: A, columnName: "missing" }],
      limit: 10,
    }),
  ).rejects.toThrow();
  expect(await _load(_chart(`SELECT * FROM "${B}"`))).toEqual({
    status: "unavailable",
    reason: "failed",
  });
  expect(mocks.datasets).not.toHaveBeenCalled();
  expect(mocks.distinct).not.toHaveBeenCalled();
});

it("checks a map layer's dataset against offline metadata", async () => {
  mocks.online = false;
  const layer = createQueryableLayer();
  const dataset = layer.source.dataSource!;
  AvaQueryClient.setQueryData(
    AvaMapClient.QueryKeys.getById({ id: A as AvaMap.Id }),
    {
      id: A,
      workspaceId,
      config: { ...AvaMapConfig.makeEmpty(), layers: [layer] },
    },
  );
  const key = DatasetClient.QueryKeys.getAll(
    where("workspace_id", "eq", workspaceId),
  );
  AvaQueryClient.setQueryData(key, []);
  expect(await _load(_map())).toEqual({
    status: "unavailable",
    reason: "failed",
  });
  AvaQueryClient.setQueryData(key, [dataset]);
  expect(await _load(_map())).toEqual({
    status: "ready",
    result: { type: "map" },
  });
  expect(mocks.datasets).not.toHaveBeenCalled();
});

it.each([true, false])(
  "keeps unsupported filter targets empty while online is %s",
  async (online) => {
    mocks.online = online;
    if (!online) {
      const filter = where("workspace_id", "eq", workspaceId);
      AvaQueryClient.setQueryData(DatasetClient.QueryKeys.getAll(filter), []);
      AvaQueryClient.setQueryData(COLUMN_CACHE_KEY, {
        datasets: [],
        columns: [],
      });
    }
    await expect(
      source.getFieldValues({
        targets: [{ caseTypeId: "case", fieldId: "field" }],
        limit: 10,
      }),
    ).resolves.toEqual({ values: [], hasMore: false });
  },
);

it("validates all offline targets before reading distinct values", async () => {
  mocks.online = false;
  const filter = where("workspace_id", "eq", workspaceId);
  AvaQueryClient.setQueryData(DatasetClient.QueryKeys.getAll(filter), [
    { id: A },
  ]);
  AvaQueryClient.setQueryData(COLUMN_CACHE_KEY, {
    datasets: [{ id: A }],
    columns: [COUNTY_COLUMN],
  });
  await expect(
    source.getFieldValues({
      targets: [
        { datasetId: A, columnName: "county" },
        { datasetId: B, columnName: "missing" },
      ],
      limit: 10,
    }),
  ).rejects.toThrow();
  expect(mocks.distinct).not.toHaveBeenCalled();
  expect(mocks.datasets).not.toHaveBeenCalled();
  expect(mocks.columns).not.toHaveBeenCalled();
});

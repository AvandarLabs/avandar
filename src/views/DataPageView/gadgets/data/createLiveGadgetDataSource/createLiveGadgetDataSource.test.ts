/** Exercises live gadget loading against mocked workspace services. */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { where } from "@avandar/utils";
import { DatasetClient } from "@/clients/datasets/DatasetClient/DatasetClient";
import { DatasetColumnClient } from "@/clients/datasets/DatasetColumnClient";
import { getOfflineDatasetColumns } from "@/clients/datasets/offlineColumnCatalog/offlineColumnCatalog";
import { AvaMapClient } from "@/clients/maps/AvaMapClient/AvaMapClient";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import { AvaMapConfig } from "$/models/AvaMap/AvaMapConfig/AvaMapConfig";
import { createQueryableLayer } from "@/views/GisApp/layers/useMapLayersData/useMapLayersData.fixtures";
import { GadgetDescriptors } from "$/models/DataPage/gadgets/GadgetDescriptors/GadgetDescriptors";
import { makeGadgetDataRequestFromBlock } from "../makeGadgetDataRequestFromBlock";
import { createLiveGadgetDataSource } from "./createLiveGadgetDataSource";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { Workspace } from "$/models/Workspace/Workspace";

const mocks = vi.hoisted(() => {
  return {
    online: true,
    datasets: vi.fn(),
    columns: vi.fn(),
    map: vi.fn(),
    reasons: vi.fn(),
    query: vi.fn(),
    distinct: vi.fn(),
    logError: vi.fn(),
    session: vi.fn(),
    subscribe: vi.fn(),
  };
});
vi.mock("@/clients/AuthClient/AuthClient", () => {
  return { AuthClient: { getCurrentSession: mocks.session, onAuthStateChange: mocks.subscribe } };
});
vi.mock("@avandar/browser-utils", async (importOriginal) => {
  return { ...await importOriginal<typeof import("@avandar/browser-utils")>(), getIsOnline: () => mocks.online };
});
vi.mock(
  "@/clients/queries/ColumnDistinctValues/runColumnDistinctValuesQuery/runColumnDistinctValuesQuery",
  () => {
    return { runColumnDistinctValuesQuery: mocks.distinct };
  },
);
vi.mock("@/utils/Logger", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/utils/Logger")>();
  return { Logger: { ...original.Logger, error: mocks.logError } };
});
vi.mock("@/clients/datasets/DatasetClient/DatasetClient", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/clients/datasets/DatasetClient/DatasetClient")>();
  return { DatasetClient: { ...original.DatasetClient, getAll: mocks.datasets } };
});
vi.mock("@/clients/datasets/DatasetColumnClient", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/clients/datasets/DatasetColumnClient")>();
  return { DatasetColumnClient: { ...original.DatasetColumnClient, getAll: mocks.columns } };
});
vi.mock("@/clients/maps/AvaMapClient/AvaMapClient", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/clients/maps/AvaMapClient/AvaMapClient")>();
  return { AvaMapClient: { ...original.AvaMapClient, getById: mocks.map } };
});
vi.mock(
  "@/clients/workspaces/getMissingSourceReasons/getMissingSourceReasons",
  () => {
    return { getMissingSourceReasons: mocks.reasons };
  },
);
vi.mock(
  "@/clients/queries/runStructuredQueryWithMetadata/runStructuredQueryWithMetadata",
  () => {
    return { runStructuredQueryWithMetadata: mocks.query };
  },
);
const A = "00000000-0000-4000-8000-000000000001";
const B = "00000000-0000-4000-8000-000000000002";
const workspaceId = "00000000-0000-4000-8000-000000000003" as Workspace.Id;
const COLUMN_CACHE_KEY = [
  ...DatasetColumnClient.QueryKeys.getAll(),
  "offline-page-columns",
  "account-a",
  workspaceId,
];
const source = createLiveGadgetDataSource({ workspaceId });
function _load(
  block: Pick<DataPageDocument.GadgetBlock, "kind" | "settings">,
): ReturnType<typeof source.load> {
  return source.load(makeGadgetDataRequestFromBlock(block), []);
}
function _chart(sql: string): DataPageDocument.GadgetBlock {
  return {
    id: "block",
    type: "gadget",
    kind: "chart",
    settings: {
      query: { sql },
      columns: { keyedBy: "columnName", vizConfig: { vizType: "table" } },
    },
  };
}
function _map(): DataPageDocument.GadgetBlock {
  return {
    id: "block",
    type: "gadget",
    kind: "map",
    settings: {
      mapId: A,
      view: { type: "saved" },
      showLegend: true,
      isInteractive: true,
    },
  };
}
beforeEach(() => {
  vi.clearAllMocks();
  AvaQueryClient.clear();
  mocks.online = true;
  mocks.session.mockResolvedValue({ user: { id: "account-a" } });
  mocks.subscribe.mockReturnValue({ unsubscribe: vi.fn() });
  mocks.datasets.mockResolvedValue([]);
  mocks.columns.mockResolvedValue([]);
  mocks.reasons.mockResolvedValue(new Map());
});
describe("live gadget data", () => {
  it.each([
    { kind: "unknown", settings: {} },
    {
      kind: "number",
      settings: { query: { sql: "SELECT 1" }, unitPosition: "sideways" },
    },
    { kind: "number", settings: { query: { sql: "" } } },
  ])(
    "rejects invalid or unready $kind settings before reading sources",
    async (block) => {
      expect(await _load(block)).toEqual({
        status: "unavailable",
        reason: "failed",
      });
      expect(mocks.datasets).not.toHaveBeenCalled();
      expect(mocks.map).not.toHaveBeenCalled();
      expect(mocks.reasons).not.toHaveBeenCalled();
      expect(mocks.query).not.toHaveBeenCalled();
    },
  );

  it("returns a failed load when opening the descriptor throws", async () => {
    const opening = vi
      .spyOn(GadgetDescriptors, "openBlock")
      .mockImplementationOnce(() => {
        throw new Error("descriptor could not open");
      });
    try {
      expect(await _load(_chart("SELECT 1"))).toEqual({
        status: "unavailable",
        reason: "failed",
      });
      expect(mocks.datasets).not.toHaveBeenCalled();
      expect(mocks.query).not.toHaveBeenCalled();
    } finally {
      opening.mockRestore();
    }
  });

  it("checks source access before rejecting a ready unsupported request", async () => {
    const chart = GadgetDescriptors.get("chart");
    if (!chart) {
      throw new Error("Chart descriptor missing");
    }
    const unsupported = {
      ...chart,
      kind: "unsupported",
      open: (settings: Parameters<typeof chart.open>[0]) => {
        const opened = chart.open(settings);
        return opened
          ? {
              ...opened,
              kind: "unsupported",
              loadRequest: { type: "unsupported" as const },
            }
          : undefined;
      },
    };
    const descriptors = GadgetDescriptors.all as Array<typeof chart>;
    descriptors.push(unsupported);
    mocks.reasons.mockResolvedValueOnce(new Map([[A, "deleted"]]));
    try {
      expect(
        await _load({
          ..._chart(`SELECT * FROM "${A}"`),
          kind: "unsupported",
        }),
      ).toEqual({ status: "unavailable", reason: "deleted" });
      expect(mocks.datasets).toHaveBeenCalledOnce();
      expect(mocks.query).not.toHaveBeenCalled();
    } finally {
      descriptors.pop();
    }
  });

  it("classifies deleted and restricted datasets before querying", async () => {
    mocks.reasons.mockResolvedValueOnce(new Map([[A, "deleted"]]));
    expect(await _load(_chart(`SELECT * FROM "${A}"`))).toEqual({
      status: "unavailable",
      reason: "deleted",
    });
    mocks.datasets.mockResolvedValue([{ id: A }]);
    mocks.reasons.mockResolvedValueOnce(new Map([[B, "restricted"]]));
    expect(
      await _load(_chart(`SELECT * FROM "${A}" a JOIN "${B}" b ON true`)),
    ).toEqual({ status: "unavailable", reason: "restricted" });
    expect(mocks.query).not.toHaveBeenCalled();
  });
  it("returns empty and retries failed queries on another load", async () => {
    mocks.datasets.mockResolvedValue([{ id: A }]);
    mocks.query
      .mockResolvedValueOnce({
        result: { id: "result", columns: [], data: [], numRows: 0 },
        didAutoLimit: false,
        executedSql: undefined,
      })
      .mockRejectedValueOnce(new Error("failed"))
      .mockResolvedValueOnce({
        result: {
          id: "result",
          columns: [{ name: "x", dataType: "integer" }],
          data: [{ x: 1 }],
          numRows: 1,
        },
        didAutoLimit: false,
        executedSql: undefined,
      });
    const block = _chart(`SELECT * FROM "${A}"`);
    expect(await _load(block)).toEqual({ status: "empty" });
    expect(await _load(block)).toEqual({
      status: "unavailable",
      reason: "failed",
    });
    expect((await _load(block)).status).toBe("ready");
  });
  it("returns a live map for a readable map", async () => {
    mocks.map.mockResolvedValue({ id: A, workspaceId });
    expect(await _load(_map())).toEqual({
      status: "ready",
      result: { type: "map" },
    });
  });
  it("classifies a missing map and one belonging to another workspace", async () => {
    mocks.map
      .mockResolvedValueOnce(undefined)
      .mockResolvedValueOnce({ id: A, workspaceId: B });
    mocks.reasons
      .mockResolvedValueOnce(new Map([[A, "deleted"]]))
      .mockResolvedValueOnce(new Map([[A, "restricted"]]));
    expect(await _load(_map())).toEqual({
      status: "unavailable",
      reason: "deleted",
    });
    expect(await _load(_map())).toEqual({
      status: "unavailable",
      reason: "restricted",
    });
    expect(mocks.reasons).toHaveBeenCalledWith({
      workspaceId,
      datasetIds: [],
      mapIds: [A],
    });
  });
  it("excludes list columns and unreadable datasets from fields", async () => {
    mocks.datasets.mockResolvedValue([{ id: A }]);
    mocks.columns.mockResolvedValue([
      { datasetId: A, name: "county", detectedDataType: "VARCHAR" },
      { datasetId: A, name: "tags", detectedDataType: "LIST" },
      { datasetId: B, name: "secret", detectedDataType: "VARCHAR" },
    ]);
    expect(
      await source.getFields({
        datasetIds: [A, B],
        mapIds: [],
        caseTypeIds: [],
      }),
    ).toEqual({ datasets: { [A]: ["county"] }, caseTypes: {} });
  });
});

const KERN = {
  filterId: "county",
  label: "County",
  target: { datasetId: A, columnName: "county" },
  test: { in: ["Kern"] },
};
const COUNTY_COLUMN = {
  datasetId: A,
  name: "county",
  dataType: "varchar",
  detectedDataType: "VARCHAR",
};

describe("live gadget data with filters", () => {
  beforeEach(() => {
    mocks.datasets.mockResolvedValue([{ id: A }, { id: B }]);
    mocks.query.mockResolvedValue({
      result: { id: "result", columns: [], data: [{ n: 1 }], numRows: 1 },
    });
  });

  it("runs the filtered text", async () => {
    mocks.columns.mockResolvedValue([COUNTY_COLUMN]);
    const sql = `SELECT count(*) AS n FROM "${A}"`;
    const loaded = await source.load(
      makeGadgetDataRequestFromBlock(_chart(sql)),
      [KERN],
    );
    expect(loaded.status).toBe("ready");
    const { rawSql } = mocks.query.mock.calls[0]![0];
    expect(rawSql).toContain(`WITH "${A}" AS (SELECT * FROM "${A}" WHERE`);
    expect(rawSql).toContain("'Kern'");
    expect(rawSql.endsWith(sql)).toBe(true);
  });

  it("filters the result of a query whose rows cannot be filtered", async () => {
    mocks.columns.mockResolvedValue([COUNTY_COLUMN]);
    const sql = `SELECT "county", count(*) AS n FROM "${A}" GROUP BY ALL`;
    await source.load(makeGadgetDataRequestFromBlock(_chart(sql)), [KERN]);
    expect(mocks.query.mock.calls[0]![0].rawSql).toContain(
      `SELECT * FROM (${sql}) AS "_page_result" WHERE`,
    );
  });

  it("fails and logs when a filter cannot be followed", async () => {
    mocks.columns.mockResolvedValue([]);
    const loaded = await source.load(
      makeGadgetDataRequestFromBlock(_chart(`SELECT count(*) FROM "${A}"`)),
      [KERN],
    );
    expect(loaded).toEqual({ status: "unavailable", reason: "failed" });
    expect(mocks.logError).toHaveBeenCalledOnce();
    expect(mocks.query).not.toHaveBeenCalled();
  });

  const countyColumns = [COUNTY_COLUMN, { ...COUNTY_COLUMN, datasetId: B }];
  const countyTargets = [A, B].map((datasetId) => {
    return { datasetId, columnName: "county" };
  });
  it("lists the values of every target once, most common first", async () => {
    mocks.columns.mockResolvedValue(countyColumns);
    mocks.distinct
      .mockResolvedValueOnce({
        values: [
          { value: "Kern", count: 2 },
          { value: "", count: 1 },
        ],
        hasMore: false,
      })
      .mockResolvedValueOnce({
        values: [
          { value: "Kern", count: 1 },
          { value: "Alpine", count: 50 },
        ],
        hasMore: true,
      });
    const listed = await source.getFieldValues({
      targets: countyTargets,
      search: "e",
      limit: 100,
    });
    expect(listed).toEqual({ values: ["Alpine", "Kern"], hasMore: true });
    expect(mocks.distinct).toHaveBeenCalledWith(
      expect.objectContaining({
        dataSource: { id: B },
        search: "e",
        limit: 100,
        column: expect.objectContaining({
          baseColumn: expect.objectContaining({ datasetId: B }),
        }),
      }),
    );
  });

  it("sums counts and breaks ties by name before cutting the list", async () => {
    mocks.columns.mockResolvedValue(countyColumns);
    mocks.distinct
      .mockResolvedValueOnce({
        values: [
          { value: "Yolo", count: 3 },
          { value: "Kern", count: 2 },
        ],
        hasMore: false,
      })
      .mockResolvedValueOnce({
        values: [
          { value: "Kern", count: 2 },
          { value: "Butte", count: 3 },
        ],
        hasMore: false,
      });
    const request = { targets: countyTargets, limit: 2 };
    const listed = await source.getFieldValues(request);
    expect(listed).toEqual({ values: ["Kern", "Butte"], hasMore: true });
  });

  it("says there are more when the joined values pass the limit", async () => {
    mocks.columns.mockResolvedValue([COUNTY_COLUMN]);
    mocks.distinct.mockResolvedValue({
      values: [
        { value: "Kern", count: 2 },
        { value: "Alpine", count: 1 },
      ],
      hasMore: false,
    });
    expect(
      await source.getFieldValues({
        targets: [{ datasetId: A, columnName: "county" }],
        limit: 1,
      }),
    ).toEqual({ values: ["Kern"], hasMore: true });
  });

  it("lists nothing for a field that cannot be read", async () => {
    mocks.datasets.mockResolvedValue([]);
    mocks.columns.mockResolvedValue([COUNTY_COLUMN]);
    expect(
      await source.getFieldValues({
        targets: [{ datasetId: A, columnName: "county" }],
        limit: 10,
      }),
    ).toEqual({ values: [], hasMore: false });
    expect(mocks.distinct).not.toHaveBeenCalled();
  });
});


describe("offline gadget reads", () => {
  it("uses cached datasets, columns and maps for all three reads", async () => {
    mocks.online = false;
    mocks.datasets.mockRejectedValue(new Error("offline"));
    mocks.columns.mockRejectedValue(new Error("offline"));
    mocks.map.mockRejectedValue(new Error("offline"));
    const filter = where("workspace_id", "eq", workspaceId);
    AvaQueryClient.setQueryData(DatasetClient.QueryKeys.getAll(filter), [{ id: A }]);
    AvaQueryClient.setQueryData(COLUMN_CACHE_KEY, { datasets: [{ id: A }], columns: [COUNTY_COLUMN] });
    AvaQueryClient.setQueryData(AvaMapClient.QueryKeys.getById({ id: A }), { id: A, workspaceId });
    mocks.query.mockResolvedValue({ result: { id: "result", columns: [], data: [{ n: 1 }], numRows: 1 } });
    mocks.distinct.mockResolvedValue({ values: [{ value: "Kern", count: 1 }], hasMore: false });
    expect((await source.load(makeGadgetDataRequestFromBlock(_chart(`SELECT * FROM "${A}"`)), [KERN])).status).toBe("ready");
    expect((await _load({ id: "number", type: "gadget", kind: "number", settings: { query: { sql: `SELECT count(*) FROM "${A}"` } } })).status).toBe("ready");
    expect((await _load(_map())).status).toBe("ready");
    expect(await source.getFields({ datasetIds: [A], mapIds: [], caseTypeIds: [] })).toEqual({ datasets: { [A]: ["county"] }, caseTypes: {} });
    expect(await source.getFieldValues({ targets: [{ datasetId: A, columnName: "county" }], limit: 10 })).toEqual({ values: ["Kern"], hasMore: false });
    expect(mocks.datasets).not.toHaveBeenCalled();
    expect(mocks.columns).not.toHaveBeenCalled();
    expect(mocks.map).not.toHaveBeenCalled();
  });
  it("fails without asking the server when a dataset is missing locally", async () => {
    mocks.online = false;
    expect(await _load(_chart(`SELECT * FROM "${A}"`))).toEqual({ status: "unavailable", reason: "failed" });
    expect(mocks.datasets).not.toHaveBeenCalled();
    expect(mocks.reasons).not.toHaveBeenCalled();
    expect(mocks.query).not.toHaveBeenCalled();
  });
});

it("does not invoke live clients on missing offline map or column cache entries", async () => {
  mocks.online = false;
  expect(await _load(_map())).toEqual({ status: "unavailable", reason: "failed" });
  AvaQueryClient.setQueryData(DatasetClient.QueryKeys.getAll(where("workspace_id", "eq", workspaceId)), [{ id: A }]);
  await expect(source.getFields({ datasetIds: [A], mapIds: [], caseTypeIds: [] })).rejects.toThrow();
  await expect(source.getFieldValues({ targets: [{ datasetId: A, columnName: "county" }], limit: 10 })).rejects.toThrow();
  expect(mocks.datasets).not.toHaveBeenCalled();
  expect(mocks.columns).not.toHaveBeenCalled();
  expect(mocks.map).not.toHaveBeenCalled();
  expect(mocks.distinct).not.toHaveBeenCalled();
});

it("continues to read live clients on every online request", async () => {
  mocks.datasets.mockResolvedValue([{ id: A }]);
  mocks.columns.mockResolvedValue([COUNTY_COLUMN]);
  mocks.map.mockResolvedValue({ id: A, workspaceId });
  mocks.query.mockResolvedValue({ result: { id: "result", columns: [], data: [{ n: 1 }], numRows: 1 } });
  mocks.distinct.mockResolvedValue({ values: [], hasMore: false });
  await _load(_chart(`SELECT * FROM "${A}"`));
  await _load(_map());
  await source.getFields({ datasetIds: [A], mapIds: [], caseTypeIds: [] });
  await source.getFieldValues({ targets: [{ datasetId: A, columnName: "county" }], limit: 10 });
  expect(mocks.datasets).toHaveBeenCalledTimes(3);
  expect(mocks.columns).toHaveBeenCalledTimes(2);
  expect(mocks.map).toHaveBeenCalledTimes(1);
  expect(mocks.query).toHaveBeenCalledTimes(1);
  expect(mocks.distinct).toHaveBeenCalledTimes(1);
});


it("rejects offline fields and values when requested records are missing from warm metadata", async () => {
  mocks.online = false;
  const filter = where("workspace_id", "eq", workspaceId);
  AvaQueryClient.setQueryData(DatasetClient.QueryKeys.getAll(filter), [{ id: A }]);
  AvaQueryClient.setQueryData(COLUMN_CACHE_KEY, { datasets: [{ id: A }], columns: [COUNTY_COLUMN] });
  await expect(source.getFields({ datasetIds: [A, B], mapIds: [], caseTypeIds: [] })).rejects.toThrow();
  await expect(source.getFieldValues({ targets: [{ datasetId: B, columnName: "county" }], limit: 10 })).rejects.toThrow();
  await expect(source.getFieldValues({ targets: [{ datasetId: A, columnName: "missing" }], limit: 10 })).rejects.toThrow();
  expect(await _load(_chart(`SELECT * FROM "${B}"`))).toEqual({ status: "unavailable", reason: "failed" });
  expect(mocks.datasets).not.toHaveBeenCalled();
  expect(mocks.distinct).not.toHaveBeenCalled();
});

it("checks a map layer's dataset against offline metadata", async () => {
  mocks.online = false;
  const layer = createQueryableLayer();
  const dataset = layer.source.dataSource!;
  AvaQueryClient.setQueryData(AvaMapClient.QueryKeys.getById({ id: A }), { id: A, workspaceId, config: { ...AvaMapConfig.makeEmpty(), layers: [layer] } });
  const key = DatasetClient.QueryKeys.getAll(where("workspace_id", "eq", workspaceId));
  AvaQueryClient.setQueryData(key, []);
  expect(await _load(_map())).toEqual({ status: "unavailable", reason: "failed" });
  AvaQueryClient.setQueryData(key, [dataset]);
  expect(await _load(_map())).toEqual({ status: "ready", result: { type: "map" } });
  expect(mocks.datasets).not.toHaveBeenCalled();
});

it.each([true, false])("keeps unsupported filter targets empty while online is %s", async (online) => {
  mocks.online = online;
  if (!online) {
    const filter = where("workspace_id", "eq", workspaceId);
    AvaQueryClient.setQueryData(DatasetClient.QueryKeys.getAll(filter), []);
    AvaQueryClient.setQueryData(COLUMN_CACHE_KEY, { datasets: [], columns: [] });
  }
  await expect(source.getFieldValues({ targets: [{ caseTypeId: "case", fieldId: "field" }], limit: 10 })).resolves.toEqual({ values: [], hasMore: false });
});

it("validates all offline targets before reading distinct values", async () => {
  mocks.online = false;
  const filter = where("workspace_id", "eq", workspaceId);
  AvaQueryClient.setQueryData(DatasetClient.QueryKeys.getAll(filter), [{ id: A }]);
  AvaQueryClient.setQueryData(COLUMN_CACHE_KEY, { datasets: [{ id: A }], columns: [COUNTY_COLUMN] });
  await expect(source.getFieldValues({ targets: [{ datasetId: A, columnName: "county" }, { datasetId: B, columnName: "missing" }], limit: 10 })).rejects.toThrow();
  expect(mocks.distinct).not.toHaveBeenCalled();
  expect(mocks.datasets).not.toHaveBeenCalled();
  expect(mocks.columns).not.toHaveBeenCalled();
});


it("warms the workspace column cache after an online field read", async () => {
  mocks.datasets.mockResolvedValue([{ id: A }]);
  mocks.columns.mockResolvedValue([COUNTY_COLUMN]);
  await source.getFields({ datasetIds: [A], mapIds: [], caseTypeIds: [] });
  expect(AvaQueryClient.getQueryData(COLUMN_CACHE_KEY)).toEqual({ datasets: [{ id: A }], columns: [COUNTY_COLUMN] });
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
  await expect(getOfflineDatasetColumns(ids)).resolves.toEqual([COUNTY_COLUMN]);
  await AvaQueryClient.invalidateQueries({
    queryKey: [DatasetColumnClient.getClientName()],
  });

  await expect(source.getFields(fields)).rejects.toThrow("Columns are not available");
  await expect(getOfflineDatasetColumns(ids)).resolves.toBeUndefined();
  expect(mocks.columns).toHaveBeenCalledOnce();
});

it.each(["cold", "warm", "invalidated"])("rejects an offline catalog invalidated mid-read after a %s start", async (start) => {
  const fields = { datasetIds: [A], mapIds: [], caseTypeIds: [] };
  const ids = [A as Dataset.Id];
  const invalidate = () => AvaQueryClient.invalidateQueries({
    queryKey: [DatasetColumnClient.getClientName()],
  });
  mocks.datasets.mockResolvedValue([{ id: A }]);
  if (start !== "cold") {
    AvaQueryClient.setQueryData(COLUMN_CACHE_KEY, { datasets: [{ id: A }], columns: [COUNTY_COLUMN] });
  }
  if (start === "invalidated") {
    await invalidate();
  }
  const pending = Promise.withResolvers<typeof COUNTY_COLUMN[]>();
  mocks.columns.mockReturnValueOnce(pending.promise);
  const onlineRead = source.getFields(fields);
  await vi.waitFor(() => expect(mocks.columns).toHaveBeenCalledOnce());
  await invalidate();
  pending.resolve([COUNTY_COLUMN]);
  await expect(onlineRead).resolves.toMatchObject({ datasets: { [A]: [COUNTY_COLUMN.name] } });
  await expect(getOfflineDatasetColumns(ids)).resolves.toBeUndefined();

  const freshColumn = { ...COUNTY_COLUMN, name: "renamed_county" };
  mocks.columns.mockResolvedValueOnce([freshColumn]);
  await source.getFields(fields);
  await expect(getOfflineDatasetColumns(ids)).resolves.toEqual([freshColumn]);
});

it("does not publish an in-flight column read after an account change", async () => {
  mocks.datasets.mockResolvedValue([{ id: A }]);
  const pending = Promise.withResolvers<typeof COUNTY_COLUMN[]>();
  mocks.columns.mockReturnValue(pending.promise);
  const read = source.getFields({ datasetIds: [A], mapIds: [], caseTypeIds: [] });
  await vi.waitFor(() => expect(mocks.columns).toHaveBeenCalled());
  const callback = mocks.subscribe.mock.calls[0]?.[0];
  expect(callback).toBeDefined();
  callback("SIGNED_IN", { user: { id: "account-b" } });
  mocks.session.mockResolvedValue({ user: { id: "account-b" } });
  pending.resolve([COUNTY_COLUMN]);
  await read.catch(() => undefined);
  expect(AvaQueryClient.getQueryData(COLUMN_CACHE_KEY)).toBeUndefined();
});


it("does not serve another account's cached fields", async () => {
  AvaQueryClient.setQueryData(COLUMN_CACHE_KEY, { datasets: [{ id: A }], columns: [COUNTY_COLUMN] });
  mocks.session.mockResolvedValue({ user: { id: "account-b" } });
  mocks.online = false;
  await expect(source.getFields({ datasetIds: [A], mapIds: [], caseTypeIds: [] })).rejects.toThrow();
  expect(mocks.columns).not.toHaveBeenCalled();
});

it("rejects distinct values if the account changes during the query", async () => {
  AvaQueryClient.setQueryData(COLUMN_CACHE_KEY, { datasets: [{ id: A }], columns: [COUNTY_COLUMN] });
  mocks.online = false;
  const pending = Promise.withResolvers<{ values: { value: string; count: number }[]; hasMore: boolean }>();
  mocks.distinct.mockReturnValue(pending.promise);
  const result = source.getFieldValues({ targets: [{ datasetId: A, columnName: COUNTY_COLUMN.name }], limit: 10 });
  await vi.waitFor(() => expect(mocks.distinct).toHaveBeenCalled());
  const callback = mocks.subscribe.mock.calls[0]?.[0];
  callback("SIGNED_IN", { user: { id: "account-b" } });
  mocks.session.mockResolvedValue({ user: { id: "account-b" } });
  pending.resolve({ values: [{ value: "private", count: 1 }], hasMore: false });
  await expect(result).rejects.toThrow("account changed");
});

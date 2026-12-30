/** Exercises live gadget loading against mocked workspace services. */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createLiveGadgetDataSource } from "./createLiveGadgetDataSource";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { Workspace } from "$/models/Workspace/Workspace";

const mocks = vi.hoisted(() => {
  return {
    datasets: vi.fn(),
    columns: vi.fn(),
    map: vi.fn(),
    reasons: vi.fn(),
    query: vi.fn(),
  };
});
vi.mock("@/clients/datasets/DatasetClient/DatasetClient", () => {
  return {
    DatasetClient: { getAll: mocks.datasets },
  };
});
vi.mock("@/clients/datasets/DatasetColumnClient", () => {
  return {
    DatasetColumnClient: { getAll: mocks.columns },
  };
});
vi.mock("@/clients/maps/AvaMapClient/AvaMapClient", () => {
  return {
    AvaMapClient: { getById: mocks.map },
  };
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
const source = createLiveGadgetDataSource({ workspaceId });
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
  mocks.datasets.mockResolvedValue([]);
  mocks.columns.mockResolvedValue([]);
  mocks.reasons.mockResolvedValue(new Map());
});
describe("live gadget data", () => {
  it("classifies deleted and restricted datasets before querying", async () => {
    mocks.reasons.mockResolvedValueOnce(new Map([[A, "deleted"]]));
    expect(await source.load(_chart(`SELECT * FROM "${A}"`), [])).toEqual({
      status: "unavailable",
      reason: "deleted",
    });
    mocks.datasets.mockResolvedValue([{ id: A }]);
    mocks.reasons.mockResolvedValueOnce(new Map([[B, "restricted"]]));
    expect(
      await source.load(
        _chart(`SELECT * FROM "${A}" a JOIN "${B}" b ON true`),
        [],
      ),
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
    expect(await source.load(block, [])).toEqual({ status: "empty" });
    expect(await source.load(block, [])).toEqual({
      status: "unavailable",
      reason: "failed",
    });
    expect((await source.load(block, [])).status).toBe("ready");
  });
  it("returns a live map for a readable map", async () => {
    mocks.map.mockResolvedValue({ id: A, workspaceId });
    expect(await source.load(_map(), [])).toEqual({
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
    expect(await source.load(_map(), [])).toEqual({
      status: "unavailable",
      reason: "deleted",
    });
    expect(await source.load(_map(), [])).toEqual({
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

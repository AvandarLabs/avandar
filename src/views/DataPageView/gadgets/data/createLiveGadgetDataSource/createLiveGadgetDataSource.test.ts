/** Exercises live gadget loading against mocked workspace services. */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { GadgetDescriptors } from "$/models/DataPage/gadgets/GadgetDescriptors/GadgetDescriptors";
import { makeGadgetDataRequestFromBlock } from "../makeGadgetDataRequestFromBlock";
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

import { describe, expect, it, vi } from "vitest";
import { GadgetDescriptors } from "$/models/DataPage/gadgets/GadgetDescriptors/GadgetDescriptors";
import { makeGadgetDataRequestFromBlock } from "../../makeGadgetDataRequestFromBlock";
import {
  mocks,
  A,
  B,
  workspaceId,
  source,
  load,
  makeChart,
  map,
} from "./createLiveGadgetDataSource.testFixtures";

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
      expect(await load(block)).toEqual({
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
      expect(await load(makeChart("SELECT 1"))).toEqual({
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
        await load({
          ...makeChart(`SELECT * FROM "${A}"`),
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
    expect(await load(makeChart(`SELECT * FROM "${A}"`))).toEqual({
      status: "unavailable",
      reason: "deleted",
    });
    mocks.datasets.mockResolvedValue([{ id: A }]);
    mocks.reasons.mockResolvedValueOnce(new Map([[B, "restricted"]]));
    expect(
      await load(makeChart(`SELECT * FROM "${A}" a JOIN "${B}" b ON true`)),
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
    const block = makeChart(`SELECT * FROM "${A}"`);
    expect(await load(block)).toEqual({ status: "empty" });
    expect(await load(block)).toEqual({
      status: "unavailable",
      reason: "failed",
    });
    expect((await load(block)).status).toBe("ready");
  });
  it("returns a live map for a readable map", async () => {
    mocks.map.mockResolvedValue({ id: A, workspaceId });
    expect(await load(map())).toEqual({
      status: "ready",
      result: { type: "map" },
    });
  });
  it("hands a reader's live map to the viewer before reading map or layer data", async () => {
    expect(
      await source.load(
        {
          ...makeGadgetDataRequestFromBlock(map()),
          checkMapAccessInViewer: true,
        },
        [],
      ),
    ).toEqual({ status: "ready", result: { type: "map" } });
    expect(mocks.map).not.toHaveBeenCalled();
    expect(mocks.datasets).not.toHaveBeenCalled();
    expect(mocks.query).not.toHaveBeenCalled();
  });
  it("classifies a missing map and one belonging to another workspace", async () => {
    mocks.map
      .mockResolvedValueOnce(undefined)
      .mockResolvedValueOnce({ id: A, workspaceId: B });
    mocks.reasons
      .mockResolvedValueOnce(new Map([[A, "deleted"]]))
      .mockResolvedValueOnce(new Map([[A, "restricted"]]));
    expect(await load(map())).toEqual({
      status: "unavailable",
      reason: "deleted",
    });
    expect(await load(map())).toEqual({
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

await vi.hoisted(async () => {
  await import("./createLiveGadgetDataSource.testFixtures");
});

import { beforeEach, describe, expect, it, vi } from "vitest";
import { getMissingSourceReasons } from "@/clients/workspaces/getMissingSourceReasons/getMissingSourceReasons";

const { rpcMock, throwOnErrorMock, logErrorMock } = vi.hoisted(() => {
  return {
    rpcMock: vi.fn(),
    throwOnErrorMock: vi.fn(),
    logErrorMock: vi.fn(),
  };
});

vi.mock("$/db/supabase/AvaSupabase.ts", () => {
  return {
    AvaSupabase: {
      db: () => {
        return { rpc: rpcMock };
      },
    },
  };
});

vi.mock("@/utils/Logger", () => {
  return { Logger: { error: logErrorMock } };
});

beforeEach(() => {
  rpcMock.mockReset();
  throwOnErrorMock.mockReset();
  logErrorMock.mockReset();
  rpcMock.mockReturnValue({ throwOnError: throwOnErrorMock });
});

describe("getMissingSourceReasons", () => {
  it("returns the RPC reasons for the requested workspace and source IDs", async () => {
    throwOnErrorMock.mockResolvedValue({
      data: [
        { source_id: "dataset-deleted", reason: "deleted" },
        { source_id: "dataset-hidden", reason: "restricted" },
        { source_id: "map-hidden", reason: "restricted" },
      ],
    });

    const result = await getMissingSourceReasons({
      workspaceId: "workspace",
      datasetIds: ["dataset-deleted", "dataset-hidden"],
      mapIds: ["map-hidden"],
    });

    expect(result).toEqual(
      new Map([
        ["dataset-deleted", "deleted"],
        ["dataset-hidden", "restricted"],
        ["map-hidden", "restricted"],
      ]),
    );
    expect(rpcMock).toHaveBeenCalledWith(
      "rpc_workspaces__get_missing_source_reasons",
      {
        p_workspace_id: "workspace",
        p_dataset_ids: ["dataset-deleted", "dataset-hidden"],
        p_map_ids: ["map-hidden"],
      },
    );
    expect(logErrorMock).not.toHaveBeenCalled();
  });

  it("returns restricted for every requested ID when the RPC rejects", async () => {
    const error = new Error("The request failed");
    throwOnErrorMock.mockRejectedValue(error);

    const result = await getMissingSourceReasons({
      workspaceId: "workspace",
      datasetIds: ["dataset-1", "dataset-2"],
      mapIds: ["map-1"],
    });

    expect(result).toEqual(
      new Map([
        ["dataset-1", "restricted"],
        ["dataset-2", "restricted"],
        ["map-1", "restricted"],
      ]),
    );
    expect(logErrorMock).toHaveBeenCalledWith(error, expect.any(Object));
  });

  it("returns restricted when creating the request throws", async () => {
    const error = new Error("The client is unavailable");
    rpcMock.mockImplementation(() => {
      throw error;
    });

    expect(
      await getMissingSourceReasons({
        workspaceId: "workspace",
        datasetIds: [],
        mapIds: ["map-1"],
      }),
    ).toEqual(new Map([["map-1", "restricted"]]));
    expect(logErrorMock).toHaveBeenCalledWith(error, expect.any(Object));
  });

  it.each([
    { data: null },
    { data: [{ source_id: "dataset-1", reason: "unknown" }] },
    {
      data: [
        { source_id: "dataset-1", reason: "deleted" },
        { source_id: "map-1", reason: null },
      ],
    },
  ])(
    "returns restricted for all IDs when response data is invalid: %j",
    async ({ data }) => {
      throwOnErrorMock.mockResolvedValue({ data });

      expect(
        await getMissingSourceReasons({
          workspaceId: "workspace",
          datasetIds: ["dataset-1"],
          mapIds: ["map-1"],
        }),
      ).toEqual(
        new Map([
          ["dataset-1", "restricted"],
          ["map-1", "restricted"],
        ]),
      );
      expect(logErrorMock).toHaveBeenCalledOnce();
    },
  );

  it("keeps omitted IDs restricted and ignores unrequested response IDs", async () => {
    throwOnErrorMock.mockResolvedValue({
      data: [
        { source_id: "dataset-1", reason: "deleted" },
        { source_id: "unrequested", reason: "restricted" },
      ],
    });

    expect(
      await getMissingSourceReasons({
        workspaceId: "workspace",
        datasetIds: ["dataset-1"],
        mapIds: ["map-1"],
      }),
    ).toEqual(
      new Map([
        ["dataset-1", "deleted"],
        ["map-1", "restricted"],
      ]),
    );
  });

  it("returns an empty map without a request when there are no source IDs", async () => {
    expect(
      await getMissingSourceReasons({
        workspaceId: "workspace",
        datasetIds: [],
        mapIds: [],
      }),
    ).toEqual(new Map());
    expect(rpcMock).not.toHaveBeenCalled();
  });
});

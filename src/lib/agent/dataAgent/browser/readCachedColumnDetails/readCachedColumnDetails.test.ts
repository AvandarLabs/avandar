import { afterEach, describe, expect, it, vi } from "vitest";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import {
  clearCachedColumnDetails,
  readCachedColumnDetails,
} from "@/lib/agent/dataAgent/browser/readCachedColumnDetails/readCachedColumnDetails";
import { COLUMN_DETAILS_QUERY_KEY } from "@/lib/agent/dataAgent/browser/readCachedColumnDetails/readCachedColumnDetails.constants";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { ColumnDetails } from "@/lib/agent/dataAgent/columnDetails/ColumnDetails";
import type { ReadColumnDetailsRequest } from "@/lib/agent/dataAgent/DataAgentHost";

const OWNER = { workspaceId: "workspace-1" as Workspace.Id, userId: "user-1" };

const DETAILS: ColumnDetails = {
  rowCount: 2,
  columns: [
    {
      name: "Estado",
      filledCount: 2,
      distinctCount: 1,
      isDistinctExact: true,
    },
  ],
};

const { readColumnDetailsMock, runQueryMock } = vi.hoisted(() => {
  return { readColumnDetailsMock: vi.fn(), runQueryMock: vi.fn() };
});

vi.mock("@avandar/browser-utils", async (importOriginal) => {
  const original =
    await importOriginal<typeof import("@avandar/browser-utils")>();
  return {
    ...original,
    getIsOnline: () => {
      return true;
    },
  };
});

vi.mock("@/clients/qetl/WorkspaceQuerySession/WorkspaceQuerySession", () => {
  return { WorkspaceQuerySession: { runQuery: runQueryMock } };
});

vi.mock(
  "@/lib/agent/dataAgent/columnDetails/readColumnDetails/readColumnDetails",
  () => {
    return { readColumnDetails: readColumnDetailsMock };
  },
);

function _read(
  overrides: Partial<ReadColumnDetailsRequest> & {
    owner?: Parameters<typeof readCachedColumnDetails>[0]["owner"];
  } = {},
): ReturnType<typeof readCachedColumnDetails> {
  const { owner = OWNER, ...request } = overrides;
  return readCachedColumnDetails({
    request: {
      tableName: "requests",
      columns: [{ name: "Estado", dataType: "varchar" }],
      includesLabels: true,
      ...request,
    },
    owner,
  });
}

afterEach(() => {
  AvaQueryClient.clear();
  vi.resetAllMocks();
  vi.restoreAllMocks();
});

describe("readCachedColumnDetails", () => {
  it("reads the same columns once for a follow-up question", async () => {
    readColumnDetailsMock.mockResolvedValue(DETAILS);

    await _read();
    const second = await _read();

    expect(second).toEqual(DETAILS);
    expect(readColumnDetailsMock).toHaveBeenCalledTimes(1);
  });

  it("reads again when labels are asked for after a read without them", async () => {
    readColumnDetailsMock.mockResolvedValue(DETAILS);

    await _read({ includesLabels: false });
    await _read({ includesLabels: true });

    expect(readColumnDetailsMock).toHaveBeenCalledTimes(2);
  });

  it.each([
    { workspaceId: "workspace-2" as Workspace.Id, userId: OWNER.userId },
    { workspaceId: OWNER.workspaceId, userId: "user-2" },
    { workspaceId: OWNER.workspaceId, userId: undefined },
  ])("does not reuse another owner's details: %j", async (owner) => {
    readColumnDetailsMock.mockResolvedValue(DETAILS);

    await _read();
    await _read({ owner });

    expect(readColumnDetailsMock).toHaveBeenCalledTimes(2);
  });

  it("reads a different column set instead of reusing earlier details", async () => {
    readColumnDetailsMock.mockResolvedValue(DETAILS);

    await _read();
    await _read({ columns: [{ name: "Tipo", dataType: "varchar" }] });

    expect(readColumnDetailsMock).toHaveBeenCalledTimes(2);
  });

  it("reads the columns again after six minutes", async () => {
    const now = vi.spyOn(Date, "now").mockReturnValue(1000);
    readColumnDetailsMock.mockResolvedValue(DETAILS);
    await _read();

    now.mockReturnValue(1000 + 6 * 60 * 1000);
    await _read();

    expect(readColumnDetailsMock).toHaveBeenCalledTimes(2);
  });

  it("marks the result so it is never saved to disk", async () => {
    readColumnDetailsMock.mockResolvedValue(DETAILS);

    await _read();

    const [query] = AvaQueryClient.getQueryCache().findAll({
      queryKey: [COLUMN_DETAILS_QUERY_KEY],
    });
    expect(query?.meta).toEqual({ persist: false });
  });

  it("returns the message of a failed read, and reads again next time", async () => {
    readColumnDetailsMock
      .mockResolvedValueOnce({ error: "out of memory" })
      .mockResolvedValueOnce(DETAILS);

    expect(await _read()).toEqual({ error: "out of memory" });
    expect(await _read()).toEqual(DETAILS);
  });

  it("runs its queries in the owner's workspace", async () => {
    const controller = new AbortController();
    runQueryMock.mockResolvedValue({ data: [] });
    readColumnDetailsMock.mockImplementation(async ({ runQuery: run }) => {
      await run("SELECT 1");
      return DETAILS;
    });

    await _read({ signal: controller.signal });

    expect(runQueryMock).toHaveBeenCalledWith(
      expect.objectContaining({
        rawSql: "SELECT 1",
        workspaceId: "workspace-1",
        signal: controller.signal,
      }),
    );
  });

  it("deletes only the cleared dataset's details", async () => {
    readColumnDetailsMock.mockResolvedValue(DETAILS);
    await _read();
    await _read({ tableName: "beds" });

    clearCachedColumnDetails({ owner: OWNER, tableName: "requests" });

    const keys = AvaQueryClient.getQueryCache()
      .findAll({ queryKey: [COLUMN_DETAILS_QUERY_KEY] })
      .map((query) => {
        return query.queryKey[3];
      });
    expect(keys).toEqual(["beds"]);
  });

  it("keeps another owner's details when a dataset is cleared", async () => {
    const otherOwner = { ...OWNER, userId: "user-2" };
    readColumnDetailsMock.mockResolvedValue(DETAILS);
    await _read();
    await _read({ owner: otherOwner });

    clearCachedColumnDetails({ owner: OWNER, tableName: "requests" });
    await _read({ owner: otherOwner });
    await _read();

    expect(readColumnDetailsMock).toHaveBeenCalledTimes(3);
  });

  it("does not restore a cleared dataset from a late read", async () => {
    const earlier = Promise.withResolvers<ColumnDetails>();
    const refreshed = { ...DETAILS, rowCount: 3 };
    readColumnDetailsMock
      .mockReturnValueOnce(earlier.promise)
      .mockResolvedValueOnce(refreshed);
    const pending = _read();

    clearCachedColumnDetails({ owner: OWNER, tableName: "requests" });
    expect(await _read()).toEqual(refreshed);
    earlier.resolve(DETAILS);
    await pending;

    expect(await _read()).toEqual(refreshed);
    expect(readColumnDetailsMock).toHaveBeenCalledTimes(2);
  });
});

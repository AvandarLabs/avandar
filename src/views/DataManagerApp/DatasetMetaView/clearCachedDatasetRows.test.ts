import { beforeEach, describe, expect, it, vi } from "vitest";
import { makePrincipalKeyFromWorkspaceSession } from "$/models/relations/RelationCacheKey/RelationCacheKey";
import { DatasetDuckDbCoordinator } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import { clearCachedDatasetRows } from "@/views/DataManagerApp/DatasetMetaView/clearCachedDatasetRows";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { User } from "$/models/User/User";
import type { Workspace } from "$/models/Workspace/Workspace";

const {
  dropLocalDatasetMock,
  evictMock,
  virtualGetAllMock,
  membershipGetAllMock,
  crosswalkGetAllMock,
} = vi.hoisted(() => {
  return {
    dropLocalDatasetMock: vi.fn(),
    evictMock: vi.fn(),
    virtualGetAllMock: vi.fn(),
    membershipGetAllMock: vi.fn(),
    crosswalkGetAllMock: vi.fn(),
  };
});

/** A cached client whose `getAll` is `getAll`. */
function _cachedClient(getAll: unknown) {
  return {
    withCache: () => {
      return {
        withEnsureQueryData: () => {
          return { getAll };
        },
      };
    },
  };
}

vi.mock("@/clients/datasets/LocalDatasetClient/LocalDatasetClient", () => {
  return { LocalDatasetClient: { dropLocalDataset: dropLocalDatasetMock } };
});
vi.mock(
  "@/clients/qetl/RelationCache/DexieRelationCache/DexieRelationCache",
  () => {
    return { DexieRelationCache: { evict: evictMock } };
  },
);
vi.mock("@/clients/datasets/source-datasets/VirtualDatasetClient", () => {
  return { VirtualDatasetClient: _cachedClient(virtualGetAllMock) };
});
vi.mock("@/clients/crosswalks/CrosswalkDatasetClient", () => {
  return { CrosswalkDatasetClient: { getAll: membershipGetAllMock } };
});
vi.mock("@/clients/crosswalks/CrosswalkClient", () => {
  return { CrosswalkClient: { getAll: crosswalkGetAllMock } };
});

const SHEET_ID = "22222222-2222-4222-8222-222222222222" as Dataset.Id;
const LINKED_ID = "33333333-3333-4333-8333-333333333333" as Dataset.Id;
const COMBINED_ID = "66666666-6666-4666-8666-666666666666" as Dataset.Id;
const OPTIONS = {
  datasetId: SHEET_ID,
  userId: "44444444-4444-4444-8444-444444444444" as User.Id,
  workspaceId: "55555555-5555-4555-8555-555555555555" as Workspace.Id,
};
const PRINCIPAL = makePrincipalKeyFromWorkspaceSession({
  workspaceId: OPTIONS.workspaceId,
  userId: OPTIONS.userId,
});

beforeEach(() => {
  vi.clearAllMocks();
  virtualGetAllMock.mockResolvedValue([]);
  membershipGetAllMock.mockResolvedValue([]);
  crosswalkGetAllMock.mockResolvedValue([]);
});

describe("clearCachedDatasetRows", () => {
  it("clears the linked datasets that read the dataset too", async () => {
    virtualGetAllMock.mockResolvedValue([{ datasetId: LINKED_ID }]);

    await clearCachedDatasetRows(OPTIONS);

    expect(virtualGetAllMock).toHaveBeenCalledWith({
      where: { linked_source_dataset_id: { eq: SHEET_ID } },
    });
    expect(evictMock).toHaveBeenCalledWith(
      [
        { kind: "dataset", id: SHEET_ID },
        { kind: "dataset", id: LINKED_ID },
      ],
      PRINCIPAL,
    );
    expect(dropLocalDatasetMock).toHaveBeenCalledWith(
      expect.objectContaining({ datasetId: LINKED_ID }),
    );
  });

  it("clears the combined datasets of every crosswalk that stacks the dataset", async () => {
    membershipGetAllMock.mockResolvedValue([
      { crosswalkId: "crosswalk-1" },
      { crosswalkId: "crosswalk-2" },
    ]);
    crosswalkGetAllMock.mockResolvedValue([
      { id: "crosswalk-1", outputDatasetId: COMBINED_ID },
      { id: "crosswalk-2", outputDatasetId: undefined },
    ]);

    await clearCachedDatasetRows(OPTIONS);

    expect(membershipGetAllMock).toHaveBeenCalledWith({
      where: { dataset_id: { eq: SHEET_ID } },
    });
    expect(crosswalkGetAllMock).toHaveBeenCalledWith({
      where: { id: { in: ["crosswalk-1", "crosswalk-2"] } },
    });
    expect(evictMock).toHaveBeenCalledWith(
      [
        { kind: "dataset", id: SHEET_ID },
        { kind: "dataset", id: COMBINED_ID },
      ],
      PRINCIPAL,
    );
    expect(dropLocalDatasetMock).toHaveBeenCalledWith(
      expect.objectContaining({ datasetId: COMBINED_ID }),
    );
  });

  it("finds a crosswalk a dataset joined since the last refresh", async () => {
    await clearCachedDatasetRows(OPTIONS);
    expect(evictMock).toHaveBeenLastCalledWith(
      [{ kind: "dataset", id: SHEET_ID }],
      PRINCIPAL,
    );

    membershipGetAllMock.mockResolvedValue([{ crosswalkId: "crosswalk-1" }]);
    crosswalkGetAllMock.mockResolvedValue([
      { id: "crosswalk-1", outputDatasetId: COMBINED_ID },
    ]);
    await clearCachedDatasetRows(OPTIONS);

    expect(membershipGetAllMock).toHaveBeenCalledTimes(2);
    expect(evictMock).toHaveBeenLastCalledWith(
      [
        { kind: "dataset", id: SHEET_ID },
        { kind: "dataset", id: COMBINED_ID },
      ],
      PRINCIPAL,
    );
  });

  it("reads no crosswalk for a dataset no crosswalk stacks", async () => {
    await clearCachedDatasetRows(OPTIONS);

    expect(crosswalkGetAllMock).not.toHaveBeenCalled();
  });

  it("still clears the dataset when its linked or combined datasets cannot be read", async () => {
    virtualGetAllMock.mockRejectedValue(new Error("Failed to fetch"));
    membershipGetAllMock.mockRejectedValue(new Error("Failed to fetch"));

    await clearCachedDatasetRows(OPTIONS);

    expect(evictMock).toHaveBeenCalledWith(
      [{ kind: "dataset", id: SHEET_ID }],
      PRINCIPAL,
    );
    expect(dropLocalDatasetMock).toHaveBeenCalledWith(
      expect.objectContaining({ datasetId: SHEET_ID }),
    );
  });

  it("holds off an operation on a linked dataset until its copy is gone, even after another copy fails to drop", async () => {
    const linkedDrop = Promise.withResolvers<void>();
    const dropError = new Error("Could not drop the table");
    const events: string[] = [];
    virtualGetAllMock.mockResolvedValue([{ datasetId: LINKED_ID }]);
    dropLocalDatasetMock.mockImplementation(
      async (options: { datasetId: Dataset.Id }) => {
        if (options.datasetId === SHEET_ID) {
          throw dropError;
        }
        await linkedDrop.promise;
        events.push("linked copy dropped");
      },
    );

    const clearing = clearCachedDatasetRows(OPTIONS);
    const clearingFailure = clearing.catch((error: unknown) => {
      return error;
    });
    await vi.waitFor(() => {
      expect(dropLocalDatasetMock).toHaveBeenCalledTimes(2);
    });
    const waiting =
      DatasetDuckDbCoordinator.runCoordinatedDatasetDuckDbOperation({
        datasetIds: [LINKED_ID],
        operation: async () => {
          events.push("waiting operation started");
        },
      });
    // Long enough for a lease released by the failed drop to be handed over.
    await new Promise((resolve) => {
      setTimeout(resolve, 20);
    });
    linkedDrop.resolve();
    await waiting;

    expect(events).toEqual([
      "linked copy dropped",
      "waiting operation started",
    ]);
    expect(await clearingFailure).toBe(dropError);
  });
});

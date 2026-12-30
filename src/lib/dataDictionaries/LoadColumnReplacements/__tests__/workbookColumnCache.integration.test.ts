import { Model } from "@avandar/models";
import { focusManager, QueryObserver } from "@tanstack/react-query";
import { expect, it, vi } from "vitest";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import {
  DATASET_ID,
  GENDER,
  COLUMNS_QUERY_KEY,
} from "./loadColumnReplacements.fixtures";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";

const { refreshWorkbookColumnCache } =
  await import("../refreshWorkbookColumnCache");
const { DatasetDuckDbCoordinator } =
  await import("@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator");
const OTHER_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa" as Dataset.Id;
const OTHER = Model.make("DatasetColumn", {
  ...GENDER,
  datasetId: OTHER_ID,
  name: "Other",
});
const OLD = Model.make("DatasetColumn", { ...GENDER, name: "Old" });
const CURRENT = Model.make("DatasetColumn", { ...GENDER, name: "New" });
const WORKSPACE = [
  "DatasetColumnClient",
  "getAll",
  { where: { workspace_id: { eq: GENDER.workspaceId } } },
];
const UNRELATED = [
  "DatasetColumnClient",
  "getAll",
  { where: { workspace_id: { eq: "another-workspace" } } },
];
const MIXED = [
  "DatasetColumnClient",
  "getAll",
  { where: { dataset_id: { in: [DATASET_ID, OTHER_ID] } } },
];

it("refreshes workspace snapshots without disturbing another workspace's first fetch", async () => {
  AvaQueryClient.setQueryData(WORKSPACE, [OLD, OTHER]);
  const pending = Promise.withResolvers<DatasetColumn.T[]>();
  const observer = new QueryObserver(AvaQueryClient, {
    queryKey: UNRELATED,
    queryFn: vi.fn().mockReturnValue(pending.promise),
  });
  const stop = observer.subscribe(() => {});
  try {
    await refreshWorkbookColumnCache({
      datasetId: DATASET_ID,
      columns: [CURRENT],
    });
    expect(AvaQueryClient.getQueryData(WORKSPACE)).toEqual([OTHER, CURRENT]);
    pending.resolve([OTHER]);
    await vi.waitFor(() => {
      return expect(observer.getCurrentResult().data).toEqual([OTHER]);
    });
  } finally {
    stop();
  }
});

it("releases the lease and a queued drop while an incomplete observer retries in the background", async () => {
  const first = Promise.withResolvers<DatasetColumn.T[]>();
  const last = Promise.withResolvers<DatasetColumn.T[]>();
  const observer = new QueryObserver(AvaQueryClient, {
    queryKey: MIXED,
    queryFn: vi
      .fn()
      .mockReturnValueOnce(first.promise)
      .mockRejectedValueOnce(new Error("retry"))
      .mockReturnValue(last.promise),
    retry: 1,
    retryDelay: 0,
    networkMode: "offlineFirst",
  });
  AvaQueryClient.mount();
  const stop = observer.subscribe(() => {});
  focusManager.setFocused(false);
  const settled: string[] = [];
  const resync = DatasetDuckDbCoordinator.runCoordinatedDatasetDuckDbOperation({
    datasetIds: [DATASET_ID],
    operation: async () => {
      await refreshWorkbookColumnCache({
        datasetId: DATASET_ID,
        columns: [CURRENT],
      });
      settled.push("resync");
    },
  });
  const dropping =
    DatasetDuckDbCoordinator.runCoordinatedDatasetDuckDbOperation({
      datasetIds: [DATASET_ID],
      operation: async () => {
        settled.push("drop");
      },
    });
  try {
    await vi.waitFor(() => {
      return expect(observer.getCurrentResult().fetchStatus).toBe("paused");
    });
    expect(settled).toEqual(["resync", "drop"]);
  } finally {
    first.resolve([OLD, OTHER]);
    last.resolve([CURRENT, OTHER]);
    focusManager.setFocused(true);
    await Promise.all([resync, dropping]);
    stop();
    AvaQueryClient.unmount();
    focusManager.setFocused(undefined);
  }
});

it("protects edits made during a delayed restarted fetch without reseeding other snapshots", async () => {
  const first = Promise.withResolvers<DatasetColumn.T[]>();
  const second = Promise.withResolvers<DatasetColumn.T[]>();
  const observer = new QueryObserver(AvaQueryClient, {
    queryKey: MIXED,
    queryFn: vi
      .fn()
      .mockReturnValueOnce(first.promise)
      .mockReturnValueOnce(second.promise),
  });
  const stop = observer.subscribe(() => {});
  const refreshed = refreshWorkbookColumnCache({
    datasetId: DATASET_ID,
    columns: [CURRENT],
  });
  const edited = Model.make("DatasetColumn", {
    ...CURRENT,
    name: "Edited",
    updatedAt: "2026-12-21T12:00:00.000Z",
  });
  AvaQueryClient.setQueryData(MIXED, [edited, OTHER]);
  AvaQueryClient.setQueryData(WORKSPACE, [edited, OTHER]);
  first.resolve([OLD, OTHER]);
  second.resolve([OLD, OTHER]);
  try {
    await refreshed;
    await vi.waitFor(() => {
      expect(observer.getCurrentResult().data).toEqual([OTHER, edited]);
      expect(AvaQueryClient.getQueryData(WORKSPACE)).toEqual([edited, OTHER]);
    });
  } finally {
    stop();
  }
});

it("restarts a related workspace first fetch and applies the refreshed columns", async () => {
  const first = Promise.withResolvers<DatasetColumn.T[]>();
  const second = Promise.withResolvers<DatasetColumn.T[]>();
  const observer = new QueryObserver(AvaQueryClient, {
    queryKey: WORKSPACE,
    queryFn: vi
      .fn()
      .mockReturnValueOnce(first.promise)
      .mockReturnValueOnce(second.promise),
    retry: false,
  });
  const stop = observer.subscribe(() => {});
  try {
    await refreshWorkbookColumnCache({
      datasetId: DATASET_ID,
      columns: [CURRENT],
    });
    first.resolve([OLD, OTHER]);
    second.resolve([OLD, OTHER]);
    await vi.waitFor(() => {
      return expect(observer.getCurrentResult().data).toEqual([OTHER, CURRENT]);
    });
  } finally {
    stop();
  }
});

it("surfaces an error with no data when a restarted workspace first fetch rejects", async () => {
  const pending = Promise.withResolvers<DatasetColumn.T[]>();
  const rejecting = new QueryObserver(AvaQueryClient, {
    queryKey: WORKSPACE,
    queryFn: vi
      .fn()
      .mockReturnValueOnce(pending.promise)
      .mockRejectedValueOnce(new Error("offline")),
    retry: false,
  });
  const stopRejecting = rejecting.subscribe(() => {});
  try {
    await refreshWorkbookColumnCache({
      datasetId: DATASET_ID,
      columns: [CURRENT],
    });
    pending.resolve([OLD, OTHER]);
    await vi.waitFor(() => {
      return expect(rejecting.getCurrentResult().isError).toBe(true);
    });
    expect(rejecting.getCurrentResult().data).toBeUndefined();
  } finally {
    stopRejecting();
  }
});

it("keeps both refreshed dataset snapshots across successive incomplete fetch generations", async () => {
  const original = Promise.withResolvers<DatasetColumn.T[]>();
  const firstRestart = Promise.withResolvers<DatasetColumn.T[]>();
  const secondRestart = Promise.withResolvers<DatasetColumn.T[]>();
  const observer = new QueryObserver(AvaQueryClient, {
    queryKey: MIXED,
    queryFn: vi
      .fn()
      .mockReturnValueOnce(original.promise)
      .mockReturnValueOnce(firstRestart.promise)
      .mockReturnValueOnce(secondRestart.promise),
  });
  const stop = observer.subscribe(() => {});
  const editedOther = Model.make("DatasetColumn", {
    ...OTHER,
    name: "Updated other",
  });
  try {
    await refreshWorkbookColumnCache({
      datasetId: DATASET_ID,
      columns: [CURRENT],
    });
    await refreshWorkbookColumnCache({
      datasetId: OTHER_ID,
      columns: [editedOther],
    });
    original.resolve([OLD, OTHER]);
    firstRestart.resolve([OLD, OTHER]);
    secondRestart.resolve([OLD, OTHER]);
    await vi.waitFor(() => {
      expect(observer.getCurrentResult().data).toEqual([CURRENT, editedOther]);
    });
  } finally {
    stop();
  }
});

it.each([
  { key: COLUMNS_QUERY_KEY },
  {
    key: [
      "DatasetColumnClient",
      "getAll",
      { where: { dataset_id: { eq: DATASET_ID } } },
    ],
  },
  { key: WORKSPACE },
])(
  "retains a newer catalog edit in a delayed joined response (%j)",
  async ({ key: editedKey }) => {
    const original = Promise.withResolvers<DatasetColumn.T[]>();
    const restarted = Promise.withResolvers<DatasetColumn.T[]>();
    const observer = new QueryObserver(AvaQueryClient, {
      queryKey: MIXED,
      queryFn: vi
        .fn()
        .mockReturnValueOnce(original.promise)
        .mockReturnValueOnce(restarted.promise),
    });
    const stop = observer.subscribe(() => {});
    const edited = Model.make("DatasetColumn", {
      ...CURRENT,
      name: "Edited separately",
      updatedAt: "2026-12-21T12:00:00.000Z",
    });
    try {
      await refreshWorkbookColumnCache({
        datasetId: DATASET_ID,
        columns: [CURRENT],
      });
      AvaQueryClient.setQueryData(
        editedKey,
        editedKey === WORKSPACE ? [edited, OTHER] : [edited],
      );
      original.resolve([OLD, OTHER]);
      restarted.resolve([OLD, OTHER]);
      await vi.waitFor(() => {
        expect(observer.getCurrentResult().data).toEqual([OTHER, edited]);
        expect(AvaQueryClient.getQueryData(editedKey)).toEqual(
          editedKey === WORKSPACE ? [edited, OTHER] : [edited],
        );
      });
    } finally {
      stop();
    }
  },
);

it("does not merge an expired restart into a later observer fetch", async () => {
  const original = Promise.withResolvers<DatasetColumn.T[]>();
  const restarted = Promise.withResolvers<DatasetColumn.T[]>();
  const later = Promise.withResolvers<DatasetColumn.T[]>();
  const observer = new QueryObserver(AvaQueryClient, {
    queryKey: MIXED,
    queryFn: vi
      .fn()
      .mockReturnValueOnce(original.promise)
      .mockReturnValueOnce(restarted.promise)
      .mockReturnValueOnce(later.promise),
  });
  const stop = observer.subscribe(() => {});
  try {
    await refreshWorkbookColumnCache({
      datasetId: DATASET_ID,
      columns: [CURRENT],
    });
    AvaQueryClient.setQueryData(MIXED, [CURRENT, OTHER]);
    const refetch = observer.refetch();
    original.resolve([OLD, OTHER]);
    restarted.resolve([OLD, OTHER]);
    later.resolve([OTHER]);
    await refetch;
    expect(observer.getCurrentResult().data).toEqual([OTHER]);
  } finally {
    stop();
  }
});

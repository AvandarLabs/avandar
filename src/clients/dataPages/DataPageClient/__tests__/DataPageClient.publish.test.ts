import { beforeEach, describe, expect, it } from "vitest";
import {
  apiPostMock,
  DataPageClient,
  dbUpdateMock,
  deleteSnapshotGenerationMock,
  deleteSnapshotsMock,
  getDataPageByIdMock,
  getDatasetsMock,
  operationLog,
  reconcileSnapshotsMock,
  uploadDatasetMock,
} from "@/clients/dataPages/DataPageClient/__tests__/DataPageClient.transitions.fixtures";
import { assertPublishTransition } from "@/clients/dataPages/DataPageClient/__tests__/dataPageTransitionAssertions";
import {
  DATA_PAGE,
  DATA_PAGE_ID,
  DATASET_IDS,
  PREVIOUS_REVISION,
  SNAPSHOT_REVISION,
} from "@/clients/dataPages/DataPageClient/__tests__/dataPageTransitionConstants";
import {
  makeCsvDataset,
  makePublishSettings,
  setUpDataPageTransitionMocks,
} from "@/clients/dataPages/DataPageClient/__tests__/dataPageTransitionScenarios";

beforeEach(() => {
  setUpDataPageTransitionMocks();
});

describe("DataPageClient.publishDataPage", () => {
  it.each([
    {
      visibility: "public" as const,
      uploadBucket: "published",
    },
    {
      visibility: "workspace" as const,
      uploadBucket: "published-private",
    },
  ])(
    "validates and transitions snapshots before publishing to $visibility",
    async ({ visibility, uploadBucket }) => {
      await DataPageClient.publishDataPage({
        dataPageId: DATA_PAGE_ID,
        visibility,
        slug: { action: "set", value: "sales-overview" },
        publishSettings: {
          settings: makePublishSettings(),
          expectedUpdatedAt: undefined,
        },
      });

      assertPublishTransition({ visibility, uploadBucket });
    },
  );

  it("reconciles removed datasets after uploads on a same-audience republish", async () => {
    getDataPageByIdMock.mockResolvedValueOnce({
      ...DATA_PAGE,
      visibility: "public",
      isPublic: true,
      snapshotRevision: PREVIOUS_REVISION,
    });

    await DataPageClient.publishDataPage({
      dataPageId: DATA_PAGE_ID,
      visibility: "public",
      publishSettings: {
        settings: makePublishSettings(),
        expectedUpdatedAt: undefined,
      },
    });

    expect(reconcileSnapshotsMock).toHaveBeenCalledWith({
      bucket: "published",
      dataPageId: DATA_PAGE_ID,
      snapshotRevision: SNAPSHOT_REVISION,
      datasetIds: DATASET_IDS,
    });
    expect(operationLog.indexOf("reconcile:published")).toBeGreaterThan(
      operationLog.lastIndexOf("upload:published"),
    );
    expect(deleteSnapshotGenerationMock).toHaveBeenCalledWith({
      bucket: "published",
      dataPageId: DATA_PAGE_ID,
      snapshotRevision: PREVIOUS_REVISION,
    });
    expect(deleteSnapshotsMock).not.toHaveBeenCalled();
  });

  it("rejects a dangling configured dataset before any storage write", async () => {
    const danglingDatasetId = DATASET_IDS[3];
    const resolvedDatasetIds = DATASET_IDS.slice(0, -1);
    getDatasetsMock.mockResolvedValueOnce(
      resolvedDatasetIds.map(makeCsvDataset),
    );

    await expect(
      DataPageClient.publishDataPage({
        dataPageId: DATA_PAGE_ID,
        visibility: "public",
        publishSettings: {
          settings: makePublishSettings(),
          expectedUpdatedAt: undefined,
        },
      }),
    ).rejects.toThrow(String(danglingDatasetId));

    expect(uploadDatasetMock).not.toHaveBeenCalled();
    expect(reconcileSnapshotsMock).not.toHaveBeenCalled();
    expect(deleteSnapshotsMock).not.toHaveBeenCalled();
    expect(deleteSnapshotGenerationMock).not.toHaveBeenCalled();
    expect(dbUpdateMock).not.toHaveBeenCalled();
  });

  it("does not clear the other bucket or commit when target reconciliation fails", async () => {
    reconcileSnapshotsMock.mockRejectedValueOnce(
      new Error("reconciliation failed"),
    );

    await expect(
      DataPageClient.publishDataPage({
        dataPageId: DATA_PAGE_ID,
        visibility: "workspace",
        publishSettings: {
          settings: makePublishSettings(),
          expectedUpdatedAt: undefined,
        },
      }),
    ).rejects.toThrow("reconciliation failed");

    expect(uploadDatasetMock).toHaveBeenCalledTimes(DATASET_IDS.length);
    expect(deleteSnapshotsMock).not.toHaveBeenCalled();
    expect(dbUpdateMock).toHaveBeenCalledTimes(3);
    expect(deleteSnapshotGenerationMock).toHaveBeenCalledWith({
      bucket: "published-private",
      dataPageId: DATA_PAGE_ID,
      snapshotRevision: SNAPSHOT_REVISION,
    });
  });

  it("does not touch storage when target slug validation fails", async () => {
    apiPostMock.mockResolvedValueOnce({ isValid: false, reason: "taken" });

    await expect(
      DataPageClient.publishDataPage({
        dataPageId: DATA_PAGE_ID,
        visibility: "workspace",
        slug: { action: "set", value: "sales-overview" },
        publishSettings: {
          settings: makePublishSettings(),
          expectedUpdatedAt: undefined,
        },
      }),
    ).rejects.toThrow("sales-overview");

    expect(uploadDatasetMock).not.toHaveBeenCalled();
    expect(deleteSnapshotsMock).not.toHaveBeenCalled();
    expect(deleteSnapshotGenerationMock).not.toHaveBeenCalled();
    expect(dbUpdateMock).not.toHaveBeenCalled();
  });

  it("rejects an empty explicit slug before touching storage", async () => {
    apiPostMock.mockResolvedValueOnce({ isValid: false, reason: "invalid" });

    await expect(
      DataPageClient.publishDataPage({
        dataPageId: DATA_PAGE_ID,
        visibility: "public",
        slug: { action: "set", value: "" },
        publishSettings: {
          settings: makePublishSettings(),
          expectedUpdatedAt: undefined,
        },
      }),
    ).rejects.toThrow('custom URL ""');

    expect(apiPostMock).toHaveBeenCalledWith({
      route: "data-pages/validate-slug",
      body: {
        slug: "",
        dataPageId: DATA_PAGE_ID,
        visibility: "public",
      },
    });
    expect(uploadDatasetMock).not.toHaveBeenCalled();
    expect(deleteSnapshotsMock).not.toHaveBeenCalled();
    expect(deleteSnapshotGenerationMock).not.toHaveBeenCalled();
    expect(dbUpdateMock).not.toHaveBeenCalled();
  });

  it("skips slug validation when clearing and persists slug removal", async () => {
    await DataPageClient.publishDataPage({
      dataPageId: DATA_PAGE_ID,
      visibility: "workspace",
      slug: { action: "clear" },
      publishSettings: {
        settings: makePublishSettings(),
        expectedUpdatedAt: undefined,
      },
    });

    expect(apiPostMock).not.toHaveBeenCalled();
    expect(dbUpdateMock).toHaveBeenCalledWith(
      expect.objectContaining({ slug: undefined, visibility: "workspace" }),
    );
  });

  it("validates a preserved slug before touching storage", async () => {
    apiPostMock.mockResolvedValueOnce({ isValid: false, reason: "taken" });

    await expect(
      DataPageClient.publishDataPage({
        dataPageId: DATA_PAGE_ID,
        visibility: "public",
        publishSettings: {
          settings: makePublishSettings(),
          expectedUpdatedAt: undefined,
        },
      }),
    ).rejects.toThrow("existing-slug");

    expect(apiPostMock).toHaveBeenCalledWith({
      route: "data-pages/validate-slug",
      body: {
        slug: "existing-slug",
        dataPageId: DATA_PAGE_ID,
        visibility: "public",
      },
    });
    expect(uploadDatasetMock).not.toHaveBeenCalled();
    expect(deleteSnapshotsMock).not.toHaveBeenCalled();
    expect(dbUpdateMock).not.toHaveBeenCalled();
  });
});

import { describe, expect, it } from "vitest";
import { SnapshotStorageUtils } from "@/clients/storage/PublicDatasetParquetStorageClient/SnapshotStorageUtils/SnapshotStorageUtils";
import type { AvaMap } from "$/models/AvaMap/AvaMap";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";

const DATA_PAGE_ID = "11111111-1111-4111-8111-111111111111" as DataPage.Id;
const DATASET_ID = "22222222-2222-4222-8222-222222222222" as Dataset.Id;
const SNAPSHOT_REVISION = "33333333-3333-4333-8333-333333333333";

describe("snapshot bucket routing", () => {
  it("sends public dashboards to the world-readable bucket", () => {
    expect(
      SnapshotStorageUtils.getSnapshotBucketNameFromVisibility("public"),
    ).toBe(SnapshotStorageUtils.PUBLIC_BUCKET_NAME);
  });

  it("sends workspace dashboards to the private bucket", () => {
    expect(
      SnapshotStorageUtils.getSnapshotBucketNameFromVisibility("workspace"),
    ).toBe(SnapshotStorageUtils.PRIVATE_BUCKET_NAME);
  });

  it("names the opposite bucket, which is the one a transition must clear", () => {
    expect(
      SnapshotStorageUtils.getOtherSnapshotBucketNameFromVisibility("public"),
    ).toBe(SnapshotStorageUtils.PRIVATE_BUCKET_NAME);
    expect(
      SnapshotStorageUtils.getOtherSnapshotBucketNameFromVisibility(
        "workspace",
      ),
    ).toBe(SnapshotStorageUtils.PUBLIC_BUCKET_NAME);
  });

  it("addresses objects by committed snapshot revision", () => {
    expect(
      SnapshotStorageUtils.getPublicDatasetParquetStoragePath({
        dataPageId: DATA_PAGE_ID,
        datasetId: DATASET_ID,
        snapshotRevision: SNAPSHOT_REVISION,
      }),
    ).toBe(
      `data-pages/${DATA_PAGE_ID}/revisions/${SNAPSHOT_REVISION}/datasets/${DATASET_ID}.parquet`,
    );
  });

  it("addresses the reserved legacy generation at the legacy object path", () => {
    expect(
      SnapshotStorageUtils.getPublicDatasetParquetStoragePath({
        dataPageId: DATA_PAGE_ID,
        datasetId: DATASET_ID,
        snapshotRevision: SnapshotStorageUtils.LEGACY_SNAPSHOT_REVISION,
      }),
    ).toBe(`data-pages/${DATA_PAGE_ID}/datasets/${DATASET_ID}.parquet`);
  });
});

describe("map snapshot paths", () => {
  it("names a map snapshot inside its revision's maps folder", () => {
    expect(
      SnapshotStorageUtils.getPublicMapSnapshotStoragePath({
        dataPageId: DATA_PAGE_ID,
        snapshotRevision: SNAPSHOT_REVISION,
        mapId: "44444444-4444-4444-8444-444444444444" as AvaMap.Id,
      }),
    ).toBe(
      `data-pages/${DATA_PAGE_ID}/revisions/${SNAPSHOT_REVISION}/maps/44444444-4444-4444-8444-444444444444.json`,
    );
  });
});

describe("picture snapshot paths", () => {
  it("names a picture folder inside its revision", () => {
    expect(
      SnapshotStorageUtils.getPublicPictureFolder({
        dataPageId: DATA_PAGE_ID,
        snapshotRevision: SNAPSHOT_REVISION,
      }),
    ).toBe(
      `data-pages/${DATA_PAGE_ID}/revisions/${SNAPSHOT_REVISION}/pictures`,
    );
  });

  it("puts published pictures beside the data of their revision", () => {
    expect(
      SnapshotStorageUtils.getPublicPictureStoragePath({
        dataPageId: DATA_PAGE_ID,
        snapshotRevision: SNAPSHOT_REVISION,
        fileId: "picture.png",
      }),
    ).toBe(
      `data-pages/${DATA_PAGE_ID}/revisions/${SNAPSHOT_REVISION}/pictures/picture.png`,
    );
  });
});

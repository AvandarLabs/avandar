import { makePrincipalKeyFromPublicSession } from "$/models/relations/RelationCacheKey/RelationCacheKey";
import { SnapshotStorageUtils } from "@/clients/storage/PublicDatasetParquetStorageClient/SnapshotStorageUtils/SnapshotStorageUtils";
import type { Dashboard } from "$/models/Dashboard/Dashboard";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { Concept } from "$/models/ontology/Concept/Concept";
import type { RelationCacheKey } from "$/models/relations/RelationCacheKey/RelationCacheKey.types";
import type { RelationCacheWrite } from "$/models/relations/RelationCachePort/RelationCachePort.types";

/** Dashboard ID available to local public dataset relation cache tests. */
export const DASHBOARD_ID =
  "44444444-4444-4444-8444-444444444444" as Dashboard.Id;
/**
 * Other dashboard ID available to local public dataset relation cache tests.
 */
export const OTHER_DASHBOARD_ID =
  "55555555-5555-4555-8555-555555555555" as Dashboard.Id;
/** User ID available to local public dataset relation cache tests. */
export const USER_ID = "66666666-6666-4666-8666-666666666666";

/** Dataset a available to local public dataset relation cache tests. */
export const DATASET_A = "0f2c9f3e-1111-4222-8333-a1b2c3d4e5f6" as Dataset.Id;
/** Dataset b available to local public dataset relation cache tests. */
export const DATASET_B = "0f2c9f3e-2222-4222-8333-a1b2c3d4e5f6" as Dataset.Id;
/** Concept ID available to local public dataset relation cache tests. */
export const CONCEPT_ID = "77777777-8888-4999-8aaa-bbbbbbbbbbbb" as Concept.Id;

/** Snapshot revision available to local public dataset relation cache tests. */
export const SNAPSHOT_REVISION = "1";
/**
 * Other snapshot revision available to local public dataset relation cache
 * tests.
 */
export const OTHER_SNAPSHOT_REVISION = "2";
/** Bucket available to local public dataset relation cache tests. */
export const BUCKET = SnapshotStorageUtils.PUBLIC_BUCKET_NAME;

/** Public principal available to local public dataset relation cache tests. */
export const PUBLIC_PRINCIPAL = makePrincipalKeyFromPublicSession({
  bucket: BUCKET,
  dashboardId: DASHBOARD_ID,
  snapshotRevision: SNAPSHOT_REVISION,
});

/** Builds a public relation cache write payload with test defaults. */
export function makePublicCacheWrite(
  overrides: {
    payload?: Blob;
    identity?: Partial<RelationCacheWrite["identity"]>;
  } = {},
): RelationCacheWrite {
  return {
    payload: overrides.payload ?? new Blob(["parquet-bytes"]),
    staleAt: undefined,
    columns: "all",
    identity: {
      principal: PUBLIC_PRINCIPAL,
      relation: { kind: "dataset", id: DATASET_A },
      definition: undefined,
      sourceVersion: undefined,
      ...overrides.identity,
    },
  };
}

/** Builds a public relation cache probe key with test defaults. */
export function makePublicCacheKey(
  overrides: Partial<RelationCacheKey> = {},
): RelationCacheKey {
  return {
    principal: PUBLIC_PRINCIPAL,
    relation: { kind: "dataset", id: DATASET_A },
    definition: undefined,
    sourceVersion: undefined,
    columns: "all",
    ...overrides,
  };
}

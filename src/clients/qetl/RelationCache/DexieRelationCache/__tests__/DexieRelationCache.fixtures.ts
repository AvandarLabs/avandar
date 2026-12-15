import {
  makePrincipalKeyFromPublicSession,
  makePrincipalKeyFromWorkspaceSession,
} from "$/models/relations/RelationCacheKey/RelationCacheKey";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { RelationCacheKey } from "$/models/relations/RelationCacheKey/RelationCacheKey.types";
import type { RelationCacheWrite } from "$/models/relations/RelationCachePort/RelationCachePort.types";

/** Dataset a available to dexie relation cache tests. */
export const DATASET_A = "0f2c9f3e-1111-4222-8333-a1b2c3d4e5f6" as Dataset.Id;
/** Dataset b available to dexie relation cache tests. */
export const DATASET_B = "0f2c9f3e-2222-4222-8333-a1b2c3d4e5f6" as Dataset.Id;

/** Workspace ID available to dexie relation cache tests. */
export const WORKSPACE_ID = "44444444-4444-4444-8444-444444444444";
/** Other workspace ID available to dexie relation cache tests. */
export const OTHER_WORKSPACE_ID = "55555555-5555-4555-8555-555555555555";
/** User ID available to dexie relation cache tests. */
export const USER_ID = "66666666-6666-4666-8666-666666666666";
/** Other user ID available to dexie relation cache tests. */
export const OTHER_USER_ID = "77777777-7777-4777-8777-777777777777";
/** Dashboard ID available to dexie relation cache tests. */
export const DASHBOARD_ID = "88888888-8888-4888-8888-888888888888";

/** Workspace principal available to dexie relation cache tests. */
export const WORKSPACE_PRINCIPAL = makePrincipalKeyFromWorkspaceSession({
  workspaceId: WORKSPACE_ID,
  userId: USER_ID,
});
/** Other workspace principal available to dexie relation cache tests. */
export const OTHER_WORKSPACE_PRINCIPAL = makePrincipalKeyFromWorkspaceSession({
  workspaceId: OTHER_WORKSPACE_ID,
  userId: OTHER_USER_ID,
});
/** Public principal available to dexie relation cache tests. */
export const PUBLIC_PRINCIPAL = makePrincipalKeyFromPublicSession({
  bucket: "published",
  dashboardId: DASHBOARD_ID,
  snapshotRevision: "1",
});

type MakeWorkspaceCacheWriteOptions = {
  payload?: Blob;
  columns?: readonly string[] | "all";
  identity?: Partial<RelationCacheWrite["identity"]>;
  staleAt?: number;
};

/** Builds a workspace relation cache write payload with test defaults. */
export function makeWorkspaceCacheWrite(
  overrides: MakeWorkspaceCacheWriteOptions = {},
): RelationCacheWrite {
  return {
    payload: overrides.payload ?? new Blob(["parquet-bytes"]),
    columns: overrides.columns ?? ["a", "b"],
    staleAt: overrides.staleAt,
    identity: {
      principal: WORKSPACE_PRINCIPAL,
      relation: { kind: "dataset", id: DATASET_A },
      definition: { kind: "virtual-sql", text: "select * from t" },
      sourceVersion: undefined,
      ...overrides.identity,
    },
  };
}

/** Builds a workspace relation cache probe key with test defaults. */
export function makeWorkspaceCacheKey(
  overrides: Partial<RelationCacheKey> = {},
): RelationCacheKey {
  return {
    principal: WORKSPACE_PRINCIPAL,
    relation: { kind: "dataset", id: DATASET_A },
    definition: { kind: "virtual-sql", text: "select * from t" },
    sourceVersion: undefined,
    columns: ["a"],
    ...overrides,
  };
}

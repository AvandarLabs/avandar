/**
 * Shared test identifiers, query keys, and deferred helpers for
 * `LocationReadScope` unit tests.
 */

import type { Dashboard } from "$/models/Dashboard/Dashboard";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { User } from "$/models/User/User";
import type { Workspace } from "$/models/Workspace/Workspace";

/** Primary user ID used in `LocationReadScope` unit tests. */
export const USER_A = "11111111-1111-4111-8111-111111111111" as User.Id;

/** Secondary user ID used to exercise account switches. */
export const USER_B = "22222222-2222-4222-8222-222222222222" as User.Id;

/** Shared workspace ID used in `LocationReadScope` unit tests. */
export const WORKSPACE_ID =
  "33333333-3333-4333-8333-333333333333" as Workspace.Id;

/** Primary dataset ID used in `LocationReadScope` unit tests. */
export const DATASET_A = "44444444-4444-4444-8444-444444444444" as Dataset.Id;

/** Secondary dataset ID used to verify per-dataset isolation. */
export const DATASET_B = "55555555-5555-4555-8555-555555555555" as Dataset.Id;

/** Dashboard ID used in public-snapshot isolation tests. */
export const DASHBOARD_ID =
  "66666666-6666-4666-8666-666666666666" as Dashboard.Id;

/** Binding query key for `DATASET_A`. */
export const BINDING_KEY_A = [
  "DatasetGeocodingBindingClient",
  "getByDatasetId",
  { datasetId: DATASET_A },
] as const;

/** Found-locations query key for `DATASET_A`. */
export const FOUND_KEY_A = [
  "GeocodedAddressClient",
  "getAllByDatasetId",
  { datasetId: DATASET_A },
] as const;

/** Found-locations query key for `DATASET_B`. */
export const FOUND_KEY_B = [
  "GeocodedAddressClient",
  "getAllByDatasetId",
  { datasetId: DATASET_B },
] as const;

/** Workspace list query key used to verify auth cache invalidation. */
export const WORKSPACES_KEY = [
  "WorkspaceClient",
  "getWorkspacesOfCurrentUser",
] as const;

/** Dataset list query key used to verify auth cache invalidation. */
export const DATASETS_KEY = [
  "DatasetClient",
  "getAll",
  WORKSPACE_ID,
] as const;

/** Dataset column query key used to verify column cache invalidation. */
export const COLUMNS_KEY = [
  "DatasetColumnClient",
  "getAll",
  DATASET_A,
] as const;

/** Concept list query key used to verify auth cache invalidation. */
export const CONCEPTS_KEY = [
  "ConceptClient",
  "getAll",
  WORKSPACE_ID,
] as const;

/** Deferred promise handle for deterministic async ordering in tests. */
export type Deferred<T> = Readonly<{
  promise: Promise<T>;
  resolve: (value: T) => void;
  reject: (reason?: unknown) => void;
}>;

/** Creates a manually settled promise handle for async scope tests. */
export function createDeferred<T = void>(): Deferred<T> {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

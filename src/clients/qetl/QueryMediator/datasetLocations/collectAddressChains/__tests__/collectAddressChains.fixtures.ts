/**
 * Shared test doubles, model fixtures, and deferred helpers for
 * `collectAddressChains` unit suites.
 */

import { Model } from "@avandar/models";
import { QueryClient } from "@tanstack/react-query";
import { vi } from "vitest";
import { makePrincipalKeyFromWorkspaceSession } from "$/models/relations/RelationCacheKey/RelationCacheKey";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { DatasetDuckDbCoordinator } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import {
  LOCATED_DATASET_ID,
  LOCATED_PRINCIPAL_KEY,
  LOCATED_USER_ID,
  LOCATED_WORKSPACE_ID,
  makeFoundLocationForTest,
  makeLocatedColumnForTest,
  makeLocatedColumnsForTest,
  makeLocationSettingsForTest,
} from "@/clients/qetl/QueryMediator/__tests__/datasetLocations.fixtures";
import { CatalogReads } from "@/clients/qetl/QueryMediator/CatalogReads/CatalogReads";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { createInMemoryRelationCache } from "@/clients/qetl/RelationCache/__tests__/createInMemoryRelationCache";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { DatasetGeocodingBinding } from "$/models/datasets/DatasetGeocodingBinding/DatasetGeocodingBinding";
import type { GeocodedAddress } from "$/models/datasets/GeocodedAddress/GeocodedAddress";
import type { QueryResult } from "$/models/queries/QueryResult/QueryResult";
import type { RelationCachePort } from "$/models/relations/RelationCachePort/RelationCachePort.types";
import type { User } from "$/models/User/User";
import type { UserProfile } from "$/models/User/UserProfile";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { UnknownRow } from "@/clients/DuckDbClient/DuckDbClient";
import type { DistinctAddresses } from "@/clients/DuckDbClient/readDistinctAddresses/readDistinctAddresses";
import type {
  QetlRunnerOptions,
  QetlRunQuery,
  RunQetlQueryOptions,
} from "@/clients/qetl/QueryMediator/QueryMediator.types";
import type * as duckdb from "@duckdb/duckdb-wasm";

/** Secondary workspace UUID for foreign-mediator and ownership denial tests. */
export const OTHER_WORKSPACE_ID =
  "99999999-9999-4999-8999-999999999999" as Workspace.Id;

/** Secondary user UUID for account-switch and foreign-principal tests. */
export const OTHER_USER_ID = "00000000-0000-4000-8000-000000000002" as User.Id;

/** Secondary dataset UUID for lease-expansion and foreign-dataset tests. */
export const OTHER_DATASET_ID =
  "77777777-7777-4777-8777-777777777777" as Dataset.Id;

/** Profile UUID shared by test dataset records. */
export const LOCATED_PROFILE_ID =
  "88888888-8888-4888-8888-888888888888" as UserProfile.Id;

const FIXTURE_TIMESTAMP = "2026-12-20T10:00:00.000Z";

/** Deferred promise handle for deterministic mid-flight ordering tests. */
export type Deferred<Value = void> = Readonly<{
  promise: Promise<Value>;
  resolve: (value: Value) => void;
  reject: (reason?: unknown) => void;
}>;

/** Creates a manually settleable promise for concurrency tests. */
export function createDeferred<Value = void>(): Deferred<Value> {
  let resolve!: (value: Value) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<Value>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

/** Builds a valid `Dataset.T` via `Model.make` scoped to the test workspace. */
export function makeCollectorDatasetForTest(
  overrides: Readonly<Partial<Dataset.T>> = {},
): Dataset.T {
  return Model.make("Dataset", {
    id: LOCATED_DATASET_ID,
    workspaceId: LOCATED_WORKSPACE_ID,
    ownerId: LOCATED_USER_ID,
    ownerProfileId: LOCATED_PROFILE_ID,
    name: "Places",
    description: undefined,
    sourceType: "csv_file",
    isRestricted: false,
    dateOfLastSync: undefined,
    createdAt: FIXTURE_TIMESTAMP,
    updatedAt: FIXTURE_TIMESTAMP,
    ...overrides,
  });
}

/** Builds a five-column located dataset catalog plus an extra `notes` col. */
export function makeCollectorColumnsForTest(): DatasetColumn.T[] {
  return [
    ...makeLocatedColumnsForTest(),
    makeLocatedColumnForTest({
      id: "33333333-3333-4333-8333-333333333306" as DatasetColumn.Id,
      originalName: "notes",
      name: "notes",
      columnIdx: 5,
    }),
  ];
}

/** Builds a three-column catalog where `col_a`'s alias shadows `col_b`. */
export function makeCollisionColumnsForTest(): DatasetColumn.T[] {
  return [
    makeLocatedColumnForTest({
      id: "33333333-3333-4333-8333-333333333301" as DatasetColumn.Id,
      originalName: "col_a",
      name: "col_b",
      columnIdx: 0,
    }),
    makeLocatedColumnForTest({
      id: "33333333-3333-4333-8333-333333333302" as DatasetColumn.Id,
      originalName: "col_b",
      name: "col_c",
      columnIdx: 1,
    }),
    makeLocatedColumnForTest({
      id: "33333333-3333-4333-8333-333333333306" as DatasetColumn.Id,
      originalName: "notes",
      name: "notes",
      columnIdx: 2,
    }),
  ];
}

/** Builds the canonical 11-row / 5-key / 2-blank distinct-addresses fixture. */
export function makeFiveKeyDistinctAddresses(): DistinctAddresses {
  return {
    rowCount: 11,
    addresses: [
      { addressKey: "a", addressText: "A", parts: ["A"], rowCount: 2 },
      { addressKey: "b", addressText: "B", parts: ["B"], rowCount: 1 },
      { addressKey: "c", addressText: "C", parts: ["C"], rowCount: 3 },
      { addressKey: "d", addressText: "D", parts: ["D"], rowCount: 1 },
      { addressKey: "e", addressText: "E", parts: ["E"], rowCount: 2 },
    ],
  };
}

/** Builds provider `a`, manual `b`, and `not_found` `c` found-location rows. */
export function makeFiveKeyFoundLocations(): GeocodedAddress.T[] {
  return [
    makeFoundLocationForTest({
      id: "55555555-5555-4555-8555-555555555511" as GeocodedAddress.Id,
      addressKey: "a",
      addressText: "A",
      status: "found",
      source: "provider",
      latitude: 51.5,
      longitude: -0.1,
      precision: "address",
      matchedLevel: 0,
      confidence: 0.9,
    }),
    makeFoundLocationForTest({
      id: "55555555-5555-4555-8555-555555555512" as GeocodedAddress.Id,
      addressKey: "b",
      addressText: "B",
      status: "found",
      source: "manual",
      latitude: 52.0,
      longitude: -1.0,
      precision: undefined,
      matchedLevel: undefined,
      confidence: undefined,
    }),
    makeFoundLocationForTest({
      id: "55555555-5555-4555-8555-555555555513" as GeocodedAddress.Id,
      addressKey: "c",
      addressText: "C",
      status: "not_found",
      source: "provider",
      latitude: undefined,
      longitude: undefined,
      precision: undefined,
      matchedLevel: undefined,
      confidence: undefined,
    }),
  ];
}

/** Options accepted by `makeWorkspaceRunnerOptionsForTest`. */
export type WorkspaceRunnerTestOverrides = Readonly<{
  relationCache?: RelationCachePort;
  userId?: User.Id;
  workspaceId?: Workspace.Id;
  overrides?: Readonly<Partial<QetlRunnerOptions>>;
}>;

/** Builds verified workspace `QetlRunnerOptions` bound to active scope. */
export function makeWorkspaceRunnerOptionsForTest(
  options: WorkspaceRunnerTestOverrides = {},
): QetlRunnerOptions {
  const userId = options.userId ?? LOCATED_USER_ID;
  const workspaceId = options.workspaceId ?? LOCATED_WORKSPACE_ID;
  const principalKey =
    userId === LOCATED_USER_ID && workspaceId === LOCATED_WORKSPACE_ID
      ? LOCATED_PRINCIPAL_KEY
      : makePrincipalKeyFromWorkspaceSession({ workspaceId, userId });
  return {
    workspaceAuthorization: Object.freeze({
      userId,
      workspaceId,
      sessionGeneration: LocationReadScope.getSessionGeneration(),
      workspaceEpoch: LocationReadScope.getWorkspaceEpoch(workspaceId),
    }),
    getQueryDependencies: vi.fn(async () => {
      return [LOCATED_DATASET_ID];
    }),
    assertQueryDependencies: vi.fn(
      async (datasetIds: readonly Dataset.Id[]) => {
        return [...datasetIds];
      },
    ),
    getDuckDbLeaseDatasetIds: vi.fn(async () => {
      return [LOCATED_DATASET_ID];
    }),
    relationCache: options.relationCache ?? createInMemoryRelationCache(),
    principalKey,
    ...options.overrides,
  };
}

/** Builds a minimal `QetlRunQuery` test double returning an empty result. */
export function createStubRunQueryForTest(): Readonly<{
  runQuery: QetlRunQuery;
  runQuerySpy: ReturnType<typeof vi.fn>;
}> {
  const runQuerySpy = vi.fn(
    async (
      _options: Readonly<RunQetlQueryOptions>,
    ): Promise<QueryResult.T<UnknownRow> | Blob> => {
      return createPartialDoubleForTest<QueryResult.T<UnknownRow>>({
        data: [],
      });
    },
  );
  const runQuery = (
    queryOptions: Readonly<RunQetlQueryOptions>,
  ): Promise<QueryResult.T<UnknownRow> | Blob> => {
    return runQuerySpy(queryOptions);
  };
  return {
    runQuery: runQuery as QetlRunQuery,
    runQuerySpy,
  };
}

/** Builds a minimal DuckDB connection test double for `withConnection`. */
export function createStubDuckDbConnection(): duckdb.AsyncDuckDBConnection {
  return createPartialDoubleForTest<duckdb.AsyncDuckDBConnection>({});
}

/** Resets shared query caches, scope state, and catalog overrides. */
export function resetCollectorTestState(): void {
  vi.clearAllMocks();
  AvaQueryClient.clear();
  LocationReadScope.resetForTest();
  CatalogReads.resetForTest();
  DatasetDuckDbCoordinator.clearPublicSnapshotDatasetOwner(LOCATED_DATASET_ID);
  DatasetDuckDbCoordinator.clearPublicSnapshotDatasetOwner(OTHER_DATASET_ID);
  LocationReadScope.onAuthChange("SIGNED_IN", LOCATED_USER_ID);
}

/** Strictly typed catalog mock handles registered on `CatalogReads`. */
export type CollectorCatalogMocks = Readonly<{
  getColumnsMock: ReturnType<
    typeof vi.fn<(ids: readonly Dataset.Id[]) => Promise<DatasetColumn.T[]>>
  >;
  getBindingMock: ReturnType<
    typeof vi.fn<
      (
        params: Readonly<{ datasetId: Dataset.Id }>,
      ) => Promise<DatasetGeocodingBinding.T | undefined>
    >
  >;
  getFoundMock: ReturnType<
    typeof vi.fn<
      (
        params: Readonly<{ datasetId: Dataset.Id }>,
      ) => Promise<GeocodedAddress.T[]>
    >
  >;
}>;

/** Registers strictly typed default catalog readers on `CatalogReads`. */
export function setupCollectorCatalogMocks(): CollectorCatalogMocks {
  const getColumnsMock = vi.fn<
    (ids: readonly Dataset.Id[]) => Promise<DatasetColumn.T[]>
  >(async () => {
    return makeCollectorColumnsForTest();
  });
  const getBindingMock = vi.fn<
    (
      params: Readonly<{ datasetId: Dataset.Id }>,
    ) => Promise<DatasetGeocodingBinding.T | undefined>
  >(async () => {
    return makeLocationSettingsForTest();
  });
  const getFoundMock = vi.fn<
    (
      params: Readonly<{ datasetId: Dataset.Id }>,
    ) => Promise<GeocodedAddress.T[]>
  >(async () => {
    return makeFiveKeyFoundLocations();
  });
  CatalogReads.setDependenciesForTest({
    getDatasetColumns: (ids) => {
      return getColumnsMock(ids);
    },
    getGeocodingBindingByDatasetId: (params) => {
      return getBindingMock(params);
    },
    getFoundLocationsByDatasetId: (params) => {
      return getFoundMock(params);
    },
  });
  return { getColumnsMock, getBindingMock, getFoundMock };
}

/** Installs a 6-minute `QueryClient` on `CatalogReads` and scope for tests. */
export function installTimedCollectorQueryClient(): QueryClient {
  const timedClient = new QueryClient({
    defaultOptions: { queries: { staleTime: 6 * 60 * 1000, retry: false } },
  });
  CatalogReads.setDependenciesForTest({ queryClient: timedClient });
  LocationReadScope.setDependenciesForTest({ queryClient: timedClient });
  return timedClient;
}

/** Re-exports binding factory for concise collector test imports. */
export { makeLocationSettingsForTest };

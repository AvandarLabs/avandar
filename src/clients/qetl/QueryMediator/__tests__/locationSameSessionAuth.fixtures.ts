/**
 * Non-mocked test fixtures and deferred query helpers shared by
 * `locationSameSessionAuth.integration.test.ts`.
 */

import { Model } from "@avandar/models";
import { MIMEType } from "@avandar/utils";
import {
  LOCATED_CITY_COLUMN_ID,
  LOCATED_DATASET_ID,
  LOCATED_PRINCIPAL_KEY,
  LOCATED_STREET_COLUMN_ID,
  LOCATED_USER_ID,
  LOCATED_WORKSPACE_ID,
  makeLocatedColumnForTest,
} from "@/clients/qetl/QueryMediator/__tests__/datasetLocations.fixtures";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { createInMemoryRelationCache } from "@/clients/qetl/RelationCache/__tests__/createInMemoryRelationCache";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { Profile } from "$/models/Profile/Profile";
import type { CatalogReadsTestDependencies } from "@/clients/qetl/QueryMediator/CatalogReads/CatalogReads.types";
import type { LocationReadScopeTicket } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import type { QueryMediatorFactory as QueryMediatorFactoryType } from "@/clients/qetl/QueryMediator/QueryMediator";
import type { IQueryMediator } from "@/clients/qetl/QueryMediator/QueryMediator.types";
import type { InMemoryRelationCache } from "@/clients/qetl/RelationCache/__tests__/createInMemoryRelationCache";

/** Deferred promise handle pair for deterministic concurrency tests. */
export type SameSessionDeferred<T> = Readonly<{
  promise: Promise<T>;
  resolve: (value: T) => void;
  reject: (reason?: unknown) => void;
}>;

/** Query result shape returned by mocked unconfigured street SQL queries. */
export type StreetQueryResult = Readonly<{
  data: ReadonlyArray<Readonly<{ street_name: string }>>;
}>;

/** Deferred handles controlling one suspended `runRawQueryMock` call. */
export type SuspendedRawQuery = Readonly<{
  queryStarted: SameSessionDeferred<void>;
  finishRawQuery: SameSessionDeferred<StreetQueryResult>;
}>;

/** Secondary dataset ID tracked as joined in desktop mirror-refresh tests. */
export const JOINED_DATASET_ID =
  "22222222-2222-4222-8222-222222222299" as Dataset.Id;

/** Default street SQL used by same-session no-settings stability tests. */
export const STREET_QUERY_SQL = `SELECT "street_name" FROM "${LOCATED_DATASET_ID}"`;

/** Default single-row query result for unconfigured dataset tests. */
export const STREET_QUERY_RESULT: StreetQueryResult = Object.freeze({
  data: Object.freeze([Object.freeze({ street_name: "221B Baker St" })]),
});

/** Physical columns for the unconfigured dataset in same-session tests. */
export const UNCONFIGURED_COLUMNS: readonly DatasetColumn.T[] = [
  makeLocatedColumnForTest({
    id: LOCATED_STREET_COLUMN_ID,
    originalName: "street",
    name: "street_name",
    columnIdx: 0,
  }),
  makeLocatedColumnForTest({
    id: LOCATED_CITY_COLUMN_ID,
    originalName: "city",
    name: "city",
    columnIdx: 1,
  }),
];

const FIXTURE_PROFILE_ID = "00000000-0000-4000-8000-000000000010" as Profile.Id;
const FIXTURE_TIMESTAMP = "2026-12-20T10:00:00.000Z";
const SEEDED_PARQUET_BLOB = new Blob(["seeded-physical-parquet"], {
  type: MIMEType.APPLICATION_PARQUET,
});

/** Creates a manually resolvable/rejectable promise pair. */
export function createDeferred<T>(): SameSessionDeferred<T> {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

/** Captures a `LocationReadScope` ticket for the unconfigured dataset. */
export function captureLocatedDatasetTicket(): LocationReadScopeTicket {
  return LocationReadScope.capture({
    userId: LOCATED_USER_ID,
    workspaceId: LOCATED_WORKSPACE_ID,
    datasetId: LOCATED_DATASET_ID,
  });
}

/** Seeds an in-memory relation cache with the default unconfigured dataset. */
export async function createSeededUnconfiguredRelationCache(): Promise<
  InMemoryRelationCache
> {
  const relationCache = createInMemoryRelationCache();
  await relationCache.write({
    identity: {
      principal: LOCATED_PRINCIPAL_KEY,
      relation: { kind: "dataset", id: LOCATED_DATASET_ID },
      definition: undefined,
      sourceVersion: undefined,
    },
    columns: "all",
    payload: SEEDED_PARQUET_BLOB,
    staleAt: undefined,
  });
  return relationCache;
}

/** Suspends the next `runRawQueryMock` invocation behind deferred handles. */
export function suspendNextRawQuery(
  runRawQueryMock: Readonly<{
    mockImplementationOnce: (
      fn: () => Promise<StreetQueryResult>,
    ) => unknown;
  }>,
): SuspendedRawQuery {
  const queryStarted = createDeferred<void>();
  const finishRawQuery = createDeferred<StreetQueryResult>();
  runRawQueryMock.mockImplementationOnce(() => {
    queryStarted.resolve();
    return finishRawQuery.promise;
  });
  return { queryStarted, finishRawQuery };
}

/** Builds a workspace `QueryMediator` bound to the active test scope. */
export function createSameSessionWorkspaceMediator(
  options: Readonly<{
    queryMediatorFactory: typeof QueryMediatorFactoryType;
    relationCache: InMemoryRelationCache;
  }>,
): IQueryMediator {
  return options.queryMediatorFactory.create("QueryMediator", {
    state: {
      workspaceAuthorization: {
        userId: LOCATED_USER_ID,
        workspaceId: LOCATED_WORKSPACE_ID,
        sessionGeneration: LocationReadScope.getSessionGeneration(),
        workspaceEpoch:
          LocationReadScope.getWorkspaceEpoch(LOCATED_WORKSPACE_ID),
      },
      getQueryDependencies: async () => {
        return [LOCATED_DATASET_ID];
      },
      getDuckDbLeaseDatasetIds: async () => {
        return [LOCATED_DATASET_ID];
      },
      relationCache: options.relationCache,
      principalKey: LOCATED_PRINCIPAL_KEY,
    },
  });
}

/** Returns dataset-only authorization overrides for `CatalogReads` builders. */
export function createSameSessionCatalogAuthDeps():
  CatalogReadsTestDependencies {
  return {
    waitForPlatform: async (): Promise<"web"> => {
      return "web";
    },
    isOnline: () => {
      return true;
    },
    getDatasetById: async ({ id }: { id: Dataset.Id }): Promise<Dataset.T> => {
      return Model.make("Dataset", {
        id,
        workspaceId: LOCATED_WORKSPACE_ID,
        ownerId: LOCATED_USER_ID,
        ownerProfileId: FIXTURE_PROFILE_ID,
        name: "Unconfigured Dataset",
        description: undefined,
        sourceType: "csv_file",
        isRestricted: false,
        dateOfLastSync: undefined,
        createdAt: FIXTURE_TIMESTAMP,
        updatedAt: FIXTURE_TIMESTAMP,
      });
    },
    assertMembershipFn: async () => {
      return LOCATED_USER_ID;
    },
    assertRelationsFn: async ({
      referencedDatasetIds,
    }: {
      referencedDatasetIds: readonly string[];
    }) => {
      return [...referencedDatasetIds] as Dataset.Id[];
    },
  };
}

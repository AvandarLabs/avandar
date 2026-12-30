/**
 * Shared unit-test harness for `CatalogReads` covering QueryClient setup,
 * mock client collaborators, and ticket/deferred helpers.
 */

import { QueryClient } from "@tanstack/react-query";
import { vi } from "vitest";
import {
  LOCATED_DATASET_ID,
  LOCATED_USER_ID,
  LOCATED_WORKSPACE_ID,
  makeFoundLocationForTest,
  makeLocationSettingsForTest,
} from "@/clients/qetl/QueryMediator/__tests__/datasetLocations.fixtures";
import { CatalogReads } from "@/clients/qetl/QueryMediator/CatalogReads/CatalogReads";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { Workspace } from "$/models/Workspace/Workspace";

/** Test harness state installed before each `CatalogReads` test. */
export type CatalogReadsTestHarness = Readonly<{
  queryClient: QueryClient;
  getDatasetByIdMock: ReturnType<typeof vi.fn>;
  getBindingMock: ReturnType<typeof vi.fn>;
  getFoundMock: ReturnType<typeof vi.fn>;
  assertMembershipMock: ReturnType<typeof vi.fn>;
  assertRelationsMock: ReturnType<typeof vi.fn>;
}>;

/** Creates a manually resolvable/rejectable promise pair. */
export function createDeferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

/** Builds a minimal dataset row for authorization unit tests. */
export function makeCatalogTestDataset(
  overrides: Readonly<{ id?: Dataset.Id; workspaceId?: Workspace.Id }> = {},
): Dataset.T {
  return {
    id: overrides.id ?? LOCATED_DATASET_ID,
    workspaceId: overrides.workspaceId ?? LOCATED_WORKSPACE_ID,
  } as Dataset.T;
}

/** Resolves the simulated web platform for `CatalogReads` unit tests. */
export async function waitForWebPlatform(): Promise<"web"> {
  return "web";
}

/** Captures a `LocationReadScope` ticket for the default test principal. */
export function captureCatalogTestTicket(
  datasetId: Dataset.Id = LOCATED_DATASET_ID,
) {
  return LocationReadScope.capture({
    userId: LOCATED_USER_ID,
    workspaceId: LOCATED_WORKSPACE_ID,
    datasetId,
  });
}

/** Awaits a promise and returns its rejection value for direct inspection. */
export function catchRejection(promise: Promise<unknown>): Promise<unknown> {
  return promise.catch((error: unknown) => {
    return error;
  });
}

function _isWeb(): boolean {
  return false;
}

function _isOnline(): boolean {
  return true;
}

function _createCatalogMocks() {
  const getDatasetByIdMock = vi.fn(async ({ id }: { id: Dataset.Id }) => {
    return makeCatalogTestDataset({ id });
  });
  const getBindingMock = vi.fn().mockImplementation(async () => {
    return makeLocationSettingsForTest();
  });
  const getFoundMock = vi.fn().mockImplementation(async () => {
    return [makeFoundLocationForTest()];
  });
  const assertMembershipMock = vi.fn().mockResolvedValue(LOCATED_USER_ID);
  const assertRelationsMock = vi.fn(
    async ({
      referencedDatasetIds,
    }: {
      referencedDatasetIds: readonly string[];
    }) => {
      return [...referencedDatasetIds] as Dataset.Id[];
    },
  );
  return {
    getDatasetByIdMock,
    getBindingMock,
    getFoundMock,
    assertMembershipMock,
    assertRelationsMock,
  };
}

/** Initializes a QueryClient and mock collaborators for `CatalogReads`. */
export function createCatalogReadsTestHarness(): CatalogReadsTestHarness {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
        staleTime: 6 * 60 * 1000,
        networkMode: "offlineFirst",
      },
    },
  });
  const mocks = _createCatalogMocks();
  LocationReadScope.resetForTest();
  CatalogReads.resetForTest();
  LocationReadScope.setDependenciesForTest({
    queryClient,
    duckDbClient: { dropTableViewAndFile: vi.fn(async () => {}) },
    waitForPlatform: waitForWebPlatform,
    isDesktop: _isWeb,
  });
  CatalogReads.setDependenciesForTest({
    queryClient,
    waitForPlatform: waitForWebPlatform,
    isOnline: _isOnline,
    getDatasetById: mocks.getDatasetByIdMock,
    getGeocodingBindingByDatasetId: mocks.getBindingMock,
    getFoundLocationsByDatasetId: mocks.getFoundMock,
    assertMembershipFn: mocks.assertMembershipMock,
    assertRelationsFn: mocks.assertRelationsMock,
  });
  LocationReadScope.onAuthChange("SIGNED_IN", LOCATED_USER_ID);
  return { queryClient, ...mocks };
}

/** Tears down `CatalogReads` and `LocationReadScope` state between tests. */
export async function teardownCatalogReadsTestHarness(
  queryClient: QueryClient,
): Promise<void> {
  await LocationReadScope.flushPendingCleanups();
  CatalogReads.resetForTest();
  LocationReadScope.resetForTest();
  vi.restoreAllMocks();
  queryClient.clear();
}

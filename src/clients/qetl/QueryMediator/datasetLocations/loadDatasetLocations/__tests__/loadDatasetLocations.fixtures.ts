/**
 * Shared test harness, canonical dataset fixtures, and log-leakage helpers for
 * `loadDatasetLocations` unit and integration tests.
 */

import { QueryClient } from "@tanstack/react-query";
import { expect, vi } from "vitest";
import {
  LOCATED_DATASET_ID,
  LOCATED_USER_ID,
  LOCATED_WORKSPACE_ID,
  makeLocatedColumnForTest,
  makeLocatedColumnsForTest,
  makeLocationSettingsForTest,
} from "@/clients/qetl/QueryMediator/__tests__/datasetLocations.fixtures";
import { CatalogReads } from "@/clients/qetl/QueryMediator/CatalogReads/CatalogReads";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { DatasetGeocodingBinding } from "$/models/datasets/DatasetGeocodingBinding/DatasetGeocodingBinding";
import type { GeocodedAddress } from "$/models/datasets/GeocodedAddress/GeocodedAddress";
import type { User } from "$/models/User/User";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { Platform } from "$/platform/types/Platform.types";
import type { LocationReadScopeTicket } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import type { Mock } from "vitest";

/** Primary bound dataset UUID for `loadDatasetLocations` tests. */
export const BOUND_DATASET_ID = LOCATED_DATASET_ID;

/** Unbound dataset UUID for `loadDatasetLocations` tests. */
export const UNBOUND_DATASET_ID =
  "22222222-2222-4222-8222-222222222202" as Dataset.Id;

/** Failed-settings dataset UUID for `loadDatasetLocations` tests. */
export const FAILED_DATASET_ID =
  "22222222-2222-4222-8222-222222222203" as Dataset.Id;

/** Second bound dataset UUID for independent recovery tests. */
export const SECOND_BOUND_DATASET_ID =
  "22222222-2222-4222-8222-222222222204" as Dataset.Id;

/** Secondary workspace UUID used for cross-workspace scope checks. */
export const OTHER_WORKSPACE_ID =
  "11111111-1111-4111-8111-111111111102" as Workspace.Id;

/** Secondary user UUID used for principal-mismatch checks. */
export const OTHER_USER_ID =
  "00000000-0000-4000-8000-000000000002" as User.Id;

/** Colliding physical column UUID used to verify ID-only output lookup. */
export const COLLIDING_LAT_COLUMN_ID =
  "33333333-3333-4333-8333-333333333399" as DatasetColumn.Id;

const SECOND_STREET_ID =
  "33333333-3333-4333-8333-333333333401" as DatasetColumn.Id;
const SECOND_CITY_ID =
  "33333333-3333-4333-8333-333333333402" as DatasetColumn.Id;
const SECOND_LAT_ID =
  "33333333-3333-4333-8333-333333333403" as DatasetColumn.Id;
const SECOND_LNG_ID =
  "33333333-3333-4333-8333-333333333404" as DatasetColumn.Id;
const SECOND_MATCH_ID =
  "33333333-3333-4333-8333-333333333405" as DatasetColumn.Id;
const SECOND_BINDING_ID =
  "44444444-4444-4444-8444-444444444402" as DatasetGeocodingBinding.Id;
const UNBOUND_COLUMN_ID =
  "33333333-3333-4333-8333-333333333501" as DatasetColumn.Id;
const FAILED_COLUMN_ID =
  "33333333-3333-4333-8333-333333333601" as DatasetColumn.Id;

/** Deferred promise controller used by mid-flight revocation tests. */
export type Deferred<T> = Readonly<{
  promise: Promise<T>;
  resolve: (value: T) => void;
  reject: (reason?: unknown) => void;
}>;

/** Console spy handle for verifying zero sensitive markers in logs. */
export type ConsoleLeakSpy = Readonly<{
  getRecordedText: () => string;
  assertNoMarkers: (markers: readonly string[]) => void;
}>;

/** Shared test harness returned by `createLocationCatalogTestHarness`. */
export type LocationCatalogTestHarness = Readonly<{
  queryClient: QueryClient;
  bindingCalls: Dataset.Id[];
  foundCalls: Dataset.Id[];
  getDatasetColumnsMock: Mock<
    (datasetIds: readonly Dataset.Id[]) => Promise<DatasetColumn.T[]>
  >;
  getBindingMock: Mock<
    (
      params: Readonly<{ datasetId: Dataset.Id }>,
    ) => Promise<DatasetGeocodingBinding.T | undefined>
  >;
  getFoundMock: Mock<
    (
      params: Readonly<{ datasetId: Dataset.Id }>,
    ) => Promise<GeocodedAddress.T[]>
  >;
  captureTicket: (
    datasetId: Dataset.Id,
    overrides?: Readonly<{
      userId?: User.Id;
      workspaceId?: Workspace.Id;
      platform?: Platform;
    }>,
  ) => LocationReadScopeTicket;
  cleanup: () => Promise<void>;
}>;

function _stringifyLogArg(arg: unknown): string {
  if (arg instanceof Error) {
    return `${arg.name}: ${arg.message}`;
  }
  if (typeof arg === "string") {
    return arg;
  }
  try {
    return JSON.stringify(arg);
  } catch {
    return String(arg);
  }
}

function _createHarnessQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
        staleTime: 6 * 60 * 1000,
        networkMode: "offlineFirst",
      },
    },
  });
}

function _createHarnessSpies() {
  const bindingCalls: Dataset.Id[] = [];
  const foundCalls: Dataset.Id[] = [];
  const getDatasetColumnsMock = vi.fn(
    async (_datasetIds: readonly Dataset.Id[]): Promise<DatasetColumn.T[]> => {
      return [];
    },
  );
  const getBindingMock = vi.fn(
    async (
      params: Readonly<{ datasetId: Dataset.Id }>,
    ): Promise<DatasetGeocodingBinding.T | undefined> => {
      bindingCalls.push(params.datasetId);
      return undefined;
    },
  );
  const getFoundMock = vi.fn(
    async (
      params: Readonly<{ datasetId: Dataset.Id }>,
    ): Promise<GeocodedAddress.T[]> => {
      foundCalls.push(params.datasetId);
      return [];
    },
  );
  return {
    bindingCalls,
    foundCalls,
    getDatasetColumnsMock,
    getBindingMock,
    getFoundMock,
  };
}

function _installHarnessDependencies(
  options: Readonly<{
    queryClient: QueryClient;
    spies: ReturnType<typeof _createHarnessSpies>;
  }>,
): void {
  const { queryClient, spies } = options;
  LocationReadScope.resetForTest();
  CatalogReads.resetForTest();
  LocationReadScope.setDependenciesForTest({
    queryClient,
    duckDbClient: { dropTableViewAndFile: vi.fn(async () => {}) },
    waitForPlatform: async () => {
      return "web";
    },
    isDesktop: () => {
      return false;
    },
  });
  CatalogReads.setDependenciesForTest({
    queryClient,
    waitForPlatform: async () => {
      return "web";
    },
    isOnline: () => {
      return true;
    },
    getDatasetColumns: spies.getDatasetColumnsMock,
    getGeocodingBindingByDatasetId: spies.getBindingMock,
    getFoundLocationsByDatasetId: spies.getFoundMock,
  });
  LocationReadScope.onAuthChange("SIGNED_IN", LOCATED_USER_ID);
}

/** Creates a manually settled promise for async concurrency tests. */
export function createDeferred<T>(): Deferred<T> {
  let resolvePromise!: (value: T) => void;
  let rejectPromise!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolvePromise = res;
    rejectPromise = rej;
  });
  return { promise, resolve: resolvePromise, reject: rejectPromise };
}

/** Builds a second bound dataset's settings and five matching columns. */
export function makeSecondBoundDatasetFixture(): Readonly<{
  binding: DatasetGeocodingBinding.T;
  columns: DatasetColumn.T[];
}> {
  return {
    binding: makeLocationSettingsForTest({
      id: SECOND_BINDING_ID,
      datasetId: SECOND_BOUND_DATASET_ID,
      addressColumnIds: [SECOND_STREET_ID, SECOND_CITY_ID],
      latitudeColumnId: SECOND_LAT_ID,
      longitudeColumnId: SECOND_LNG_ID,
      matchColumnId: SECOND_MATCH_ID,
    }),
    columns: makeLocatedColumnsForTest({
      datasetId: SECOND_BOUND_DATASET_ID,
      street: { id: SECOND_STREET_ID },
      city: { id: SECOND_CITY_ID },
      latitude: { id: SECOND_LAT_ID },
      longitude: { id: SECOND_LNG_ID },
      match: { id: SECOND_MATCH_ID },
    }),
  };
}

/** Builds ordinary columns for the unbound and failed test datasets. */
export function makeUnboundAndFailedColumns(): DatasetColumn.T[] {
  return [
    makeLocatedColumnForTest({
      id: UNBOUND_COLUMN_ID,
      datasetId: UNBOUND_DATASET_ID,
      originalName: "title",
      name: "title",
    }),
    makeLocatedColumnForTest({
      id: FAILED_COLUMN_ID,
      datasetId: FAILED_DATASET_ID,
      originalName: "notes",
      name: "notes",
    }),
  ];
}

/** Spies on console output to verify no sensitive markers are logged. */
export function spyConsoleForLeaks(): ConsoleLeakSpy {
  const entries: string[] = [];
  const record = (...args: unknown[]) => {
    entries.push(args.map(_stringifyLogArg).join(" "));
  };
  vi.spyOn(console, "log").mockImplementation(record);
  vi.spyOn(console, "info").mockImplementation(record);
  vi.spyOn(console, "warn").mockImplementation(record);
  vi.spyOn(console, "error").mockImplementation(record);
  return {
    getRecordedText: () => {
      return entries.join("\n");
    },
    assertNoMarkers: (markers) => {
      const text = entries.join("\n");
      markers.forEach((marker) => {
        expect(text).not.toContain(marker);
      });
    },
  };
}

/**
 * Sets up a real `QueryClient`, `LocationReadScope`, and `CatalogReads`
 * harness with deterministic test dependencies in the shared node pool.
 */
export function createLocationCatalogTestHarness(): LocationCatalogTestHarness {
  const queryClient = _createHarnessQueryClient();
  const spies = _createHarnessSpies();
  _installHarnessDependencies({ queryClient, spies });
  return {
    queryClient,
    ...spies,
    captureTicket: (datasetId, overrides) => {
      return LocationReadScope.capture({
        userId: overrides?.userId ?? LOCATED_USER_ID,
        workspaceId: overrides?.workspaceId ?? LOCATED_WORKSPACE_ID,
        datasetId,
        platform: overrides?.platform,
      });
    },
    cleanup: async () => {
      await LocationReadScope.flushPendingCleanups();
      CatalogReads.resetForTest();
      LocationReadScope.resetForTest();
      vi.restoreAllMocks();
      queryClient.clear();
    },
  };
}

/**
 * Shared integration harness wiring a real `QueryClient`, `LocationReadScope`,
 * `CatalogReads`, real paged `createGeocodedAddressClient`, and injected
 * binding/auth transports for `locationCatalog` integration suites.
 */

import { QueryClient } from "@tanstack/react-query";
import { expect, vi } from "vitest";
import { GeocodedAddressParsers } from "$/models/datasets/GeocodedAddress/GeocodedAddress";
import {
  FICTION,
  makeDbRow,
  MARKERS,
  spyConsole,
} from "@/clients/datasets/GeocodedAddressClient/__tests__/GeocodedAddressClient.fixtures";
import {
  LOCATED_CITY_COLUMN_ID,
  LOCATED_DATASET_ID,
  LOCATED_LATITUDE_COLUMN_ID,
  LOCATED_LONGITUDE_COLUMN_ID,
  LOCATED_MATCH_COLUMN_ID,
  LOCATED_STREET_COLUMN_ID,
  LOCATED_USER_ID,
  LOCATED_WORKSPACE_ID,
  LOCATION_SETTINGS_ID,
  makeLocationSettingsForTest,
} from "@/clients/qetl/QueryMediator/__tests__/datasetLocations.fixtures";
import { WorkspaceMembershipDeniedError } from "@/clients/qetl/assertWorkspaceMembership/WorkspaceMembershipDeniedError";
import { WorkspaceRelationsDeniedError } from "@/clients/qetl/assertWorkspaceRelations/WorkspaceRelationsDeniedError";
import { CatalogReads } from "@/clients/qetl/QueryMediator/CatalogReads/CatalogReads";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { QueryableRelationColumns } from "@/clients/qetl/QueryMediator/QueryableRelationColumns/QueryableRelationColumns";
import { createAsyncPagedFoundClient } from "@/clients/__tests__/locationCatalog.transport.fixtures";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetGeocodingBinding } from "$/models/datasets/DatasetGeocodingBinding/DatasetGeocodingBinding";
import type { GeocodedAddress } from "$/models/datasets/GeocodedAddress/GeocodedAddress";
import type { User } from "$/models/User/User";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { Platform } from "$/platform/types/Platform.types";
import type { ConsoleSpyHarness } from "@/clients/datasets/GeocodedAddressClient/__tests__/GeocodedAddressClient.fixtures";
import type { FoundClientTestOptions } from "@/clients/__tests__/locationCatalog.transport.fixtures";

/** Primary dataset ID shared across location catalog integration suites. */
export const CATALOG_DATASET_1 = LOCATED_DATASET_ID;
/** Secondary dataset ID for multi-dataset isolation scenarios. */
export const CATALOG_DATASET_2 =
  "22222222-2222-4222-8222-222222222202" as Dataset.Id;
/** Primary workspace ID shared across location catalog integration suites. */
export const CATALOG_WORKSPACE_1 = LOCATED_WORKSPACE_ID;
/** Primary user ID shared across location catalog integration suites. */
export const CATALOG_USER_A = LOCATED_USER_ID;
/** Secondary user ID for account-switch scenarios. */
export const CATALOG_USER_B =
  "00000000-0000-4000-8000-000000000002" as User.Id;

/** Entry point mode used to parameterize runner vs component tests. */
export type CatalogEntryMode = "runner" | "component";

/** Deferred promise handle for deterministic concurrency ordering. */
export type Deferred<T> = {
  promise: Promise<T>;
  resolve: (value: T) => void;
  reject: (reason?: unknown) => void;
};

/** Mutable controls exposed by `createLocationCatalogHarness`. */
export type LocationCatalogHarness = {
  queryClient: QueryClient;
  spies: ConsoleSpyHarness;
  setOnline: (online: boolean) => void;
  setPlatform: (platform: Platform) => void;
  setAllowedDatasets: (ids: readonly Dataset.Id[]) => void;
  setMembershipAllowed: (allowed: boolean) => void;
  setBindingResult: (
    handler: (
      datasetId: Dataset.Id,
    ) => Promise<DatasetGeocodingBinding.T | undefined>,
  ) => void;
  setFoundClientOptions: (options: FoundClientTestOptions) => void;
  getBindingCalls: () => number;
  getFoundWebQueries: () => number;
  getFoundSqliteCalls: () => number;
  readBinding: (
    mode: CatalogEntryMode,
    datasetId?: Dataset.Id,
  ) => Promise<DatasetGeocodingBinding.T | null>;
  readFound: (
    mode: CatalogEntryMode,
    options?: Readonly<{
      datasetId?: Dataset.Id;
      binding?: DatasetGeocodingBinding.T | null;
    }>,
  ) => Promise<GeocodedAddress.T[]>;
  assertNoMarkersInError: (error: unknown) => void;
  cleanup: () => Promise<void>;
};

/** Creates a deferred promise for coordinating async races in tests. */
export function createDeferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

/** Builds a valid DB found-location row scoped to the catalog harness IDs. */
export function makeCatalogDbRow(
  options: Readonly<{
    id: string;
    datasetId?: Dataset.Id;
    workspaceId?: Workspace.Id;
    addressKey?: string;
  }>,
): GeocodedAddress.T<"DBRead"> {
  return {
    ...makeDbRow(options.id),
    dataset_id: options.datasetId ?? CATALOG_DATASET_1,
    workspace_id: options.workspaceId ?? CATALOG_WORKSPACE_1,
    address_key: options.addressKey ?? `key-${options.id}`,
    address_text: FICTION.addressText,
    matched_label: FICTION.matchedLabel,
  };
}

/** Builds a valid location settings model aligned with the harness workspace. */
export function makeCatalogBinding(
  overrides: Readonly<Partial<DatasetGeocodingBinding.T>> = {},
): DatasetGeocodingBinding.T {
  return makeLocationSettingsForTest({
    id: LOCATION_SETTINGS_ID,
    workspaceId: CATALOG_WORKSPACE_1,
    datasetId: CATALOG_DATASET_1,
    addressColumnIds: [LOCATED_STREET_COLUMN_ID, LOCATED_CITY_COLUMN_ID],
    latitudeColumnId: LOCATED_LATITUDE_COLUMN_ID,
    longitudeColumnId: LOCATED_LONGITUDE_COLUMN_ID,
    matchColumnId: LOCATED_MATCH_COLUMN_ID,
    ...overrides,
  });
}

/** Parses an array of DB found-location rows into expected model objects. */
export function parseDbRows(
  rows: ReadonlyArray<GeocodedAddress.T<"DBRead">>,
): GeocodedAddress.T[] {
  return rows.map(GeocodedAddressParsers.fromDBReadToModelRead);
}

/** Catches a rejected promise and returns the thrown value for assertions. */
export function catchRejection(promise: Promise<unknown>): Promise<unknown> {
  return promise.catch((error: unknown) => {
    return error;
  });
}

function _createHarnessAuth(
  state: {
    platform: Platform;
    membershipAllowed: boolean;
    allowedDatasets: Set<Dataset.Id>;
  },
) {
  const waitForPlatform = async () => {
    return state.platform;
  };
  const assertMembershipFn = async () => {
    if (!state.membershipAllowed) {
      LocationReadScope.revokeWorkspace(CATALOG_WORKSPACE_1);
      throw new WorkspaceMembershipDeniedError({
        code: "not-a-member",
        workspaceId: CATALOG_WORKSPACE_1,
      });
    }
    return LocationReadScope.getAuthenticatedUserId() ?? CATALOG_USER_A;
  };
  const assertRelationsFn = async ({
    referencedDatasetIds,
  }: Readonly<{ referencedDatasetIds: readonly string[] }>) => {
    const denied = referencedDatasetIds.filter((id) => {
      return !state.allowedDatasets.has(id as Dataset.Id);
    }) as Dataset.Id[];
    if (denied.length > 0) {
      throw new WorkspaceRelationsDeniedError({
        workspaceId: CATALOG_WORKSPACE_1,
        deniedDatasetIds: denied,
      });
    }
    return referencedDatasetIds as Dataset.Id[];
  };
  return { waitForPlatform, assertMembershipFn, assertRelationsFn };
}

/** Builds a full-stack integration harness backed by real TanStack Query and paged client. */
export function createLocationCatalogHarness(
  options: Readonly<{ staleTime?: number | (() => number); gcTime?: number }> = {},
): LocationCatalogHarness {
  const state = {
    online: true,
    platform: "web" as Platform,
    membershipAllowed: true,
    allowedDatasets: new Set<Dataset.Id>([CATALOG_DATASET_1, CATALOG_DATASET_2]),
    bindingCalls: 0,
    bindingHandler: async (datasetId: Dataset.Id) => {
      return makeCatalogBinding({ datasetId }) as
        | DatasetGeocodingBinding.T
        | undefined;
    },
  };
  const getPlatform = () => {
    return state.platform;
  };
  const getOnline = () => {
    return state.online;
  };
  let found = createAsyncPagedFoundClient({ getPlatform, getOnline, pages: [] });
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
        staleTime:
          options.staleTime ??
          (() => {
            return state.online ? 6 * 60 * 1000 : Number.POSITIVE_INFINITY;
          }),
        gcTime: options.gcTime ?? 5 * 60 * 1000,
        networkMode: "offlineFirst",
      },
    },
  });
  const spies = spyConsole();
  LocationReadScope.resetForTest();
  CatalogReads.resetForTest();
  QueryableRelationColumns.clear();
  const auth = _createHarnessAuth(state);
  LocationReadScope.setDependenciesForTest({
    queryClient,
    duckDbClient: { dropTableViewAndFile: vi.fn(async () => {}) },
    waitForPlatform: auth.waitForPlatform,
    isDesktop: () => {
      return state.platform === "desktop";
    },
  });
  CatalogReads.setDependenciesForTest({
    queryClient,
    waitForPlatform: auth.waitForPlatform,
    isOnline: getOnline,
    getDatasetById: async ({ id }) => {
      return state.allowedDatasets.has(id)
        ? ({ id, workspaceId: CATALOG_WORKSPACE_1 } as Dataset.T)
        : undefined;
    },
    getGeocodingBindingByDatasetId: async ({ datasetId }) => {
      state.bindingCalls += 1;
      return await state.bindingHandler(datasetId);
    },
    getFoundLocationsByDatasetId: async ({ datasetId }) => {
      return await found.client.getAllByDatasetId({ datasetId });
    },
    assertMembershipFn: auth.assertMembershipFn,
    assertRelationsFn: auth.assertRelationsFn,
  });
  LocationReadScope.onAuthChange("SIGNED_IN", CATALOG_USER_A);

  const authorize = (datasetId: Dataset.Id) => {
    return LocationReadScope.authorizeDatasetRead({
      workspaceId: CATALOG_WORKSPACE_1,
      datasetId,
      waitForPlatformFn: auth.waitForPlatform,
      assertMembershipFn: auth.assertMembershipFn,
      assertRelationsFn: auth.assertRelationsFn,
      queryClient,
    });
  };
  return {
    queryClient,
    spies,
    setOnline: (next) => {
      state.online = next;
    },
    setPlatform: (next) => {
      state.platform = next;
    },
    setAllowedDatasets: (ids) => {
      state.allowedDatasets = new Set(ids);
    },
    setMembershipAllowed: (allowed) => {
      state.membershipAllowed = allowed;
    },
    setBindingResult: (handler) => {
      state.bindingHandler = handler;
    },
    setFoundClientOptions: (opts) => {
      found = createAsyncPagedFoundClient({ ...opts, getPlatform, getOnline });
    },
    getBindingCalls: () => {
      return state.bindingCalls;
    },
    getFoundWebQueries: () => {
      return found.webQueries.length;
    },
    getFoundSqliteCalls: () => {
      return found.sqliteCalls.length;
    },
    readBinding: async (mode, datasetId = CATALOG_DATASET_1) => {
      return mode === "component"
        ? await queryClient.fetchQuery(
            CatalogReads.getGeocodingBindingQuery(datasetId),
          )
        : await CatalogReads.readGeocodingBinding(await authorize(datasetId));
    },
    readFound: async (mode, readOptions = {}) => {
      const datasetId = readOptions.datasetId ?? CATALOG_DATASET_1;
      if (mode === "component") {
        return await queryClient.fetchQuery(
          CatalogReads.getFoundLocationsQuery(datasetId),
        );
      }
      const ticket = await authorize(datasetId);
      const binding =
        readOptions.binding !== undefined
          ? readOptions.binding
          : await CatalogReads.readGeocodingBinding(ticket);
      return await CatalogReads.readFoundLocations(ticket, binding);
    },
    assertNoMarkersInError: (error) => {
      const serialized = `${String(error)}\n${JSON.stringify(error)}`;
      const keys = queryClient
        .getQueryCache()
        .getAll()
        .map((q) => {
          return q.queryKey;
        });
      spies.assertNoMarkers(
        `${serialized}\n${JSON.stringify(found.sqliteCalls)}\n${JSON.stringify(keys)}`,
      );
      expect(error).not.toHaveProperty("cause");
      MARKERS.forEach((marker) => {
        expect(serialized).not.toContain(marker);
      });
    },
    cleanup: async () => {
      await LocationReadScope.flushPendingCleanups();
      CatalogReads.resetForTest();
      LocationReadScope.resetForTest();
      QueryableRelationColumns.clear();
      queryClient.clear();
      vi.restoreAllMocks();
    },
  };
}

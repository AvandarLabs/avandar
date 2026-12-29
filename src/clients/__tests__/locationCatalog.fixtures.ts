/**
 * Shared integration harness wiring a real `QueryClient`, `LocationReadScope`,
 * `CatalogReads`, real paged `createGeocodedAddressClient`, and injected
 * binding/auth transports for `locationCatalog` integration suites.
 */

import { QueryClient } from "@tanstack/react-query";
import { expect, vi } from "vitest";
import {
  MARKERS,
  spyConsole,
} from "@/clients/datasets/GeocodedAddressClient/__tests__/GeocodedAddressClient.fixtures";
import { WorkspaceMembershipDeniedError } from "@/clients/qetl/assertWorkspaceMembership/WorkspaceMembershipDeniedError";
import { WorkspaceRelationsDeniedError } from "@/clients/qetl/assertWorkspaceRelations/WorkspaceRelationsDeniedError";
import { CatalogReads } from "@/clients/qetl/QueryMediator/CatalogReads/CatalogReads";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { QueryableRelationColumns } from "@/clients/qetl/QueryMediator/QueryableRelationColumns/QueryableRelationColumns";
import {
  CATALOG_DATASET_1,
  CATALOG_DATASET_2,
  CATALOG_USER_A,
  CATALOG_WORKSPACE_1,
  createAsyncPagedFoundClient,
  makeCatalogBinding,
} from "@/clients/__tests__/locationCatalog.transport.fixtures";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetGeocodingBinding } from "$/models/datasets/DatasetGeocodingBinding/DatasetGeocodingBinding";
import type { GeocodedAddress } from "$/models/datasets/GeocodedAddress/GeocodedAddress";
import type { Platform } from "$/platform/types/Platform.types";
import type { ConsoleSpyHarness } from "@/clients/datasets/GeocodedAddressClient/__tests__/GeocodedAddressClient.fixtures";
import type {
  AsyncPagedFoundClientHarness,
  CatalogEntryMode,
  FoundClientTestOptions,
} from "@/clients/__tests__/locationCatalog.transport.fixtures";

export {
  CATALOG_DATASET_1,
  CATALOG_DATASET_2,
  CATALOG_USER_A,
  CATALOG_USER_B,
  CATALOG_WORKSPACE_1,
  catchRejection,
  createDeferred,
  makeCatalogBinding,
  makeCatalogDbRow,
  parseDbRows,
} from "@/clients/__tests__/locationCatalog.transport.fixtures";
export type {
  CatalogEntryMode,
  Deferred,
} from "@/clients/__tests__/locationCatalog.transport.fixtures";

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

type HarnessMutableState = {
  online: boolean;
  platform: Platform;
  membershipAllowed: boolean;
  allowedDatasets: Set<Dataset.Id>;
  bindingCalls: number;
  bindingHandler: (
    datasetId: Dataset.Id,
  ) => Promise<DatasetGeocodingBinding.T | undefined>;
  found: AsyncPagedFoundClientHarness;
};

type HarnessAuthCollaborators = ReturnType<typeof _createHarnessAuth>;

function _createHarnessAuth(
  state: Readonly<
    Pick<
      HarnessMutableState,
      "platform" | "membershipAllowed" | "allowedDatasets"
    >
  >,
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

function _createHarnessState(): HarnessMutableState {
  const state: HarnessMutableState = {
    online: true,
    platform: "web",
    membershipAllowed: true,
    allowedDatasets: new Set<Dataset.Id>([
      CATALOG_DATASET_1,
      CATALOG_DATASET_2,
    ]),
    bindingCalls: 0,
    bindingHandler: async (datasetId) => {
      return makeCatalogBinding({ datasetId });
    },
    found: createAsyncPagedFoundClient({
      getPlatform: () => {
        return state.platform;
      },
      getOnline: () => {
        return state.online;
      },
      pages: [],
    }),
  };
  return state;
}

function _createHarnessQueryClient(
  options: Readonly<{
    staleTime?: number | (() => number);
    gcTime?: number;
    state: HarnessMutableState;
  }>,
): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
        staleTime:
          options.staleTime ??
          (() => {
            return options.state.online
              ? 6 * 60 * 1000
              : Number.POSITIVE_INFINITY;
          }),
        gcTime: options.gcTime ?? 5 * 60 * 1000,
        networkMode: "offlineFirst",
      },
    },
  });
}

function _wireHarnessDependencies(
  options: Readonly<{
    queryClient: QueryClient;
    state: HarnessMutableState;
    auth: HarnessAuthCollaborators;
  }>,
): void {
  const { queryClient, state, auth } = options;
  LocationReadScope.resetForTest();
  CatalogReads.resetForTest();
  QueryableRelationColumns.clear();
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
    isOnline: () => {
      return state.online;
    },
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
      return await state.found.client.getAllByDatasetId({ datasetId });
    },
    assertMembershipFn: auth.assertMembershipFn,
    assertRelationsFn: auth.assertRelationsFn,
  });
  LocationReadScope.onAuthChange("SIGNED_IN", CATALOG_USER_A);
}

function _createHarnessReaders(
  options: Readonly<{
    queryClient: QueryClient;
    auth: HarnessAuthCollaborators;
  }>,
): Pick<LocationCatalogHarness, "readBinding" | "readFound"> {
  const { queryClient, auth } = options;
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
  };
}

function _createHarnessLifecycle(
  options: Readonly<{
    queryClient: QueryClient;
    spies: ConsoleSpyHarness;
    state: HarnessMutableState;
  }>,
): Pick<LocationCatalogHarness, "assertNoMarkersInError" | "cleanup"> {
  const { queryClient, spies, state } = options;
  return {
    assertNoMarkersInError: (error) => {
      const serialized = `${String(error)}\n${JSON.stringify(error)}`;
      const keys = queryClient
        .getQueryCache()
        .getAll()
        .map((q) => {
          return q.queryKey;
        });
      spies.assertNoMarkers(
        [
          serialized,
          JSON.stringify(state.found.sqliteCalls),
          JSON.stringify(keys),
        ].join("\n"),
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

function _createHarnessControls(
  state: HarnessMutableState,
): Pick<
  LocationCatalogHarness,
  | "setOnline"
  | "setPlatform"
  | "setAllowedDatasets"
  | "setMembershipAllowed"
  | "setBindingResult"
  | "setFoundClientOptions"
> {
  return {
    setOnline: (online) => {
      state.online = online;
    },
    setPlatform: (platform) => {
      state.platform = platform;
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
    setFoundClientOptions: (foundOptions) => {
      state.found = createAsyncPagedFoundClient({
        ...foundOptions,
        getPlatform: () => {
          return state.platform;
        },
        getOnline: () => {
          return state.online;
        },
      });
    },
  };
}

/** Builds a full-stack integration harness backed by real TanStack Query. */
export function createLocationCatalogHarness(
  options: Readonly<{
    staleTime?: number | (() => number);
    gcTime?: number;
  }> = {},
): LocationCatalogHarness {
  const state = _createHarnessState();
  const queryClient = _createHarnessQueryClient({ ...options, state });
  const spies = spyConsole();
  const auth = _createHarnessAuth(state);
  _wireHarnessDependencies({ queryClient, state, auth });
  const controls = _createHarnessControls(state);
  const readers = _createHarnessReaders({ queryClient, auth });
  const lifecycle = _createHarnessLifecycle({ queryClient, spies, state });
  return {
    queryClient,
    spies,
    ...controls,
    getBindingCalls: () => {
      return state.bindingCalls;
    },
    getFoundWebQueries: () => {
      return state.found.webQueries.length;
    },
    getFoundSqliteCalls: () => {
      return state.found.sqliteCalls.length;
    },
    ...readers,
    ...lifecycle,
  };
}

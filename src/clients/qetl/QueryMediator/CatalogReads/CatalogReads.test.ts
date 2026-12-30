/**
 * Unit tests for `CatalogReads` public query builders, ticket-scoped reads,
 * dataset-only workspace resolution, observer withholding, deduplication, and
 * ordinary dataset column cache fallback.
 */

import { QueryClient, QueryObserver } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DatasetClient } from "@/clients/datasets/DatasetClient/DatasetClient";
import { DatasetColumnClient } from "@/clients/datasets/DatasetColumnClient";
import { DatasetGeocodingBindingClient } from "@/clients/datasets/DatasetGeocodingBindingClient/DatasetGeocodingBindingClient";
import { GeocodedAddressClient } from "@/clients/datasets/GeocodedAddressClient/GeocodedAddressClient";
import { WorkspaceMembershipDeniedError } from "@/clients/qetl/assertWorkspaceMembership/WorkspaceMembershipDeniedError";
import { WorkspaceRelationsDeniedError } from "@/clients/qetl/assertWorkspaceRelations/WorkspaceRelationsDeniedError";
import {
  FOUND_LOCATION_ID,
  LOCATED_DATASET_ID,
  LOCATED_USER_ID,
  LOCATED_WORKSPACE_ID,
  makeFoundLocationForTest,
  makeLocatedColumnsForTest,
  makeLocationSettingsForTest,
} from "@/clients/qetl/QueryMediator/__tests__/datasetLocations.fixtures";
import { CatalogReads } from "@/clients/qetl/QueryMediator/CatalogReads/CatalogReads";
import { authorizeDatasetOnlyLocationRead } from "@/clients/qetl/QueryMediator/CatalogReads/catalogReadsAuthorization";
import {
  LocationReadScope,
  LocationReadScopeError,
} from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { LocationSnapshots } from "@/clients/qetl/QueryMediator/CatalogReads/LocationSnapshots/LocationSnapshots";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetGeocodingBinding } from "$/models/datasets/DatasetGeocodingBinding/DatasetGeocodingBinding";
import type { GeocodedAddress } from "$/models/datasets/GeocodedAddress/GeocodedAddress";
import type { User } from "$/models/User/User";
import type { Workspace } from "$/models/Workspace/Workspace";

const DATASET_2 = "22222222-2222-4222-8222-222222222202" as Dataset.Id;
const USER_B = "00000000-0000-4000-8000-000000000002" as User.Id;

function _createDeferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function _makeDataset(
  overrides: Readonly<{ id?: Dataset.Id; workspaceId?: Workspace.Id }> = {},
): Dataset.T {
  return {
    id: overrides.id ?? LOCATED_DATASET_ID,
    workspaceId: overrides.workspaceId ?? LOCATED_WORKSPACE_ID,
  } as Dataset.T;
}

function _isWeb(): boolean {
  return false;
}

function _isOnline(): boolean {
  return true;
}

async function _waitForWebPlatform(): Promise<"web"> {
  return "web";
}

function _captureTicket(datasetId: Dataset.Id = LOCATED_DATASET_ID) {
  return LocationReadScope.capture({
    userId: LOCATED_USER_ID,
    workspaceId: LOCATED_WORKSPACE_ID,
    datasetId,
  });
}

function _fetchBinding() {
  return queryClient.fetchQuery(
    CatalogReads.getGeocodingBindingQuery(LOCATED_DATASET_ID),
  );
}

function _catchError(promise: Promise<unknown>): Promise<unknown> {
  return promise.catch((error: unknown) => {
    return error;
  });
}

let queryClient: QueryClient;
let getDatasetByIdMock: ReturnType<typeof vi.fn>;
let getBindingMock: ReturnType<typeof vi.fn>;
let getFoundMock: ReturnType<typeof vi.fn>;
let assertMembershipMock: ReturnType<typeof vi.fn>;
let assertRelationsMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
        staleTime: 6 * 60 * 1000,
        networkMode: "offlineFirst",
      },
    },
  });
  getDatasetByIdMock = vi.fn(async ({ id }: { id: Dataset.Id }) => {
    return _makeDataset({ id });
  });
  getBindingMock = vi.fn().mockImplementation(async () => {
    return makeLocationSettingsForTest();
  });
  getFoundMock = vi.fn().mockImplementation(async () => {
    return [makeFoundLocationForTest()];
  });
  assertMembershipMock = vi.fn().mockResolvedValue(LOCATED_USER_ID);
  assertRelationsMock = vi.fn(
    async ({
      referencedDatasetIds,
    }: {
      referencedDatasetIds: readonly string[];
    }) => {
      return [...referencedDatasetIds] as Dataset.Id[];
    },
  );

  LocationReadScope.resetForTest();
  CatalogReads.resetForTest();
  LocationReadScope.setDependenciesForTest({
    queryClient,
    duckDbClient: { dropTableViewAndFile: vi.fn(async () => {}) },
    waitForPlatform: _waitForWebPlatform,
    isDesktop: _isWeb,
  });
  CatalogReads.setDependenciesForTest({
    queryClient,
    waitForPlatform: _waitForWebPlatform,
    isOnline: _isOnline,
    getDatasetById: getDatasetByIdMock,
    getGeocodingBindingByDatasetId: getBindingMock,
    getFoundLocationsByDatasetId: getFoundMock,
    assertMembershipFn: assertMembershipMock,
    assertRelationsFn: assertRelationsMock,
  });
  LocationReadScope.onAuthChange("SIGNED_IN", LOCATED_USER_ID);
});

afterEach(async () => {
  await LocationReadScope.flushPendingCleanups();
  CatalogReads.resetForTest();
  LocationReadScope.resetForTest();
  vi.restoreAllMocks();
  queryClient.clear();
});

describe("CatalogReads query builders and exact keys", () => {
  it("uses exact generated query keys and disables disk persistence on both location query builders", () => {
    const bindingQuery =
      CatalogReads.getGeocodingBindingQuery(LOCATED_DATASET_ID);
    const foundQuery = CatalogReads.getFoundLocationsQuery(LOCATED_DATASET_ID);

    expect(bindingQuery.queryKey).toEqual(
      DatasetGeocodingBindingClient.QueryKeys.getByDatasetId({
        datasetId: LOCATED_DATASET_ID,
      }),
    );
    expect(foundQuery.queryKey).toEqual(
      GeocodedAddressClient.QueryKeys.getAllByDatasetId({
        datasetId: LOCATED_DATASET_ID,
      }),
    );
    expect(bindingQuery.meta).toEqual({ persist: false });
    expect(foundQuery.meta).toEqual({ persist: false });
  });

  it("converts confirmed absent binding to null, skips found traversal when unbound, and shares one settings fetch until invalidated", async () => {
    const ticket = _captureTicket();
    getBindingMock.mockResolvedValue(undefined);

    const unbound = await CatalogReads.readGeocodingBinding(ticket);
    expect(unbound).toBeNull();
    expect(await CatalogReads.readFoundLocations(ticket, unbound)).toEqual([]);
    const foundQuery = CatalogReads.getFoundLocationsQuery(LOCATED_DATASET_ID);
    expect(await queryClient.fetchQuery(foundQuery)).toEqual([]);
    expect(getBindingMock).toHaveBeenCalledTimes(1);
    expect(getFoundMock).not.toHaveBeenCalled();

    const boundSettings = makeLocationSettingsForTest();
    getBindingMock.mockResolvedValue(boundSettings);
    await queryClient.invalidateQueries({
      queryKey: DatasetGeocodingBindingClient.QueryKeys.getByDatasetId({
        datasetId: LOCATED_DATASET_ID,
      }),
    });
    const bound = await CatalogReads.readGeocodingBindingWithProof(ticket);
    expect(bound.binding).toEqual(boundSettings);
    expect(LocationSnapshots.isConsumptionProofCurrent(bound.proof)).toBe(true);
    expect(await CatalogReads.readGeocodingBinding(ticket)).toBe(bound.binding);
    expect(getBindingMock).toHaveBeenCalledTimes(2);
    const first = await CatalogReads.readFoundLocationsWithProof(
      ticket,
      boundSettings,
    );
    expect(first.proof).toBeDefined();
    vi.spyOn(Date, "now").mockReturnValue(Date.now() + 7 * 60 * 1000);
    getFoundMock.mockResolvedValueOnce([]);
    const empty = await CatalogReads.readFoundLocationsWithProof(
      ticket,
      boundSettings,
    );
    expect(empty.rows).toEqual([]);
    const isCurrent = LocationSnapshots.isConsumptionProofCurrent;
    expect(first.proof && isCurrent(first.proof)).toBe(false);
    expect(empty.proof && isCurrent(empty.proof)).toBe(true);
  });

  it("isolates separate datasets under their own keys and scopes", async () => {
    const ticket1 = _captureTicket(LOCATED_DATASET_ID);
    const ticket2 = _captureTicket(DATASET_2);
    const binding1 = makeLocationSettingsForTest({
      datasetId: LOCATED_DATASET_ID,
    });
    const binding2 = makeLocationSettingsForTest({
      datasetId: DATASET_2,
      countryCode: "us",
    });
    getBindingMock.mockImplementation(
      async ({ datasetId }: { datasetId: Dataset.Id }) => {
        return datasetId === DATASET_2 ? binding2 : binding1;
      },
    );

    expect(await CatalogReads.readGeocodingBinding(ticket1)).toEqual(binding1);
    expect(await CatalogReads.readGeocodingBinding(ticket2)).toEqual(binding2);
    expect(getBindingMock).toHaveBeenCalledTimes(2);
  });
});

describe("CatalogReads dataset-only authorization and observer gating", () => {
  it("rejects dataset-only builder when dataset read returns missing or mismatched ID, or membership/relations deny", async () => {
    getDatasetByIdMock.mockResolvedValueOnce(undefined);
    await expect(_fetchBinding()).rejects.toBeInstanceOf(
      WorkspaceRelationsDeniedError,
    );
    expect(getBindingMock).not.toHaveBeenCalled();

    getDatasetByIdMock.mockResolvedValueOnce(_makeDataset({ id: DATASET_2 }));
    await expect(_fetchBinding()).rejects.toBeInstanceOf(
      WorkspaceRelationsDeniedError,
    );
    expect(getBindingMock).not.toHaveBeenCalled();

    assertMembershipMock.mockRejectedValueOnce(
      new WorkspaceMembershipDeniedError({
        code: "not-a-member",
        workspaceId: LOCATED_WORKSPACE_ID,
      }),
    );
    await expect(
      queryClient.fetchQuery(
        CatalogReads.getFoundLocationsQuery(LOCATED_DATASET_ID),
      ),
    ).rejects.toBeInstanceOf(WorkspaceMembershipDeniedError);
    expect(getFoundMock).not.toHaveBeenCalled();
  });

  it("throws WorkspaceRelationsDeniedError and revokes warm read scope when real QueryClient DatasetClient.getById returns undefined", async () => {
    const ticket = _captureTicket();
    const binding = makeLocationSettingsForTest();
    await CatalogReads.readFoundLocations(ticket, binding);
    const foundKey = GeocodedAddressClient.QueryKeys.getAllByDatasetId({
      datasetId: LOCATED_DATASET_ID,
    });
    expect(queryClient.getQueryData(foundKey)).toHaveLength(1);
    CatalogReads.setDependenciesForTest({ getDatasetById: undefined });
    vi.spyOn(DatasetClient, "getById")
      .mockResolvedValueOnce(undefined)
      .mockResolvedValueOnce(_makeDataset());

    const thrown = await _catchError(_fetchBinding());
    expect(thrown).toBeInstanceOf(WorkspaceRelationsDeniedError);
    expect(String(thrown)).not.toContain("Query data cannot be undefined");
    expect(LocationReadScope.isCurrent(ticket)).toBe(false);
    expect(queryClient.getQueryData(foundKey)).toBeUndefined();
    expect(await _fetchBinding()).toEqual(binding);
  });

  it("preserves transport errors from DatasetClient.getById without converting them to WorkspaceRelationsDeniedError", async () => {
    const ticket = _captureTicket();
    const transportError = new Error("network offline");
    vi.spyOn(DatasetClient, "getById").mockRejectedValueOnce(transportError);

    const thrown = await _catchError(
      authorizeDatasetOnlyLocationRead({
        datasetId: LOCATED_DATASET_ID,
        queryClient,
        dependencies: { waitForPlatform: _waitForWebPlatform },
      }),
    );
    expect(thrown).toBe(transportError);
    expect(thrown).not.toBeInstanceOf(WorkspaceRelationsDeniedError);
    expect(LocationReadScope.isCurrent(ticket)).toBe(true);
  });

  it("withholds unverified hydrated entries synchronously on QueryObserver mount and fetches verified data", async () => {
    const bindingKey = DatasetGeocodingBindingClient.QueryKeys.getByDatasetId({
      datasetId: LOCATED_DATASET_ID,
    });
    const hydrated = makeLocationSettingsForTest({ countryCode: "zz" });
    queryClient.setQueryData(bindingKey, hydrated);

    const deferred = _createDeferred<DatasetGeocodingBinding.T | undefined>();
    getBindingMock.mockReturnValueOnce(deferred.promise);

    const observer = new QueryObserver(
      queryClient,
      CatalogReads.getGeocodingBindingQuery(LOCATED_DATASET_ID),
    );
    // Synchronous check before subscription/fetch completes must withhold
    // unowned data.
    expect(observer.getCurrentResult().data).toBeUndefined();
    const unsub = observer.subscribe(() => {});
    expect(observer.getCurrentResult().data).toBeUndefined();

    const verified = makeLocationSettingsForTest({ countryCode: "gb" });
    deferred.resolve(verified);
    await vi.waitFor(() => {
      expect(observer.getCurrentResult().data).toEqual(verified);
    });

    // Clearing scope clears observer state synchronously.
    LocationReadScope.onAuthChange("SIGNED_OUT", undefined);
    expect(observer.getCurrentResult().data).toBeUndefined();
    unsub();
  });

  it("deduplicates concurrent reads only for identical scopes and isolates a different owner", async () => {
    const ticketA = _captureTicket();
    const firstFetch = _createDeferred<GeocodedAddress.T[]>();
    const binding = makeLocationSettingsForTest();
    getFoundMock.mockReturnValueOnce(firstFetch.promise);

    const p1 = CatalogReads.readFoundLocations(ticketA, binding);
    const p2 = CatalogReads.readFoundLocations(ticketA, binding);
    expect(getFoundMock).toHaveBeenCalledTimes(1);

    const rowA = makeFoundLocationForTest({ id: FOUND_LOCATION_ID });
    firstFetch.resolve([rowA]);
    const [r1, r2] = await Promise.all([p1, p2]);
    expect(r1).toBe(r2);
    expect(r1).toEqual([rowA]);

    // Switching owner invalidates ticketA and prevents reusing or deduping A's
    // entry.
    LocationReadScope.onAuthChange("SIGNED_IN", USER_B);
    await expect(CatalogReads.readGeocodingBinding(ticketA)).rejects.toThrow(
      LocationReadScopeError,
    );
  });
});

describe("CatalogReads.readDatasetColumns", () => {
  it("preserves ordinary cache fallback on failure and re-fetches after prefix invalidation", async () => {
    const ids = [LOCATED_DATASET_ID];
    const initial = makeLocatedColumnsForTest();
    const updated = makeLocatedColumnsForTest({
      street: { name: "street_renamed" },
    });
    const getColumnsMock = vi.fn().mockResolvedValueOnce(initial);
    CatalogReads.setDependenciesForTest({ getDatasetColumns: getColumnsMock });
    expect(await CatalogReads.readDatasetColumns(ids)).toEqual(initial);
    await queryClient.invalidateQueries({
      queryKey: [DatasetColumnClient.getClientName()],
      refetchType: "none",
    });
    getColumnsMock.mockRejectedValueOnce(new Error("transient read failure"));
    expect(await CatalogReads.readDatasetColumns(ids)).toEqual(initial);
    getColumnsMock.mockResolvedValueOnce(updated);
    expect(await CatalogReads.readDatasetColumns(ids)).toEqual(updated);
  });

  it("returns undefined instead of invalidated stale cache when allowStaleFallback is false", async () => {
    const ids = [LOCATED_DATASET_ID];
    const strict = { allowStaleFallback: false };
    const initial = makeLocatedColumnsForTest();
    const getColumnsMock = vi.fn().mockResolvedValueOnce(initial);
    CatalogReads.setDependenciesForTest({ getDatasetColumns: getColumnsMock });
    expect(await CatalogReads.readDatasetColumns(ids, strict)).toEqual(initial);
    await queryClient.invalidateQueries({
      queryKey: [DatasetColumnClient.getClientName()],
      refetchType: "none",
    });
    getColumnsMock.mockRejectedValueOnce(new Error("column refetch failed"));
    expect(await CatalogReads.readDatasetColumns(ids, strict)).toBeUndefined();
  });
});

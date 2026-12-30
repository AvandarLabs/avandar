/**
 * Unit tests for `CatalogReads` public query builders, ticket-scoped reads,
 * dataset-only workspace resolution, observer withholding, deduplication, and
 * ordinary dataset column cache fallback.
 */

import { QueryObserver } from "@tanstack/react-query";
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
  LOCATED_WORKSPACE_ID,
  makeFoundLocationForTest,
  makeLocatedColumnsForTest,
  makeLocationSettingsForTest,
} from "@/clients/qetl/QueryMediator/__tests__/datasetLocations.fixtures";
import {
  captureCatalogTestTicket,
  catchRejection,
  createCatalogReadsTestHarness,
  createDeferred,
  makeCatalogTestDataset,
  teardownCatalogReadsTestHarness,
  waitForWebPlatform,
} from "@/clients/qetl/QueryMediator/CatalogReads/__tests__/catalogReadsTestHarness";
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
import type { CatalogReadsTestHarness } from "@/clients/qetl/QueryMediator/CatalogReads/__tests__/catalogReadsTestHarness";

const DATASET_2 = "22222222-2222-4222-8222-222222222202" as Dataset.Id;
const USER_B = "00000000-0000-4000-8000-000000000002" as User.Id;
const STALE_ADVANCE_MS = 7 * 60 * 1000;

let harness: CatalogReadsTestHarness;

function _fetchBinding() {
  return harness.queryClient.fetchQuery(
    CatalogReads.getGeocodingBindingQuery(LOCATED_DATASET_ID),
  );
}

beforeEach(() => {
  harness = createCatalogReadsTestHarness();
});

afterEach(async () => {
  await teardownCatalogReadsTestHarness(harness.queryClient);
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
    const { queryClient, getBindingMock, getFoundMock } = harness;
    const ticket = captureCatalogTestTicket();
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
    vi.spyOn(Date, "now").mockReturnValue(Date.now() + STALE_ADVANCE_MS);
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

  it("rejects when a superseding publication commits to liveQuery before readScopedLocationSnapshot verifies liveProof", async () => {
    const { queryClient, getBindingMock, getFoundMock } = harness;
    let currentNow = 1_700_000_000_000;
    vi.spyOn(Date, "now").mockImplementation(() => {
      return currentNow;
    });
    const ticket = captureCatalogTestTicket();
    const binding1 = makeLocationSettingsForTest({ countryCode: "gb" });
    const binding2 = makeLocationSettingsForTest({
      countryCode: "us",
      updatedAt: "2026-12-20T12:00:00.000Z",
    });
    const origFetchQuery = queryClient.fetchQuery.bind(queryClient);

    // Superseding same-binding authoritative empty found-row refresh before
    // readFoundLocationsWithProof resumes after fetchQuery.
    getFoundMock.mockResolvedValueOnce([makeFoundLocationForTest()]);
    vi.spyOn(queryClient, "fetchQuery").mockImplementationOnce(async (opts) => {
      const staleFound = await origFetchQuery(opts);
      currentNow += STALE_ADVANCE_MS;
      getFoundMock.mockResolvedValueOnce([]);
      await CatalogReads.readFoundLocationsWithProof(ticket, binding1);
      return staleFound;
    });
    await expect(
      CatalogReads.readFoundLocationsWithProof(ticket, binding1),
    ).rejects.toMatchObject({
      name: LocationReadScopeError.name,
      code: "dataset-epoch-mismatch",
    });

    // Superseding binding rebind before readGeocodingBindingWithProof resumes.
    getBindingMock.mockResolvedValueOnce(binding1);
    vi.spyOn(queryClient, "fetchQuery").mockImplementationOnce(async (opts) => {
      const staleBinding = await origFetchQuery(opts);
      currentNow += STALE_ADVANCE_MS;
      getBindingMock.mockResolvedValueOnce(binding2);
      await CatalogReads.readGeocodingBindingWithProof(ticket);
      return staleBinding;
    });
    await expect(
      CatalogReads.readGeocodingBindingWithProof(ticket),
    ).rejects.toMatchObject({
      name: LocationReadScopeError.name,
      code: "dataset-epoch-mismatch",
    });
  });

  it("isolates separate datasets under their own keys and scopes", async () => {
    const ticket1 = captureCatalogTestTicket(LOCATED_DATASET_ID);
    const ticket2 = captureCatalogTestTicket(DATASET_2);
    const binding1 = makeLocationSettingsForTest({
      datasetId: LOCATED_DATASET_ID,
    });
    const binding2 = makeLocationSettingsForTest({
      datasetId: DATASET_2,
      countryCode: "us",
    });
    harness.getBindingMock.mockImplementation(
      async ({ datasetId }: { datasetId: Dataset.Id }) => {
        return datasetId === DATASET_2 ? binding2 : binding1;
      },
    );

    expect(await CatalogReads.readGeocodingBinding(ticket1)).toEqual(binding1);
    expect(await CatalogReads.readGeocodingBinding(ticket2)).toEqual(binding2);
    expect(harness.getBindingMock).toHaveBeenCalledTimes(2);
  });
});

describe("CatalogReads dataset-only authorization and observer gating", () => {
  it("rejects dataset-only builder when dataset read returns missing or mismatched ID, or membership/relations deny", async () => {
    const {
      queryClient,
      getDatasetByIdMock,
      getBindingMock,
      getFoundMock,
      assertMembershipMock,
    } = harness;
    getDatasetByIdMock.mockResolvedValueOnce(undefined);
    await expect(_fetchBinding()).rejects.toBeInstanceOf(
      WorkspaceRelationsDeniedError,
    );
    expect(getBindingMock).not.toHaveBeenCalled();

    getDatasetByIdMock.mockResolvedValueOnce(
      makeCatalogTestDataset({ id: DATASET_2 }),
    );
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
    const { queryClient } = harness;
    const ticket = captureCatalogTestTicket();
    const binding = makeLocationSettingsForTest();
    await CatalogReads.readFoundLocations(ticket, binding);
    const foundKey = GeocodedAddressClient.QueryKeys.getAllByDatasetId({
      datasetId: LOCATED_DATASET_ID,
    });
    expect(queryClient.getQueryData(foundKey)).toHaveLength(1);
    CatalogReads.setDependenciesForTest({ getDatasetById: undefined });
    vi.spyOn(DatasetClient, "getById")
      .mockResolvedValueOnce(undefined)
      .mockResolvedValueOnce(makeCatalogTestDataset());

    const thrown = await catchRejection(_fetchBinding());
    expect(thrown).toBeInstanceOf(WorkspaceRelationsDeniedError);
    expect(String(thrown)).not.toContain("Query data cannot be undefined");
    expect(LocationReadScope.isCurrent(ticket)).toBe(false);
    expect(queryClient.getQueryData(foundKey)).toBeUndefined();
    expect(await _fetchBinding()).toEqual(binding);
  });

  it("preserves transport errors from DatasetClient.getById without converting them to WorkspaceRelationsDeniedError", async () => {
    const ticket = captureCatalogTestTicket();
    const transportError = new Error("network offline");
    vi.spyOn(DatasetClient, "getById").mockRejectedValueOnce(transportError);

    const thrown = await catchRejection(
      authorizeDatasetOnlyLocationRead({
        datasetId: LOCATED_DATASET_ID,
        queryClient: harness.queryClient,
        dependencies: { waitForPlatform: waitForWebPlatform },
      }),
    );
    expect(thrown).toBe(transportError);
    expect(thrown).not.toBeInstanceOf(WorkspaceRelationsDeniedError);
    expect(LocationReadScope.isCurrent(ticket)).toBe(true);
  });

  it("withholds unverified hydrated entries synchronously on QueryObserver mount and fetches verified data", async () => {
    const { queryClient, getBindingMock } = harness;
    const bindingKey = DatasetGeocodingBindingClient.QueryKeys.getByDatasetId({
      datasetId: LOCATED_DATASET_ID,
    });
    const hydrated = makeLocationSettingsForTest({ countryCode: "zz" });
    queryClient.setQueryData(bindingKey, hydrated);

    const deferred = createDeferred<DatasetGeocodingBinding.T | undefined>();
    getBindingMock.mockReturnValueOnce(deferred.promise);

    const observer = new QueryObserver(
      queryClient,
      CatalogReads.getGeocodingBindingQuery(LOCATED_DATASET_ID),
    );
    expect(observer.getCurrentResult().data).toBeUndefined();
    const unsub = observer.subscribe(() => {});
    expect(observer.getCurrentResult().data).toBeUndefined();

    const verified = makeLocationSettingsForTest({ countryCode: "gb" });
    deferred.resolve(verified);
    await vi.waitFor(() => {
      expect(observer.getCurrentResult().data).toEqual(verified);
    });

    LocationReadScope.onAuthChange("SIGNED_OUT", undefined);
    expect(observer.getCurrentResult().data).toBeUndefined();
    unsub();
  });

  it("deduplicates concurrent reads only for identical scopes and isolates a different owner", async () => {
    const ticketA = captureCatalogTestTicket();
    const firstFetch = createDeferred<GeocodedAddress.T[]>();
    const binding = makeLocationSettingsForTest();
    harness.getFoundMock.mockReturnValueOnce(firstFetch.promise);

    const p1 = CatalogReads.readFoundLocations(ticketA, binding);
    const p2 = CatalogReads.readFoundLocations(ticketA, binding);
    expect(harness.getFoundMock).toHaveBeenCalledTimes(1);

    const rowA = makeFoundLocationForTest({ id: FOUND_LOCATION_ID });
    firstFetch.resolve([rowA]);
    const [r1, r2] = await Promise.all([p1, p2]);
    expect(r1).toBe(r2);
    expect(r1).toEqual([rowA]);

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
    await harness.queryClient.invalidateQueries({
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
    await harness.queryClient.invalidateQueries({
      queryKey: [DatasetColumnClient.getClientName()],
      refetchType: "none",
    });
    getColumnsMock.mockRejectedValueOnce(new Error("column refetch failed"));
    expect(await CatalogReads.readDatasetColumns(ids, strict)).toBeUndefined();
  });
});

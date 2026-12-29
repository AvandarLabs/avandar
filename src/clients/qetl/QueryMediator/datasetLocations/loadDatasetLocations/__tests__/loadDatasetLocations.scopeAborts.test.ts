/**
 * Unit and integration tests for `loadDatasetLocations` verifying fail-closed
 * aborts on mismatched or obsolete tickets, lost verified principals,
 * workspace or relation denials, and mid-flight scope revocations.
 */

import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  LOCATED_USER_ID,
  LOCATED_WORKSPACE_ID,
  makeFoundLocationForTest,
  makeLocatedColumnsForTest,
  makeLocationSettingsForTest,
} from "@/clients/qetl/QueryMediator/__tests__/datasetLocations.fixtures";
import { WorkspaceMembershipDeniedError } from "@/clients/qetl/assertWorkspaceMembership/WorkspaceMembershipDeniedError";
import { WorkspaceRelationsDeniedError } from "@/clients/qetl/assertWorkspaceRelations/WorkspaceRelationsDeniedError";
import {
  LocationReadScope,
  LocationReadScopeError,
} from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import {
  BOUND_DATASET_ID,
  createDeferred,
  createLocationCatalogTestHarness,
  FAILED_DATASET_ID,
  OTHER_USER_ID,
  OTHER_WORKSPACE_ID,
  UNBOUND_DATASET_ID,
} from "@/clients/qetl/QueryMediator/datasetLocations/loadDatasetLocations/__tests__/loadDatasetLocations.fixtures";
import { loadDatasetLocations } from "@/clients/qetl/QueryMediator/datasetLocations/loadDatasetLocations/loadDatasetLocations";
import type { DatasetGeocodingBinding } from "$/models/datasets/DatasetGeocodingBinding/DatasetGeocodingBinding";
import type { LocationCatalogTestHarness } from "@/clients/qetl/QueryMediator/datasetLocations/loadDatasetLocations/__tests__/loadDatasetLocations.fixtures";

let harness: LocationCatalogTestHarness;

beforeEach(() => {
  harness = createLocationCatalogTestHarness();
});

afterEach(async () => {
  await harness.cleanup();
});

describe("loadDatasetLocations pre-read scope checks", () => {
  it("aborts before reading when a ticket is revoked, signed out, or mismatched", async () => {
    const datasetRevokedTicket = harness.captureTicket(BOUND_DATASET_ID);
    LocationReadScope.revoke(BOUND_DATASET_ID);

    await expect(
      loadDatasetLocations({
        tickets: { [BOUND_DATASET_ID]: datasetRevokedTicket },
        columns: undefined,
      }),
    ).rejects.toBeInstanceOf(LocationReadScopeError);

    const workspaceRevokedTicket = harness.captureTicket(UNBOUND_DATASET_ID);
    LocationReadScope.revokeWorkspace(LOCATED_WORKSPACE_ID);

    await expect(
      loadDatasetLocations({
        tickets: { [UNBOUND_DATASET_ID]: workspaceRevokedTicket },
        columns: undefined,
      }),
    ).rejects.toBeInstanceOf(LocationReadScopeError);

    const freshTicket = harness.captureTicket(UNBOUND_DATASET_ID);
    await expect(
      loadDatasetLocations({
        tickets: { [BOUND_DATASET_ID]: freshTicket },
        columns: undefined,
      }),
    ).rejects.toBeInstanceOf(LocationReadScopeError);

    const otherWorkspaceTicket = harness.captureTicket(FAILED_DATASET_ID, {
      workspaceId: OTHER_WORKSPACE_ID,
    });
    await expect(
      loadDatasetLocations({
        tickets: {
          [UNBOUND_DATASET_ID]: freshTicket,
          [FAILED_DATASET_ID]: otherWorkspaceTicket,
        },
        columns: undefined,
      }),
    ).rejects.toBeInstanceOf(LocationReadScopeError);

    LocationReadScope.onAuthChange("SIGNED_OUT", null);
    await expect(
      loadDatasetLocations({
        tickets: { [UNBOUND_DATASET_ID]: freshTicket },
        columns: undefined,
      }),
    ).rejects.toBeInstanceOf(LocationReadScopeError);

    expect(harness.bindingCalls).toEqual([]);
    expect(harness.foundCalls).toEqual([]);
  });
});

describe("loadDatasetLocations authorization denials and mid-flight aborts", () => {
  it("aborts on WorkspaceMembershipDeniedError or WorkspaceRelationsDeniedError during reads", async () => {
    const binding = makeLocationSettingsForTest({
      datasetId: BOUND_DATASET_ID,
    });
    const columns = makeLocatedColumnsForTest({ datasetId: BOUND_DATASET_ID });

    harness.getBindingMock.mockRejectedValueOnce(
      new WorkspaceMembershipDeniedError({
        code: "not-a-member",
        workspaceId: binding.workspaceId,
      }),
    );
    await expect(
      loadDatasetLocations({
        tickets: {
          [BOUND_DATASET_ID]: harness.captureTicket(BOUND_DATASET_ID),
        },
        columns,
      }),
    ).rejects.toBeInstanceOf(WorkspaceMembershipDeniedError);

    harness.getBindingMock.mockResolvedValueOnce(binding);
    harness.getFoundMock.mockRejectedValueOnce(
      new WorkspaceRelationsDeniedError({
        workspaceId: binding.workspaceId,
        deniedDatasetIds: [BOUND_DATASET_ID],
      }),
    );
    await expect(
      loadDatasetLocations({
        tickets: {
          [BOUND_DATASET_ID]: harness.captureTicket(BOUND_DATASET_ID),
        },
        columns,
      }),
    ).rejects.toBeInstanceOf(WorkspaceRelationsDeniedError);
  });

  it("aborts when the verified principal changes or signs out mid-flight", async () => {
    const binding = makeLocationSettingsForTest({
      datasetId: BOUND_DATASET_ID,
    });
    const columns = makeLocatedColumnsForTest({ datasetId: BOUND_DATASET_ID });
    const deferredUnbound = createDeferred<
      DatasetGeocodingBinding.T | undefined
    >();
    harness.getBindingMock.mockImplementation(({ datasetId }) => {
      return datasetId === BOUND_DATASET_ID
        ? Promise.resolve(binding)
        : deferredUnbound.promise;
    });
    harness.getFoundMock.mockResolvedValue([
      makeFoundLocationForTest({ datasetId: BOUND_DATASET_ID }),
    ]);

    const pendingSwitch = loadDatasetLocations({
      tickets: {
        [BOUND_DATASET_ID]: harness.captureTicket(BOUND_DATASET_ID),
        [UNBOUND_DATASET_ID]: harness.captureTicket(UNBOUND_DATASET_ID),
      },
      columns,
    });
    LocationReadScope.onAuthChange("SIGNED_IN", OTHER_USER_ID);
    deferredUnbound.resolve(undefined);

    await expect(pendingSwitch).rejects.toBeInstanceOf(LocationReadScopeError);

    LocationReadScope.onAuthChange("SIGNED_IN", LOCATED_USER_ID);
    const deferredError = createDeferred<
      DatasetGeocodingBinding.T | undefined
    >();
    harness.getBindingMock.mockImplementationOnce(() => {
      return deferredError.promise;
    });
    const pendingSignOut = loadDatasetLocations({
      tickets: { [BOUND_DATASET_ID]: harness.captureTicket(BOUND_DATASET_ID) },
      columns,
    });
    LocationReadScope.onAuthChange("SIGNED_OUT", null);
    deferredError.reject(new Error("transport error during sign-out"));

    await expect(pendingSignOut).rejects.toBeInstanceOf(LocationReadScopeError);
  });

  it("aborts when one dataset ticket is revoked while a sibling read is still pending", async () => {
    const binding = makeLocationSettingsForTest({
      datasetId: BOUND_DATASET_ID,
    });
    const columns = makeLocatedColumnsForTest({ datasetId: BOUND_DATASET_ID });
    const deferredSibling = createDeferred<
      DatasetGeocodingBinding.T | undefined
    >();
    harness.getBindingMock.mockImplementation(({ datasetId }) => {
      return datasetId === BOUND_DATASET_ID
        ? Promise.resolve(binding)
        : deferredSibling.promise;
    });
    harness.getFoundMock.mockResolvedValue([
      makeFoundLocationForTest({ datasetId: BOUND_DATASET_ID }),
    ]);

    const pending = loadDatasetLocations({
      tickets: {
        [BOUND_DATASET_ID]: harness.captureTicket(BOUND_DATASET_ID),
        [UNBOUND_DATASET_ID]: harness.captureTicket(UNBOUND_DATASET_ID),
      },
      columns,
    });
    LocationReadScope.revoke(BOUND_DATASET_ID);
    deferredSibling.resolve(undefined);

    await expect(pending).rejects.toBeInstanceOf(LocationReadScopeError);
  });
});

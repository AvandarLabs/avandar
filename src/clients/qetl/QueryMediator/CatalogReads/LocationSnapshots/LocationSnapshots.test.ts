/**
 * Unit tests for `LocationSnapshots` binding revisions, snapshot validation
 * and freezing, WeakMap proof tracking, and QueryCache lifecycle invalidation.
 */

import { QueryClient } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DatasetColumnClient } from "@/clients/datasets/DatasetColumnClient";
import { DatasetGeocodingBindingClient } from "@/clients/datasets/DatasetGeocodingBindingClient/DatasetGeocodingBindingClient";
import { GeocodedAddressClient } from "@/clients/datasets/GeocodedAddressClient/GeocodedAddressClient";
import { DatasetDuckDbCoordinator } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import {
  FOUND_LOCATION_ID,
  LOCATED_CITY_COLUMN_ID,
  LOCATED_DATASET_ID,
  LOCATED_LATITUDE_COLUMN_ID,
  LOCATED_LONGITUDE_COLUMN_ID,
  LOCATED_MATCH_COLUMN_ID,
  LOCATED_STREET_COLUMN_ID,
  LOCATED_USER_ID,
  LOCATED_WORKSPACE_ID,
  makeFoundLocationForTest,
  makeLocationSettingsForTest,
} from "@/clients/qetl/QueryMediator/__tests__/datasetLocations.fixtures";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import {
  getGeocodingBindingRevision,
  isLocationAuthDeniedError,
  LocationAuthDeniedError,
  LocationSnapshots,
} from "@/clients/qetl/QueryMediator/CatalogReads/LocationSnapshots/LocationSnapshots";
import { QueryableRelationColumns } from "@/clients/qetl/QueryMediator/QueryableRelationColumns/QueryableRelationColumns";
import type { Dashboard } from "$/models/Dashboard/Dashboard";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { GeocodedAddress } from "$/models/datasets/GeocodedAddress/GeocodedAddress";
import type { Workspace } from "$/models/Workspace/Workspace";

const OTHER_DATASET_ID = "22222222-2222-4222-8222-222222222299" as Dataset.Id;
const OTHER_WORKSPACE_ID =
  "11111111-1111-4111-8111-111111111199" as Workspace.Id;
const OTHER_COLUMN_ID =
  "33333333-3333-4333-8333-333333333399" as DatasetColumn.Id;
const SECOND_ROW_ID =
  "55555555-5555-4555-8555-555555555502" as GeocodedAddress.Id;
const PUBLIC_OWNER = {
  bucket: "published" as const,
  dashboardId: "66666666-6666-4666-8666-666666666666" as Dashboard.Id,
  snapshotRevision: "77777777-7777-4777-8777-777777777777",
};

let queryClient: QueryClient;

beforeEach(() => {
  queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false, staleTime: 6 * 60 * 1000 },
    },
  });
  LocationReadScope.resetForTest();
  LocationSnapshots.resetForTest();
  QueryableRelationColumns.clear();
  DatasetDuckDbCoordinator.clearPublicSnapshotDatasetOwner(LOCATED_DATASET_ID);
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
  LocationReadScope.onAuthChange("SIGNED_IN", LOCATED_USER_ID);
  LocationSnapshots.ensureObserved(queryClient);
});

afterEach(async () => {
  await LocationReadScope.flushPendingCleanups();
  LocationSnapshots.resetForTest();
  LocationReadScope.resetForTest();
  QueryableRelationColumns.clear();
  DatasetDuckDbCoordinator.clearPublicSnapshotDatasetOwner(LOCATED_DATASET_ID);
  queryClient.clear();
});

describe("getGeocodingBindingRevision", () => {
  it("returns null for an absent binding", () => {
    expect(getGeocodingBindingRevision(null)).toBeNull();
    expect(getGeocodingBindingRevision(undefined)).toBeNull();
  });

  it("changes revision when any tuple field or address column order changes even with the same binding ID", () => {
    const base = makeLocationSettingsForTest();
    const baseRevision = getGeocodingBindingRevision(base);
    expect(baseRevision.length).toBeGreaterThan(0);
    expect(getGeocodingBindingRevision({ ...base })).toBe(baseRevision);

    const variants = [
      makeLocationSettingsForTest({ updatedAt: "2026-12-20T11:00:00.000Z" }),
      makeLocationSettingsForTest({
        addressColumnIds: [LOCATED_CITY_COLUMN_ID, LOCATED_STREET_COLUMN_ID],
      }),
      makeLocationSettingsForTest({
        addressColumnIds: [LOCATED_STREET_COLUMN_ID],
      }),
      makeLocationSettingsForTest({ countryCode: "us" }),
      makeLocationSettingsForTest({ language: "fr" }),
      makeLocationSettingsForTest({ latitudeColumnId: OTHER_COLUMN_ID }),
      makeLocationSettingsForTest({ longitudeColumnId: OTHER_COLUMN_ID }),
      makeLocationSettingsForTest({ matchColumnId: OTHER_COLUMN_ID }),
    ];

    variants.forEach((variant) => {
      expect(variant.id).toBe(base.id);
      expect(getGeocodingBindingRevision(variant)).not.toBe(baseRevision);
    });
  });

  it("produces equal revisions through the module helper", () => {
    const binding = makeLocationSettingsForTest();
    expect(LocationSnapshots.getBindingRevision(binding)).toBe(
      getGeocodingBindingRevision(binding),
    );
  });
});

describe("LocationSnapshots validation and freezing", () => {
  it("freezes a valid binding and its address column list", () => {
    const ticket = LocationReadScope.capture({
      userId: LOCATED_USER_ID,
      workspaceId: LOCATED_WORKSPACE_ID,
      datasetId: LOCATED_DATASET_ID,
    });
    const binding = makeLocationSettingsForTest();
    const frozen = LocationSnapshots.validateAndFreezeBinding({
      binding,
      ticket,
    });

    expect(frozen).toEqual(binding);
    expect(Object.isFrozen(frozen)).toBe(true);
    expect(Object.isFrozen(frozen?.addressColumnIds)).toBe(true);
    expect(
      LocationSnapshots.validateAndFreezeBinding({
        binding: undefined,
        ticket,
      }),
    ).toBeNull();
  });

  it("rejects bindings with mismatched dataset, workspace, or invalid column lists", () => {
    const ticket = LocationReadScope.capture({
      userId: LOCATED_USER_ID,
      workspaceId: LOCATED_WORKSPACE_ID,
      datasetId: LOCATED_DATASET_ID,
    });
    const invalidBindings = [
      makeLocationSettingsForTest({ datasetId: OTHER_DATASET_ID }),
      makeLocationSettingsForTest({ workspaceId: OTHER_WORKSPACE_ID }),
      makeLocationSettingsForTest({ addressColumnIds: [] }),
      makeLocationSettingsForTest({
        addressColumnIds: [LOCATED_STREET_COLUMN_ID, LOCATED_STREET_COLUMN_ID],
      }),
      makeLocationSettingsForTest({
        addressColumnIds: [LOCATED_LATITUDE_COLUMN_ID],
      }),
      makeLocationSettingsForTest({
        addressColumnIds: [LOCATED_LONGITUDE_COLUMN_ID],
      }),
      makeLocationSettingsForTest({
        addressColumnIds: [LOCATED_MATCH_COLUMN_ID],
      }),
      makeLocationSettingsForTest({ countryCode: "  " }),
    ];

    invalidBindings.forEach((binding) => {
      expect(() => {
        LocationSnapshots.validateAndFreezeBinding({ binding, ticket });
      }).toThrow("Failed to read location settings");
    });
  });

  it("freezes valid found rows and rejects foreign scope, invalid fields, or duplicate address keys", () => {
    const ticket = LocationReadScope.capture({
      userId: LOCATED_USER_ID,
      workspaceId: LOCATED_WORKSPACE_ID,
      datasetId: LOCATED_DATASET_ID,
    });
    const binding = makeLocationSettingsForTest();
    const row1 = makeFoundLocationForTest({
      id: FOUND_LOCATION_ID,
      addressKey: "10 downing st",
    });
    const row2 = makeFoundLocationForTest({
      id: SECOND_ROW_ID,
      addressKey: "221b baker st",
    });

    const frozen = LocationSnapshots.validateAndFreezeFoundLocations({
      rows: [row1, row2],
      ticket,
      binding,
    });
    expect(Object.isFrozen(frozen)).toBe(true);
    expect(Object.isFrozen(frozen[0])).toBe(true);
    expect(frozen).toEqual([row1, row2]);

    expect(() => {
      LocationSnapshots.validateAndFreezeFoundLocations({
        rows: [row1, { ...row2, addressKey: row1.addressKey }],
        ticket,
        binding,
      });
    }).toThrow("Found location rows contain duplicate address keys");

    expect(() => {
      LocationSnapshots.validateAndFreezeFoundLocations({
        rows: [{ ...row1, datasetId: OTHER_DATASET_ID }],
        ticket,
        binding,
      });
    }).toThrow("Failed to read found locations");

    expect(() => {
      LocationSnapshots.validateAndFreezeFoundLocations({
        rows: [{ ...row1, workspaceId: OTHER_WORKSPACE_ID }],
        ticket,
        binding,
      });
    }).toThrow("Failed to read found locations");

    expect(() => {
      LocationSnapshots.validateAndFreezeFoundLocations({
        rows: [{ ...row1, latitude: 120 }],
        ticket,
        binding,
      });
    }).toThrow("Failed to read found locations");
  });
});

describe("LocationSnapshots QueryCache invalidation observation", () => {
  it("invalidates projections on exact and prefix invalidations for binding, found, and dataset columns without disturbing public owners", async () => {
    const bindingKey = DatasetGeocodingBindingClient.QueryKeys.getByDatasetId({
      datasetId: LOCATED_DATASET_ID,
    });
    const foundKey = GeocodedAddressClient.QueryKeys.getAllByDatasetId({
      datasetId: LOCATED_DATASET_ID,
    });
    const columnsKey = DatasetColumnClient.QueryKeys.getAll({
      where: { dataset_id: { in: [LOCATED_DATASET_ID] } },
    });

    queryClient.setQueryData(bindingKey, makeLocationSettingsForTest());
    queryClient.setQueryData(foundKey, [makeFoundLocationForTest()]);
    queryClient.setQueryData(columnsKey, []);

    QueryableRelationColumns.remember({
      datasetId: LOCATED_DATASET_ID,
      columns: "all",
      staleAt: undefined,
      projectionKey: "p1",
    });
    await queryClient.invalidateQueries({
      queryKey: [DatasetGeocodingBindingClient.getClientName()],
      refetchType: "none",
    });
    expect(QueryableRelationColumns.isReloadRequired(LOCATED_DATASET_ID)).toBe(
      true,
    );
    expect(queryClient.getQueryData(foundKey)).toBeUndefined();

    QueryableRelationColumns.remember({
      datasetId: LOCATED_DATASET_ID,
      columns: "all",
      staleAt: undefined,
      projectionKey: "p2",
    });
    queryClient.setQueryData(foundKey, [makeFoundLocationForTest()]);
    await queryClient.invalidateQueries({
      queryKey: [GeocodedAddressClient.getClientName()],
      refetchType: "none",
    });
    expect(QueryableRelationColumns.isReloadRequired(LOCATED_DATASET_ID)).toBe(
      true,
    );

    QueryableRelationColumns.remember({
      datasetId: LOCATED_DATASET_ID,
      columns: "all",
      staleAt: undefined,
      projectionKey: "p3",
    });
    await queryClient.invalidateQueries({
      queryKey: [DatasetColumnClient.getClientName()],
      refetchType: "none",
    });
    expect(QueryableRelationColumns.isReloadRequired(LOCATED_DATASET_ID)).toBe(
      true,
    );

    // Public snapshot ownership stays protected when workspace queries
    // invalidate.
    DatasetDuckDbCoordinator.setPublicSnapshotDatasetOwner({
      datasetId: LOCATED_DATASET_ID,
      owner: PUBLIC_OWNER,
    });
    queryClient.setQueryData(bindingKey, makeLocationSettingsForTest());
    await queryClient.invalidateQueries({
      queryKey: bindingKey,
      refetchType: "none",
    });
    expect(QueryableRelationColumns.isReloadRequired(LOCATED_DATASET_ID)).toBe(
      false,
    );
  });

  it("normalizes status-only HTTP 401 and 403 errors into PII-free LocationAuthDeniedError for both binding and found kinds", () => {
    const cases = [
      {
        kind: "binding" as const,
        status: 401 as const,
        expectedMessage: "Failed to read location settings",
        raw: Object.assign(new Error("Unauthorized 221B Baker St"), {
          status: 401,
          details: "secret-detail",
          hint: "secret-hint",
        }),
      },
      {
        kind: "binding" as const,
        status: 403 as const,
        expectedMessage: "Failed to read location settings",
        raw: new Error("outer wrapper", {
          cause: { statusCode: 403, details: "secret-detail" },
        }),
      },
      {
        kind: "found" as const,
        status: 401 as const,
        expectedMessage: "Failed to read found locations",
        raw: Object.assign(new Error("Unauthorized 221B Baker St"), {
          status: 401,
          code: "PGRST301",
          details: "secret-detail",
        }),
        expectedCode: "PGRST301",
      },
      {
        kind: "found" as const,
        status: 403 as const,
        expectedMessage: "Failed to read found locations",
        raw: Object.assign(new Error("Forbidden 221B Baker St"), {
          status: 403,
          hint: "secret-hint",
        }),
      },
    ];

    cases.forEach(({ kind, status, expectedMessage, raw, expectedCode }) => {
      const normalized = LocationSnapshots.normalizeError({ error: raw, kind });
      expect(isLocationAuthDeniedError(normalized)).toBe(true);
      expect(normalized).toBeInstanceOf(LocationAuthDeniedError);
      expect(normalized).toMatchObject({
        name: "LocationAuthDeniedError",
        message: expectedMessage,
        status,
      });
      expect((normalized as { code?: string }).code).toBe(expectedCode);
      expect(normalized).not.toHaveProperty("cause");
      expect(normalized).not.toHaveProperty("details");
      expect(normalized).not.toHaveProperty("hint");
      expect(JSON.stringify(normalized)).not.toContain("221B");
      expect(JSON.stringify(normalized)).not.toContain("secret");
    });

    const serverError = LocationSnapshots.normalizeError({
      error: Object.assign(new Error("Server error"), { status: 500 }),
      kind: "found",
    });
    expect(serverError.name).toBe("Error");
    expect(serverError.message).toBe("Failed to read found locations");
    expect(serverError).not.toHaveProperty("status");
  });
});

/**
 * Characterization tests for `probeRelationCache` in `getRelationSources.ts`.
 * Split out from `getRelationSources.characterization.test.ts`: this suite
 * never touches that file's per-source-type client mocks, only the DuckDB
 * table listing and the queryable-column memory.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DatasetDuckDbCoordinator } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import {
  LOCATED_CITY_COLUMN_ID,
  LOCATED_DATASET_ID,
  LOCATED_STREET_COLUMN_ID,
  LOCATED_USER_ID,
  LOCATED_WORKSPACE_ID,
  makeFoundLocationForTest,
  makeLocatedColumnsForTest,
  makeLocationSettingsForTest,
} from "@/clients/qetl/QueryMediator/__tests__/datasetLocations.fixtures";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { getDatasetLocationColumns } from "@/clients/qetl/QueryMediator/datasetLocations/getDatasetLocationColumns/getDatasetLocationColumns";
import { LocationLookup } from "@/clients/qetl/QueryMediator/datasetLocations/LocationLookup/LocationLookup";
import { LocationProjectionKey } from "@/clients/qetl/QueryMediator/datasetLocations/LocationProjectionKey/LocationProjectionKey";
import { QueryableRelationColumns } from "@/clients/qetl/QueryMediator/QueryableRelationColumns/QueryableRelationColumns";
import { getProjectionKey } from "@/clients/qetl/QueryMediator/relationLoading/getColumnReplacementsFromColumns/getColumnReplacementsFromColumns";
import type { Dashboard } from "$/models/Dashboard/Dashboard";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { User } from "$/models/User/User";

const MISSING_ID = "66666666-6666-4666-8666-666666666666" as Dataset.Id;
const LOADED_ID = "77777777-7777-4777-8777-777777777777" as Dataset.Id;
const DASHBOARD_ID = "88888888-8888-4888-8888-888888888888" as Dashboard.Id;
const OTHER_USER_ID = "00000000-0000-4000-8000-000000000002" as User.Id;

const { getTableOrViewNamesMock } = vi.hoisted(() => {
  return { getTableOrViewNamesMock: vi.fn() };
});

vi.mock("@/clients/DuckDbClient/DuckDbClient", () => {
  return { DuckDbClient: { getTableOrViewNames: getTableOrViewNamesMock } };
});

function _captureLocatedTicket() {
  LocationReadScope.onAuthChange("SIGNED_IN", LOCATED_USER_ID);
  return LocationReadScope.capture({
    userId: LOCATED_USER_ID,
    workspaceId: LOCATED_WORKSPACE_ID,
    datasetId: LOCATED_DATASET_ID,
  });
}

function _buildLocatedProjectionKey(
  overrides: Partial<
    Parameters<typeof LocationProjectionKey.fromDatasetSnapshot>[0]
  >,
): string | undefined {
  return LocationProjectionKey.fromDatasetSnapshot({
    baseProjectionKey: getProjectionKey([]),
    locationState: "ready",
    binding: makeLocationSettingsForTest(),
    stamp: "stamp-1",
    ticket: undefined,
    workspaceEpoch: 0,
    loadState: "joined",
    ...overrides,
  });
}

async function _probeLocatedKey(key?: string): Promise<Dataset.Id[]> {
  const { probeRelationCache } =
    await import("@/clients/qetl/QueryMediator/getRelationSources");
  return key === undefined
    ? await probeRelationCache([LOCATED_DATASET_ID])
    : await probeRelationCache(
        [LOCATED_DATASET_ID],
        {},
        { [LOCATED_DATASET_ID]: key },
      );
}

beforeEach(() => {
  vi.clearAllMocks();
  QueryableRelationColumns.clear();
  LocationReadScope.resetForTest();
  DatasetDuckDbCoordinator.clearPublicSnapshotDatasetOwner(LOADED_ID);
  DatasetDuckDbCoordinator.clearPublicSnapshotDatasetOwner(LOCATED_DATASET_ID);
  getTableOrViewNamesMock.mockResolvedValue([]);
});

afterEach(() => {
  LocationReadScope.resetForTest();
  DatasetDuckDbCoordinator.clearPublicSnapshotDatasetOwner(LOADED_ID);
  DatasetDuckDbCoordinator.clearPublicSnapshotDatasetOwner(LOCATED_DATASET_ID);
});

describe("probeRelationCache", () => {
  it("returns an empty array without calling any client for an empty request", async () => {
    const { probeRelationCache } =
      await import("@/clients/qetl/QueryMediator/getRelationSources");

    const result = await probeRelationCache([]);

    expect(result).toEqual([]);
    expect(getTableOrViewNamesMock).not.toHaveBeenCalled();
  });

  it("returns only the dependencies not already loaded as DuckDB tables", async () => {
    getTableOrViewNamesMock.mockResolvedValue([LOADED_ID]);

    const { probeRelationCache } =
      await import("@/clients/qetl/QueryMediator/getRelationSources");
    const result = await probeRelationCache([LOADED_ID, MISSING_ID]);

    expect(result).toEqual([MISSING_ID]);
  });

  it("treats a present table as a miss when its loaded columns do not cover the request", async () => {
    getTableOrViewNamesMock.mockResolvedValue([LOADED_ID]);
    QueryableRelationColumns.remember({
      datasetId: LOADED_ID,
      columns: ["a"],
      staleAt: undefined,
    });

    const { probeRelationCache } =
      await import("@/clients/qetl/QueryMediator/getRelationSources");
    const result = await probeRelationCache([LOADED_ID], {
      [LOADED_ID]: ["a", "b"],
    });

    expect(result).toEqual([LOADED_ID]);
  });

  it("still serves a present table whose loaded columns cover the request", async () => {
    getTableOrViewNamesMock.mockResolvedValue([LOADED_ID]);
    QueryableRelationColumns.remember({
      datasetId: LOADED_ID,
      columns: ["a", "b"],
      staleAt: undefined,
    });

    const { probeRelationCache } =
      await import("@/clients/qetl/QueryMediator/getRelationSources");
    const result = await probeRelationCache([LOADED_ID], {
      [LOADED_ID]: ["a"],
    });

    expect(result).toEqual([]);
  });

  it("treats a loaded table as a miss once its stale-at time has passed, so a live source is acquired again", async () => {
    getTableOrViewNamesMock.mockResolvedValue([LOADED_ID]);
    QueryableRelationColumns.remember({
      datasetId: LOADED_ID,
      columns: "all",
      staleAt: Date.now() - 1,
    });

    const { probeRelationCache } =
      await import("@/clients/qetl/QueryMediator/getRelationSources");
    const result = await probeRelationCache([LOADED_ID]);

    expect(result).toEqual([LOADED_ID]);
  });

  it("treats a loaded table as a miss when its view was built with another projection", async () => {
    getTableOrViewNamesMock.mockResolvedValue([LOADED_ID]);
    QueryableRelationColumns.remember({
      datasetId: LOADED_ID,
      columns: "all",
      staleAt: undefined,
      projectionKey: "before-the-code-list-changed",
    });

    const { probeRelationCache } =
      await import("@/clients/qetl/QueryMediator/getRelationSources");
    const result = await probeRelationCache(
      [LOADED_ID],
      {},
      { [LOADED_ID]: "after-the-code-list-changed" },
    );

    expect(result).toEqual([LOADED_ID]);
  });

  it("serves a loaded table whose projection key matches", async () => {
    getTableOrViewNamesMock.mockResolvedValue([LOADED_ID]);
    QueryableRelationColumns.remember({
      datasetId: LOADED_ID,
      columns: "all",
      staleAt: undefined,
      projectionKey: "same",
    });

    const { probeRelationCache } =
      await import("@/clients/qetl/QueryMediator/getRelationSources");
    const result = await probeRelationCache(
      [LOADED_ID],
      {},
      {
        [LOADED_ID]: "same",
      },
    );

    expect(result).toEqual([]);
  });

  it("treats a table loaded outside the recorder as a miss once its dataset needs a projection", async () => {
    // An upload's transcode loads the table as stored and records nothing.
    getTableOrViewNamesMock.mockResolvedValue([LOADED_ID]);

    const { probeRelationCache } =
      await import("@/clients/qetl/QueryMediator/getRelationSources");
    const result = await probeRelationCache(
      [LOADED_ID],
      {},
      { [LOADED_ID]: "a-conversion" },
    );

    expect(result).toEqual([LOADED_ID]);
  });

  it("serves a table loaded outside the recorder while its dataset needs no projection", async () => {
    getTableOrViewNamesMock.mockResolvedValue([LOADED_ID]);

    const { probeRelationCache } =
      await import("@/clients/qetl/QueryMediator/getRelationSources");
    const result = await probeRelationCache(
      [LOADED_ID],
      {},
      { [LOADED_ID]: getProjectionKey([]) },
    );

    expect(result).toEqual([]);
  });

  it("forces reload for a workspace dataset marked reloadRequired but never for an active valid public snapshot", async () => {
    getTableOrViewNamesMock.mockResolvedValue([LOADED_ID]);
    QueryableRelationColumns.markReloadRequired(LOADED_ID);

    const { probeRelationCache } =
      await import("@/clients/qetl/QueryMediator/getRelationSources");
    await expect(probeRelationCache([LOADED_ID])).resolves.toEqual([LOADED_ID]);

    DatasetDuckDbCoordinator.setPublicSnapshotDatasetOwner({
      datasetId: LOADED_ID,
      owner: {
        bucket: "published",
        dashboardId: DASHBOARD_ID,
        snapshotRevision: "99999999-9999-4999-8999-999999999999",
      },
    });
    // Even if a stale workspace reloadRequired flag is still set, an active
    // valid public snapshot must stay a queryable hit.
    QueryableRelationColumns.markReloadRequired(LOADED_ID);
    await expect(probeRelationCache([LOADED_ID])).resolves.toEqual([]);
  });

  it("matches identical composed location projection keys and misses when revision, stamp, load state, or scope changes", async () => {
    const ticket = _captureLocatedTicket();
    const binding = makeLocationSettingsForTest();
    const locationColumns = getDatasetLocationColumns({
      binding,
      columns: makeLocatedColumnsForTest(),
    })!;
    const stampV1 = LocationLookup.buildStamp({
      binding,
      locationColumns,
      addresses: [makeFoundLocationForTest()],
    });
    const keyV1 = _buildLocatedProjectionKey({
      binding,
      stamp: stampV1,
      ticket,
    })!;
    const changedKeys = [
      _buildLocatedProjectionKey({
        binding,
        stamp: LocationLookup.buildStamp({
          binding,
          locationColumns,
          addresses: [],
        }),
        ticket,
      })!,
      _buildLocatedProjectionKey({
        binding: makeLocationSettingsForTest({
          addressColumnIds: [LOCATED_CITY_COLUMN_ID, LOCATED_STREET_COLUMN_ID],
        }),
        stamp: stampV1,
        ticket,
      })!,
      _buildLocatedProjectionKey({
        binding,
        stamp: stampV1,
        ticket,
        loadState: "missing-inputs",
      })!,
    ];

    expect(LocationProjectionKey.isLocationKey(keyV1)).toBe(true);
    expect(keyV1).not.toBe(getProjectionKey([]));

    getTableOrViewNamesMock.mockResolvedValue([LOCATED_DATASET_ID]);
    QueryableRelationColumns.remember({
      datasetId: LOCATED_DATASET_ID,
      columns: "all",
      staleAt: undefined,
      projectionKey: keyV1,
      locationTicket: ticket,
    });

    await expect(_probeLocatedKey(keyV1)).resolves.toEqual([]);
    const results = await Promise.all(changedKeys.map(_probeLocatedKey));
    expect(results).toEqual([
      [LOCATED_DATASET_ID],
      [LOCATED_DATASET_ID],
      [LOCATED_DATASET_ID],
    ]);
  });

  it("uses explicit unread markers, keeps exact unbound base key, and misses on missing key or scope change while isolating public snapshots", async () => {
    const ticket = _captureLocatedTicket();
    const baseProjectionKey = getProjectionKey([
      { originalName: "street", alias: "street_name" },
    ]);
    const joinedKey = _buildLocatedProjectionKey({
      baseProjectionKey,
      ticket,
    })!;
    const degradedKeys = (
      ["unread-settings", "unread-rows", "broken"] as const
    ).map((locationState) => {
      return _buildLocatedProjectionKey({
        baseProjectionKey,
        locationState,
        binding:
          locationState === "unread-settings"
            ? undefined
            : makeLocationSettingsForTest(),
        stamp: undefined,
        ticket,
        loadState: undefined,
      });
    });
    const unboundKey = _buildLocatedProjectionKey({
      baseProjectionKey,
      locationState: "unbound",
      binding: undefined,
      stamp: undefined,
      ticket,
      loadState: undefined,
    });

    degradedKeys.forEach((key) => {
      expect(key).toBeDefined();
    });
    expect(unboundKey).toBe(baseProjectionKey);

    getTableOrViewNamesMock.mockResolvedValue([LOCATED_DATASET_ID]);
    QueryableRelationColumns.remember({
      datasetId: LOCATED_DATASET_ID,
      columns: "all",
      staleAt: undefined,
      projectionKey: joinedKey,
      locationTicket: ticket,
    });

    const { probeRelationCache } =
      await import("@/clients/qetl/QueryMediator/getRelationSources");
    const misses = await Promise.all([
      ...degradedKeys.map((key) => {
        return _probeLocatedKey(key!);
      }),
      _probeLocatedKey(unboundKey!),
      _probeLocatedKey(),
      probeRelationCache([LOCATED_DATASET_ID], {}, {}),
    ]);
    misses.forEach((result) => {
      expect(result).toEqual([LOCATED_DATASET_ID]);
    });

    LocationReadScope.onAuthChange("SIGNED_IN", OTHER_USER_ID);
    await expect(_probeLocatedKey(joinedKey)).resolves.toEqual([
      LOCATED_DATASET_ID,
    ]);
    DatasetDuckDbCoordinator.setPublicSnapshotDatasetOwner({
      datasetId: LOCATED_DATASET_ID,
      owner: {
        bucket: "published",
        dashboardId: DASHBOARD_ID,
        snapshotRevision: "99999999-9999-4999-8999-999999999999",
      },
    });
    await expect(_probeLocatedKey()).resolves.toEqual([]);
  });
});

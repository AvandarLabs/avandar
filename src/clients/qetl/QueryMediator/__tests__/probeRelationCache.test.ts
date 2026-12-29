/**
 * Characterization tests for `probeRelationCache` in `getRelationSources.ts`.
 * Split out from `getRelationSources.characterization.test.ts`: this suite
 * never touches that file's per-source-type client mocks, only the DuckDB
 * table listing and the queryable-column memory.
 */

import { beforeEach, describe, expect, it, vi } from "vitest";
import { DatasetDuckDbCoordinator } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import { QueryableRelationColumns } from "@/clients/qetl/QueryMediator/QueryableRelationColumns/QueryableRelationColumns";
import { getProjectionKey } from "@/clients/qetl/QueryMediator/relationLoading/getColumnReplacementsFromColumns/getColumnReplacementsFromColumns";
import type { Dashboard } from "$/models/Dashboard/Dashboard";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";

const MISSING_ID = "66666666-6666-4666-8666-666666666666" as Dataset.Id;
const LOADED_ID = "77777777-7777-4777-8777-777777777777" as Dataset.Id;
const DASHBOARD_ID = "88888888-8888-4888-8888-888888888888" as Dashboard.Id;

const { getTableOrViewNamesMock } = vi.hoisted(() => {
  return { getTableOrViewNamesMock: vi.fn() };
});

vi.mock("@/clients/DuckDbClient/DuckDbClient", () => {
  return { DuckDbClient: { getTableOrViewNames: getTableOrViewNamesMock } };
});

beforeEach(() => {
  vi.clearAllMocks();
  QueryableRelationColumns.clear();
  DatasetDuckDbCoordinator.clearPublicSnapshotDatasetOwner(LOADED_ID);
  getTableOrViewNamesMock.mockResolvedValue([]);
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
});

/** Ending access at a chosen step of a located publication. */
import { expect, vi } from "vitest";
import {
  DEFAULT_SETTINGS,
  LIMITED_SETTINGS,
} from "@/clients/__tests__/dashboardLocatedPublication.fixtures";
import { locatedPublicationMocks as mocks } from "@/clients/__tests__/dashboardLocatedPublication.mocks";
import { LOCATED_WORKSPACE_ID } from "@/clients/qetl/QueryMediator/__tests__/datasetLocations.fixtures";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { WorkspaceQuerySession } from "@/clients/qetl/WorkspaceQuerySession/WorkspaceQuerySession";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { Mock } from "vitest";

/** Publish settings with and without limits. */
export const LIMITS = [
  { limits: "without limits", settings: DEFAULT_SETTINGS },
  { limits: "with limits", settings: LIMITED_SETTINGS },
] as const;

/** The refusals that end access: to the session, and to one dataset. */
export const STATUSES = [401, 403] as const;

/** Has the server refuse another query that names only `datasetId`. */
export async function _endAccess(
  options: Readonly<{ datasetId: Dataset.Id; status: 401 | 403 }>,
): Promise<void> {
  const { datasetId, status } = options;
  const isAccessCurrent = LocationReadScope.captureCurrentCheck([datasetId]);
  mocks.datasets.mockRejectedValueOnce(
    Object.assign(new Error("refused"), { status }),
  );
  await expect(
    WorkspaceQuerySession.runQuery({
      workspaceId: LOCATED_WORKSPACE_ID,
      rawSql: `SELECT * FROM "${datasetId}"`,
    }),
  ).rejects.toThrow();
  expect(isAccessCurrent()).toBe(false);
}

/** Has the server answer that the person is not in the workspace any more. */
export async function _removeMembership(): Promise<void> {
  const epoch = LocationReadScope.getWorkspaceEpoch(LOCATED_WORKSPACE_ID);
  mocks.workspaces.mockResolvedValueOnce([]);
  await expect(
    WorkspaceQuerySession.runQuery({
      workspaceId: LOCATED_WORKSPACE_ID,
      rawSql: "SELECT 1",
    }),
  ).rejects.toThrow();
  expect(LocationReadScope.getWorkspaceEpoch(LOCATED_WORKSPACE_ID)).toBe(
    epoch + 1,
  );
}

/**
 * The steps of a publish, in order. It reads `publishSettings` only when it is
 * given none, `map` while it loads what the maps are compiled from, and
 * `columns` before it reads any chart's rows.
 */
type PublishStep =
  | "dashboard"
  | "slug"
  | "publishSettings"
  | "map"
  | "columns"
  | "mapSalt"
  | "claim"
  | "uploadDataset"
  | "uploadMap"
  | "reconcile";

/** Runs `change` once, before `step` of the publish does its own work. */
export function _changeBefore(
  step: PublishStep,
  change: () => Promise<void>,
): Mock<() => Promise<void>> {
  const changeOnce = vi.fn(change);
  const run = mocks[step].getMockImplementation();
  mocks[step].mockImplementation(async (options) => {
    if (changeOnce.mock.calls.length === 0) {
      await changeOnce();
    }
    return await run?.(options);
  });
  return changeOnce;
}

/** Expects the publish to stop for lost access and to be rolled back. */
export async function _expectStopped(
  publication: Promise<unknown>,
): Promise<void> {
  await expect(publication).rejects.toMatchObject({
    name: "LocationReadScopeError",
  });
  expect(mocks.commit).not.toHaveBeenCalled();
  expect(mocks.abort).toHaveBeenCalledTimes(1);
}

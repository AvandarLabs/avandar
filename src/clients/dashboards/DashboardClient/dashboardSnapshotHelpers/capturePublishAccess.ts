import {
  LocationReadScope,
  LocationReadScopeError,
} from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { LocationSnapshotObsoleteError } from "@/clients/qetl/QueryMediator/locationSnapshotObsolete";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { PublishAccess } from "@/clients/dashboards/DashboardClient/DashboardClient.types";

/** Whether access to everything one snapshot query read still holds. */
function _isSourceAccessCurrent(assertSourcesCurrent: () => void): boolean {
  try {
    assertSourcesCurrent();
    return true;
  } catch (error: unknown) {
    if (error instanceof LocationReadScopeError) {
      return false;
    }
    // A query's check tests access before locations, so this error means that
    // a location was edited after the rows were read, and access still holds.
    if (error instanceof LocationSnapshotObsoleteError) {
      return true;
    }
    throw error;
  }
}

/**
 * Notes the access to `datasetIds` that a publish begins under. Used while a
 * publish is prepared. Its snapshot queries then add the sources they read,
 * such as the ones behind a charted saved query, and the publish checks all of
 * it again before it uploads more or commits.
 */
export function capturePublishAccess(
  datasetIds: readonly Dataset.Id[],
): PublishAccess {
  const isNotedAccessCurrent =
    LocationReadScope.captureCurrentCheck(datasetIds);
  const sourceAssertions: Array<() => void> = [];
  return {
    isAccessCurrent: () => {
      return (
        isNotedAccessCurrent() && sourceAssertions.every(_isSourceAccessCurrent)
      );
    },
    recordSourcesRead: (assertSourcesCurrent) => {
      sourceAssertions.push(assertSourcesCurrent);
    },
  };
}

import { pick } from "@avandar/utils";
import { areJsonValuesEqual } from "@/views/DashboardApp/DashboardEditorStateManager/dashboardEditorPendingHelpers";
import type { DashboardSaveVersion } from "@/clients/dashboards/saveDashboardIfUnchanged/saveDashboardIfUnchanged";
import type { AvaPageData } from "@/views/DashboardApp/AvaPage/AvaPage.types";
import type { DashboardEditorSeedVersion } from "@/views/DashboardApp/DashboardEditorStateManager/DashboardEditorStateManager";

/**
 * Gets the persisted row fields that tell whether an editor draft's base is
 * stale, for example when the editor opens a row or a save returns one.
 */
export function getSeedVersionFromDashboard(
  dashboard: Readonly<DashboardEditorSeedVersion>,
): DashboardEditorSeedVersion {
  return pick(dashboard, [
    "updatedAt",
    "snapshotRevision",
    "snapshotTransitionKind",
    "snapshotTransitionRevision",
    "name",
    "config",
  ]);
}

/** Tests exact persisted version equality for save acknowledgments. */
export function areDashboardSeedVersionsEqual(
  options: Readonly<{
    left: DashboardSaveVersion | undefined;
    right: DashboardSaveVersion | undefined;
  }>,
): boolean {
  const { left, right } = options;
  return (
    left?.updatedAt === right?.updatedAt &&
    left?.snapshotRevision === right?.snapshotRevision &&
    left?.snapshotTransitionKind === right?.snapshotTransitionKind &&
    left?.snapshotTransitionRevision === right?.snapshotTransitionRevision
  );
}

function _getEditedFields(version: DashboardEditorSeedVersion): unknown {
  // Only these fields are the document. Any other key in `config` is not an
  // edit.
  const { root, content, zones } = version.config as AvaPageData;
  return [version.name, root, content, zones ?? {}];
}

/**
 * True when two persisted rows hold the same title and document, so whatever
 * moved the row version was not an edit. Use it to tell a publish or access
 * change from a conflicting save.
 */
export function areDashboardSeedDocumentsEqual(
  options: Readonly<{
    left: DashboardEditorSeedVersion;
    right: DashboardEditorSeedVersion;
  }>,
): boolean {
  return areJsonValuesEqual({
    left: _getEditedFields(options.left),
    right: _getEditedFields(options.right),
  });
}

function _microseconds(timestamp: string): bigint {
  const fraction = timestamp.match(/\.(\d+)(?=Z|[+-]\d{2}:\d{2}$)/)?.[1] ?? "";
  const wholeSecond = timestamp.replace(/\.\d+(?=Z|[+-]\d{2}:\d{2}$)/, "");
  return (
    BigInt(Date.parse(wholeSecond)) * 1000n +
    BigInt(fraction.padEnd(6, "0").slice(0, 6))
  );
}

/**
 * Orders proposed editor seeds by instant, retaining microsecond precision.
 * At equal instants a changed snapshot is a new row version in either
 * direction.
 */
export function compareDashboardSeedVersions(
  options: Readonly<{
    incoming: DashboardSaveVersion;
    current: DashboardSaveVersion;
  }>,
): number {
  const { incoming, current } = options;
  const incomingTime = _microseconds(incoming.updatedAt);
  const currentTime = _microseconds(current.updatedAt);
  if (incomingTime !== currentTime) {
    return incomingTime > currentTime ? 1 : -1;
  }
  return incoming.snapshotRevision !== current.snapshotRevision ||
    incoming.snapshotTransitionKind !== current.snapshotTransitionKind ||
    incoming.snapshotTransitionRevision !== current.snapshotTransitionRevision
    ? 1
    : 0;
}

/**
 * True when the incoming row is newer because its title or document was
 * edited. False when only a publish or access change moved the version, so an
 * unsaved draft can be kept, for example when a failed save is reopened.
 */
export function isNewerDashboardEdit(
  options: Readonly<{
    incoming: DashboardEditorSeedVersion;
    current: DashboardEditorSeedVersion;
  }>,
): boolean {
  return (
    compareDashboardSeedVersions(options) > 0 &&
    !areDashboardSeedDocumentsEqual({
      left: options.incoming,
      right: options.current,
    })
  );
}

import type { DashboardEditorSeedVersion } from "@/views/DashboardApp/DashboardEditorStateManager/DashboardEditorStateManager";

/** Tests exact persisted version equality for save acknowledgments. */
export function areDashboardSeedVersionsEqual(
  options: Readonly<{
    left: DashboardEditorSeedVersion | undefined;
    right: DashboardEditorSeedVersion | undefined;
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
    incoming: DashboardEditorSeedVersion;
    current: DashboardEditorSeedVersion;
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

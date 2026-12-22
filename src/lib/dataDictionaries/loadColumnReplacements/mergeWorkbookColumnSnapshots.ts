import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";

type Columns = readonly DatasetColumn.T[];

function _compareTimestamps({
  left,
  right,
}: {
  left: string;
  right: string;
}): number {
  const milliseconds = Date.parse(left) - Date.parse(right);
  if (milliseconds !== 0) {
    return milliseconds;
  }
  // Date.parse truncates fractional seconds to milliseconds. Compare the
  // full fractional precision once the normalized milliseconds agree.
  const leftFraction = /\.(\d+)/.exec(left)?.[1] ?? "";
  const rightFraction = /\.(\d+)/.exec(right)?.[1] ?? "";
  const precision = Math.max(leftFraction.length, rightFraction.length);
  const a = leftFraction.padEnd(precision, "0");
  const b = rightFraction.padEnd(precision, "0");
  return a === b ? 0 : a > b ? 1 : -1;
}

function _newestTimestamp(columns: Columns): string | undefined {
  return columns.reduce<string | undefined>((latest, column) => {
    return latest === undefined ||
      _compareTimestamps({ left: column.updatedAt, right: latest }) > 0
      ? column.updatedAt
      : latest;
  }, undefined);
}

function _chooseMembership({
  preferred,
  candidates,
  manual = false,
}: {
  preferred: Columns;
  candidates: Columns[];
  manual?: boolean;
}): Columns {
  // Membership comes from a complete snapshot. Select it before merging
  // individual row versions, so a synthetic row maximum cannot select IDs.
  let membership = preferred;
  let latest = _newestTimestamp(preferred);
  const preferredById = new Map(
    preferred.map((column) => {
      return [column.id, column];
    }),
  );
  candidates.forEach((candidate) => {
    const version = _newestTimestamp(candidate);
    // A manual complete write during this request owns its membership
    // unless a surviving row establishes a later version. An older copy
    // may otherwise be the newest timestamp in a response after deletion.
    const advancesManual =
      !manual ||
      candidate.some((column) => {
        const edited = preferredById.get(column.id);
        return (
          edited &&
          _compareTimestamps({
            left: column.updatedAt,
            right: edited.updatedAt,
          }) > 0
        );
      });
    if (
      advancesManual &&
      version !== undefined &&
      (latest === undefined ||
        _compareTimestamps({ left: version, right: latest }) > 0)
    ) {
      membership = candidate;
      latest = version;
    }
  });
  return membership;
}

function _isAmbiguousMembership({
  candidate,
  memberById,
}: {
  candidate: Columns;
  memberById: ReadonlyMap<DatasetColumn.Id, DatasetColumn.T>;
}): boolean {
  const differentMembership =
    candidate.length !== memberById.size ||
    candidate.some((column) => {
      return !memberById.has(column.id);
    });
  if (!differentMembership) {
    return false;
  }
  // Deletion has no timestamp of its own. Equal or contradictory
  // surviving row versions cannot establish which ID list is current.
  const sharedVersions = candidate.flatMap((column) => {
    const member = memberById.get(column.id);
    return member
      ? [
          _compareTimestamps({
            left: member.updatedAt,
            right: column.updatedAt,
          }),
        ]
      : [];
  });
  return (
    !sharedVersions.some((comparison) => {
      return comparison > 0;
    }) ||
    sharedVersions.some((comparison) => {
      return comparison < 0;
    })
  );
}

/** Reconciles complete column snapshots for the workbook cache refresh. */
export function mergeWorkbookColumnSnapshots({
  preferred,
  candidates,
  manual = false,
}: {
  preferred: Columns;
  candidates: Columns[];
  manual?: boolean;
}): { columns: Columns; ambiguous: boolean } {
  const membership = _chooseMembership({ preferred, candidates, manual });
  const memberById = new Map(
    membership.map((column) => {
      return [column.id, column];
    }),
  );
  const byId = new Map(memberById);
  let ambiguous = false;
  [preferred, ...candidates].forEach((candidate) => {
    ambiguous ||= _isAmbiguousMembership({ candidate, memberById });
    candidate.forEach((column) => {
      const existing = byId.get(column.id);
      if (
        existing &&
        _compareTimestamps({
          left: existing.updatedAt,
          right: column.updatedAt,
        }) < 0
      ) {
        byId.set(column.id, column);
      }
    });
  });
  return { columns: [...byId.values()], ambiguous };
}

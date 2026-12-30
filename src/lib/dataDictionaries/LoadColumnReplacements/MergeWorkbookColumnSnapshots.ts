import { makeIdLookupMap } from "@avandar/utils";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";

type Columns = DatasetColumn.T[];
type ReadonlyColumns = readonly DatasetColumn.T[];

type MergeWorkbookColumnSnapshotsResult = {
  membership: Columns;
  columns: Columns;
  ambiguous: boolean;
};

/** Uncached refresh rows and membership evidence for a restarted read. */
export type RefreshSnapshot = MergeWorkbookColumnSnapshotsResult & {
  original: Columns;
};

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
  const leftPaddedFraction = leftFraction.padEnd(precision, "0");
  const rightPaddedFraction = rightFraction.padEnd(precision, "0");
  return leftPaddedFraction === rightPaddedFraction
    ? 0
    : leftPaddedFraction > rightPaddedFraction
      ? 1
      : -1;
}

function _sameMembership({
  candidate,
  members,
}: {
  candidate: ReadonlyColumns;
  members: ReadonlyMap<DatasetColumn.Id, DatasetColumn.T>;
}): boolean {
  return (
    candidate.length === members.size &&
    candidate.every((column) => {
      return members.has(column.id);
    })
  );
}

function _advancesMembership({
  candidate,
  members,
}: {
  candidate: ReadonlyColumns;
  members: ReadonlyMap<DatasetColumn.Id, DatasetColumn.T>;
}): boolean {
  const versions = candidate.flatMap((column) => {
    const member = members.get(column.id);
    return member
      ? [
          _compareTimestamps({
            left: column.updatedAt,
            right: member.updatedAt,
          }),
        ]
      : [];
  });
  // A column's own timestamp cannot establish that it still exists.
  // Require advancing shared rows and no contradictory shared evidence.
  return (
    versions.some((version) => {
      return version > 0;
    }) &&
    versions.every((version) => {
      return version >= 0;
    })
  );
}

function _chooseMembership({
  preferred,
  candidates,
}: {
  preferred: ReadonlyColumns;
  candidates: readonly ReadonlyColumns[];
}): Columns {
  const chosen = candidates.reduce(
    (current, candidate) => {
      return _advancesMembership({ candidate, members: current.members })
        ? { membership: candidate, members: makeIdLookupMap(candidate) }
        : current;
    },
    { membership: preferred, members: makeIdLookupMap(preferred) },
  );
  return [...chosen.membership];
}

/** Tests the raw response against the retained rows before overlay. */
function _confirmsMembership({
  response,
  columns,
}: {
  response: ReadonlyColumns;
  columns: ReadonlyColumns;
}): boolean {
  const members = makeIdLookupMap(columns);
  return (
    _sameMembership({ candidate: response, members }) &&
    response.every((column) => {
      const member = members.get(column.id)!;
      return (
        _compareTimestamps({
          left: column.updatedAt,
          right: member.updatedAt,
        }) >= 0
      );
    })
  );
}

/** Reconciles complete column snapshots for the workbook cache refresh. */
function mergeWorkbookColumnSnapshots({
  preferred,
  candidates,
  rowCandidates = [],
}: {
  preferred: ReadonlyColumns;
  candidates: readonly ReadonlyColumns[];
  rowCandidates?: readonly ReadonlyColumns[];
}): MergeWorkbookColumnSnapshotsResult {
  const membership = _chooseMembership({ preferred, candidates });
  const members = makeIdLookupMap(membership);
  const byId = new Map(members);
  const snapshots = [preferred, ...candidates];
  const ambiguous = snapshots.some((candidate) => {
    return (
      !_sameMembership({ candidate, members }) &&
      !_advancesMembership({
        candidate: membership,
        members: makeIdLookupMap(candidate),
      })
    );
  });
  // Row-only baselines may advance existing rows but do not select IDs.
  [...snapshots, ...rowCandidates].forEach((candidate) => {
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
  return { membership, columns: [...byId.values()], ambiguous };
}

type MergeDelayedWorkbookColumnSnapshotOptions = {
  response: ReadonlyColumns;
  refreshed?: RefreshSnapshot;
  manual?: ReadonlyColumns;
  baseline?: ReadonlyColumns;
  related: readonly ReadonlyColumns[];
};

/** Reconciles one dataset in a delayed workbook catalog response. */
function mergeDelayedWorkbookColumnSnapshot({
  response,
  refreshed,
  manual,
  baseline,
  related,
}: MergeDelayedWorkbookColumnSnapshotOptions): {
  columns: Columns;
  ambiguous: boolean;
} {
  const merged = mergeWorkbookColumnSnapshots({
    preferred: manual ?? refreshed?.membership ?? response,
    candidates: [
      response,
      ...(refreshed
        ? [refreshed.original, ...related]
        : baseline
          ? [baseline]
          : []),
    ],
    // For a refreshed dataset the pre-cancel rows can only supply row
    // versions. The uncached refresh owns its membership evidence.
    rowCandidates: refreshed ? [baseline ?? [], refreshed.columns] : [],
  });
  // A raw response must confirm both membership and retained row freshness.
  return {
    columns: merged.columns,
    ambiguous:
      merged.ambiguous ||
      (!!refreshed?.ambiguous &&
        !_confirmsMembership({
          response,
          columns: merged.columns,
        })),
  };
}

/**
 * Merges complete and delayed workbook column snapshots.
 *
 * Called only by `refreshWorkbookColumnCache`.
 */
export const MergeWorkbookColumnSnapshots = {
  /** Reconciles complete column snapshots for the workbook cache refresh. */
  mergeWorkbookColumnSnapshots,

  /** Reconciles one dataset in a delayed workbook catalog response. */
  mergeDelayedWorkbookColumnSnapshot,
};

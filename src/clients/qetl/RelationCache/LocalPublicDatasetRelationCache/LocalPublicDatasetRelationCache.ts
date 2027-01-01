import { promiseMapSequential } from "@avandar/utils";
import { RelationCacheWriteFailedError } from "$/models/relations/RelationCachePort/RelationCacheWriteFailedError";
import { isQuotaExceededError } from "@/clients/qetl/RelationCache/isQuotaExceededError";
import {
  describePrincipalShape,
  makeEntryFromRow,
  parseIdentityKey,
  parsePublicPrincipalKey,
  rowServesKey,
  selectEvictionVictims,
} from "@/clients/qetl/RelationCache/LocalPublicDatasetRelationCache/localPublicDatasetCacheHelpers";
import { AvaDexie } from "@/db/dexie/AvaDexie";
import type { Dashboard } from "$/models/Dashboard/Dashboard";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type {
  PrincipalKey,
  RelationCacheKey,
} from "$/models/relations/RelationCacheKey/RelationCacheKey.types";
import type {
  RelationCacheEntry,
  RelationCachePort,
  RelationCacheProbeResult,
  RelationCacheWrite,
} from "$/models/relations/RelationCachePort/RelationCachePort.types";
import type { RelationRef } from "$/models/relations/RelationRef/RelationRef";
import type { LocalPublicDataset } from "@/models/LocalPublicDataset/LocalPublicDataset";

/**
 * Finds the one row, if any, that serves `key`. Only a `"dataset"` relation
 * can ever match (this port never stores a concept).
 */
async function _getServingRow(
  key: RelationCacheKey,
): Promise<LocalPublicDataset.Read | undefined> {
  if (key.relation.kind !== "dataset") {
    return undefined;
  }
  const parts = parsePublicPrincipalKey(key.principal);
  if (parts === undefined) {
    return undefined;
  }
  const row = await AvaDexie.DB.LocalPublicDataset.get([
    parts.dashboardId,
    key.relation.id,
  ]);
  if (row === undefined || !(await rowServesKey(row, key))) {
    return undefined;
  }
  return row;
}

/**
 * Finds, in one batch, the entry that serves each of `keys`. There is no
 * column projection on this port, so a miss never carries a `growFrom`.
 */
async function _probe(
  keys: readonly RelationCacheKey[],
): Promise<RelationCacheProbeResult> {
  const rows = await Promise.all(
    keys.map((key) => {
      return _getServingRow(key);
    }),
  );
  const result: RelationCacheProbeResult = { hits: [], misses: [] };
  keys.forEach((key, index) => {
    const row = rows[index];
    if (row !== undefined) {
      result.hits.push({ key, entry: makeEntryFromRow(row) });
      return;
    }
    result.misses.push({ key, growFrom: undefined });
  });
  return result;
}

/** Reads a hit's payload straight off the row `entry.identityKey` names. */
async function _readPayload(
  entry: RelationCacheEntry,
): Promise<Blob | undefined> {
  const identity = parseIdentityKey(entry.identityKey);
  if (identity === undefined) {
    return undefined;
  }
  const row = await AvaDexie.DB.LocalPublicDataset.get([
    identity.dashboardId,
    identity.datasetId,
  ]);
  return row?.parquetData;
}

/**
 * A documented no-op. `LocalPublicDataset` carries no last-queried column,
 * and `evictToBudget` on this port orders eviction by `downloadedAt` rather
 * than access recency, so there is no state a touch could influence.
 */
async function _touch(): Promise<void> {}

function _assertWritesCurrent(writes: readonly RelationCacheWrite[]): void {
  writes.forEach((write) => {
    write.assertCurrent?.();
  });
}

/**
 * Puts one row per write in one transaction, which an `assertCurrent` that
 * throws rolls back whole.
 */
async function _putRows(
  options: Readonly<{
    rows: readonly LocalPublicDataset.Read[];
    writes: readonly RelationCacheWrite[];
  }>,
): Promise<void> {
  const { rows, writes } = options;
  await AvaDexie.DB.transaction(
    "rw",
    AvaDexie.DB.LocalPublicDataset,
    async () => {
      _assertWritesCurrent(writes);
      await promiseMapSequential(rows, (row) => {
        return AvaDexie.DB.LocalPublicDataset.put(row);
      });
      _assertWritesCurrent(writes);
    },
  );
}

/**
 * Drops least-recently-downloaded rows until stored bytes are at or under
 * `budgetBytes`. Never evicts a row named in `excludeIdentityKeys`, even if
 * the budget cannot be met as a result.
 */
async function _evictToBudget(
  budgetBytes: number,
  excludeIdentityKeys: ReadonlySet<string> = new Set(),
): Promise<void> {
  const rows = await AvaDexie.DB.LocalPublicDataset.toArray();
  const victimKeys = selectEvictionVictims(
    rows,
    budgetBytes,
    excludeIdentityKeys,
  );
  if (victimKeys.length > 0) {
    await AvaDexie.DB.LocalPublicDataset.bulkDelete(victimKeys);
  }
}

/**
 * Evicts just enough of the least-recently-downloaded rows to make room for
 * `incomingBytes` more, so a retried write has somewhere to land.
 */
async function _evictToMakeRoomFor(incomingBytes: number): Promise<void> {
  const rows = await AvaDexie.DB.LocalPublicDataset.toArray();
  const storedBytes = rows.reduce((sum, row) => {
    return sum + row.parquetData.size;
  }, 0);
  const targetBudget = Math.max(0, storedBytes - incomingBytes);
  await _evictToBudget(targetBudget);
}

/**
 * The row that stores one downloaded snapshot. Throws unless the relation is a
 * `"dataset"` under a public-session principal.
 */
function _makeRowFromWrite(write: RelationCacheWrite): LocalPublicDataset.Read {
  if (write.identity.relation.kind !== "dataset") {
    throw new Error(
      `LocalPublicDatasetRelationCache only stores "dataset" relations, ` +
        `got "${write.identity.relation.kind}"`,
    );
  }
  const parts = parsePublicPrincipalKey(write.identity.principal);
  if (parts === undefined) {
    throw new Error(
      `LocalPublicDatasetRelationCache only accepts a public-session ` +
        `principal, got ${describePrincipalShape(write.identity.principal)}`,
    );
  }
  return {
    dashboardId: parts.dashboardId,
    datasetId: write.identity.relation.id,
    bucket: parts.bucket,
    snapshotRevision: parts.snapshotRevision,
    parquetData: write.payload,
    downloadedAt: new Date().toISOString(),
  };
}

/**
 * Stores these downloaded snapshots together, retrying once after evicting on
 * quota errors.
 */
async function _write(...writes: readonly RelationCacheWrite[]): Promise<void> {
  const rows = writes.map(_makeRowFromWrite);
  try {
    await _putRows({ rows, writes });
  } catch (firstError) {
    if (!isQuotaExceededError(firstError)) {
      throw firstError;
    }
    _assertWritesCurrent(writes);
    const incomingBytes = writes.reduce((sum, { payload }) => {
      return sum + payload.size;
    }, 0);
    await _evictToMakeRoomFor(incomingBytes);
    try {
      await _putRows({ rows, writes });
    } catch {
      throw new RelationCacheWriteFailedError(firstError);
    }
  }
}

/** Forgets every row for `principal` naming one of `refs`. */
async function _evict(
  refs: readonly RelationRef.T[],
  principal: PrincipalKey,
): Promise<void> {
  const parts = parsePublicPrincipalKey(principal);
  if (parts === undefined) {
    return;
  }
  const datasetIds = new Set(
    refs
      .filter((ref) => {
        return ref.kind === "dataset";
      })
      .map((ref) => {
        return ref.id;
      }),
  );
  if (datasetIds.size === 0) {
    return;
  }
  const rows = await AvaDexie.DB.LocalPublicDataset.where("dashboardId")
    .equals(parts.dashboardId)
    .toArray();
  const victimKeys = rows
    .filter((row) => {
      return (
        datasetIds.has(row.datasetId) &&
        row.bucket === parts.bucket &&
        row.snapshotRevision === parts.snapshotRevision
      );
    })
    .map((row) => {
      return [row.dashboardId, row.datasetId] as [Dashboard.Id, Dataset.Id];
    });
  if (victimKeys.length > 0) {
    await AvaDexie.DB.LocalPublicDataset.bulkDelete(victimKeys);
  }
}

/**
 * The public-session `RelationCachePort`: the existing `LocalPublicDataset`
 * table behind the same port interface `DexieRelationCache` implements for
 * workspace sessions.
 */
export const LocalPublicDatasetRelationCache: RelationCachePort = {
  /**
   * Finds, in one batch, the entry that serves each requested key. Every
   * key resolves to exactly one hit or one miss; a miss never carries a
   * `growFrom`, because there is no column projection to grow from.
   */
  probe: _probe,

  /** Reads a hit's payload straight off its `LocalPublicDataset` row. */
  readPayload: _readPayload,

  /**
   * Stores these downloaded snapshots in one transaction. Throws if a relation
   * is not a `"dataset"` or a principal is not a public-session principal,
   * and keeps every prior row when an `assertCurrent` throws. On a
   * quota-exceeded failure, evicts to make room and retries once; if the
   * retry also fails, throws `RelationCacheWriteFailedError`.
   */
  write: _write,

  /**
   * A documented no-op: this port has no last-queried state for a touch to
   * update, and its eviction order does not depend on one.
   */
  touch: _touch,

  /** Forgets every row for this principal naming one of `refs`. */
  evict: _evict,

  /**
   * Drops least-recently-downloaded rows until stored bytes are at or under
   * `budgetBytes`. Never evicts a row named in `excludeIdentityKeys`.
   */
  evictToBudget: _evictToBudget,
};

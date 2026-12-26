import { assert } from "@avandar/utils";
import {
  makePreparedRelationCacheKeyFromKey,
  makePrincipalKeyFromPublicSession,
  serves,
} from "$/models/relations/RelationCacheKey/RelationCacheKey";
import { RelationRef } from "$/models/relations/RelationRef/RelationRef";
import { getRelationFreshnessNow } from "@/clients/qetl/RelationCache/getRelationFreshnessNow/getRelationFreshnessNow";
import { SnapshotStorageUtils } from "@/clients/storage/PublicDatasetParquetStorageClient/SnapshotStorageUtils/SnapshotStorageUtils";
import type { Dashboard } from "$/models/Dashboard/Dashboard";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type {
  PrincipalKey,
  RelationCacheEntryFields,
  RelationCacheKey,
} from "$/models/relations/RelationCacheKey/RelationCacheKey.types";
import type { RelationCacheEntry } from "$/models/relations/RelationCachePort/RelationCachePort.types";
import type { SnapshotBucketName } from "@/clients/storage/PublicDatasetParquetStorageClient/SnapshotStorageUtils/SnapshotStorageUtils";
import type { LocalPublicDataset } from "@/models/LocalPublicDataset/LocalPublicDataset";

/**
 * Placeholder `definitionToken` for every entry this port serves. A public
 * snapshot has no logical definition: the whole downloaded parquet file is
 * the answer regardless of what SQL a caller thinks it is running over the
 * relation, so this token is never compared against a request's own token.
 */
const NO_DEFINITION_TOKEN = "none";

/** The decoded parts of a public-session principal key. */
export type PublicPrincipalParts = {
  bucket: SnapshotBucketName;
  dashboardId: Dashboard.Id;
  snapshotRevision: string;
};

/**
 * Decodes a public-session principal key
 * (`p:<bucket>:<dashboardId>:<snapshotRevision>`) into its parts, or
 * `undefined` when `principal` is not that form. A workspace-session
 * principal (`w:<workspaceId>:<userId>`) always fails this check before any
 * `LocalPublicDataset` row is even read, which is what keeps this port
 * structurally unable to serve one.
 */
export function parsePublicPrincipalKey(
  principal: PrincipalKey,
): PublicPrincipalParts | undefined {
  const segments = principal.split(":");
  if (segments.length !== 4 || segments[0] !== "p") {
    return undefined;
  }
  const [, bucket, dashboardId, snapshotRevision] = segments;
  if (
    (bucket !== SnapshotStorageUtils.PUBLIC_BUCKET_NAME &&
      bucket !== SnapshotStorageUtils.PRIVATE_BUCKET_NAME) ||
    dashboardId === undefined ||
    snapshotRevision === undefined
  ) {
    return undefined;
  }
  const candidate: PublicPrincipalParts = {
    bucket,
    dashboardId: dashboardId as Dashboard.Id,
    snapshotRevision: decodeURIComponent(snapshotRevision),
  };
  try {
    if (makePrincipalKeyFromPublicSession(candidate) !== principal) {
      return undefined;
    }
  } catch {
    return undefined;
  }
  return candidate;
}

/**
 * The Dexie primary key for a `LocalPublicDataset` row, pipe-joined. Neither
 * component can carry `|` (both are UUIDs), so the join is lossless.
 */
export function makeIdentityKeyFromRow(row: LocalPublicDataset.Read): string {
  return `${row.dashboardId}|${row.datasetId}`;
}

/** The inverse of `makeIdentityKeyFromRow`, or `undefined` if malformed. */
export function parseIdentityKey(
  identityKey: string,
): { dashboardId: Dashboard.Id; datasetId: Dataset.Id } | undefined {
  const segments = identityKey.split("|");
  const [dashboardId, datasetId] = segments;
  const isWellFormed =
    segments.length === 2 &&
    dashboardId !== undefined &&
    datasetId !== undefined;
  if (!isWellFormed) {
    return undefined;
  }
  return {
    dashboardId: dashboardId as Dashboard.Id,
    datasetId: datasetId as Dataset.Id,
  };
}

/**
 * Rebuilds a row's own principal key from its `bucket` and
 * `snapshotRevision`, or `undefined` if either is missing.
 */
export function getPrincipalKeyFromRow(
  row: LocalPublicDataset.Read,
): PrincipalKey | undefined {
  if (row.bucket === undefined || row.snapshotRevision === undefined) {
    return undefined;
  }
  return makePrincipalKeyFromPublicSession({
    bucket: row.bucket,
    dashboardId: row.dashboardId,
    snapshotRevision: row.snapshotRevision,
  });
}

/**
 * Builds the `RelationCacheEntry` this port hands back for a servable row.
 * `columns` is always `"all"` and `definitionToken` is the fixed sentinel.
 */
export function makeEntryFromRow(
  row: LocalPublicDataset.Read,
): RelationCacheEntry {
  const principalKey = getPrincipalKeyFromRow(row);
  assert(
    principalKey !== undefined,
    "a servable LocalPublicDataset row must carry both bucket and " +
      "snapshotRevision",
  );
  return {
    identityKey: makeIdentityKeyFromRow(row),
    principalKey,
    tableName: RelationRef.toTableName({ kind: "dataset", id: row.datasetId }),
    relationKind: "dataset",
    definitionToken: NO_DEFINITION_TOKEN,
    definitionKind: undefined,
    sourceVersion: row.snapshotRevision,
    columns: "all",
    staleAt: undefined,
    byteSize: row.parquetData.size,
    lastQueriedAt: Date.now(),
    writtenAt: new Date(row.downloadedAt).getTime(),
    freshnessCheckedAt: undefined,
  };
}

/**
 * Whether `row` may serve `key`, decided by the shared `serves()` predicate
 * rather than a second, hand-rolled equality check.
 */
export async function rowServesKey(
  row: LocalPublicDataset.Read,
  key: RelationCacheKey,
): Promise<boolean> {
  const principalKey = getPrincipalKeyFromRow(row);
  if (principalKey === undefined) {
    return false;
  }
  const prepared = await makePreparedRelationCacheKeyFromKey(key);
  const entryFields: RelationCacheEntryFields = {
    principalKey,
    tableName: RelationRef.toTableName({ kind: "dataset", id: row.datasetId }),
    definitionToken: prepared.definitionToken,
    columns: "all",
    staleAt: undefined,
  };
  return serves({
    entry: entryFields,
    key: prepared,
    now: getRelationFreshnessNow(),
  });
}

/**
 * The oldest-downloaded-first prefix of `rows` whose removal brings the
 * running total at or under `budgetBytes`, skipping every row named in
 * `excludeIdentityKeys`.
 */
export function selectEvictionVictims(
  rows: readonly LocalPublicDataset.Read[],
  budgetBytes: number,
  excludeIdentityKeys: ReadonlySet<string>,
): Array<[Dashboard.Id, Dataset.Id]> {
  const sortedByAge = [...rows].sort((a, b) => {
    return (
      new Date(a.downloadedAt).getTime() - new Date(b.downloadedAt).getTime()
    );
  });
  const totalBytes = sortedByAge.reduce((sum, row) => {
    return sum + row.parquetData.size;
  }, 0);
  const { victimKeys } = sortedByAge.reduce<{
    remainingBytes: number;
    victimKeys: Array<[Dashboard.Id, Dataset.Id]>;
  }>(
    (acc, row) => {
      if (acc.remainingBytes <= budgetBytes) {
        return acc;
      }
      if (excludeIdentityKeys.has(makeIdentityKeyFromRow(row))) {
        return acc;
      }
      return {
        remainingBytes: acc.remainingBytes - row.parquetData.size,
        victimKeys: [
          ...acc.victimKeys,
          [row.dashboardId, row.datasetId] as [Dashboard.Id, Dataset.Id],
        ],
      };
    },
    { remainingBytes: totalBytes, victimKeys: [] },
  );
  return victimKeys;
}

/** Describes a rejected principal's shape without embedding its content. */
export function describePrincipalShape(principal: PrincipalKey): string {
  if (principal.startsWith("w:")) {
    return "a workspace-session (w:…) principal";
  }
  if (principal.startsWith("p:")) {
    return "a malformed public-session (p:…) principal";
  }
  return "a principal in neither the public nor workspace form";
}

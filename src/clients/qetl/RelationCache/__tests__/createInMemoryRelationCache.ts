import {
  coversColumns,
  isFreshAt,
  normalizeColumns,
} from "$/models/relations/RelationCacheKey/RelationCacheKey";
import { getRelationFreshnessNow } from "@/clients/qetl/RelationCache/getRelationFreshnessNow/getRelationFreshnessNow";
import type { RelationCacheKey } from "$/models/relations/RelationCacheKey/RelationCacheKey.types";
import type {
  RelationCacheEntry,
  RelationCachePort,
  RelationCacheProbeResult,
  RelationCacheWrite,
} from "$/models/relations/RelationCachePort/RelationCachePort.types";

type StoredCacheRecord = {
  entry: RelationCacheEntry;
  payload: Blob | undefined;
};

/** Test-only in-memory `RelationCachePort` with inspection hooks. */
export type InMemoryRelationCache = RelationCachePort & {
  /** Drops a payload while leaving its metadata, to test a torn write. */
  dropPayload: (principal: string, datasetId: string) => void;
  /** Every identity key currently stored, for assertions about writes. */
  storedKeys: () => string[];
};

function _toCacheKey({
  principal,
  relationId,
}: {
  principal: string;
  relationId: string;
}): string {
  return `${principal}||${relationId}`;
}

function _probeStoredEntries({
  entriesByKey,
  keys,
}: {
  entriesByKey: ReadonlyMap<string, StoredCacheRecord>;
  keys: readonly RelationCacheKey[];
}): RelationCacheProbeResult {
  const hits: RelationCacheProbeResult["hits"] = [];
  const misses: RelationCacheProbeResult["misses"] = [];

  keys.forEach((key) => {
    const cacheKey = _toCacheKey({
      principal: key.principal,
      relationId: key.relation.id,
    });
    const stored = entriesByKey.get(cacheKey);
    // A stale entry is neither served nor grown, same as the Dexie port.
    if (
      stored === undefined ||
      !isFreshAt({
        staleAt: stored.entry.staleAt,
        now: getRelationFreshnessNow(),
      })
    ) {
      misses.push({ key, growFrom: undefined });
      return;
    }
    if (coversColumns(stored.entry.columns, key.columns)) {
      hits.push({ key, entry: stored.entry });
      return;
    }
    misses.push({ key, growFrom: stored.entry });
  });

  return { hits, misses };
}

function _buildStoredRecord(write: RelationCacheWrite): {
  identityKey: string;
  record: StoredCacheRecord;
} {
  const identityKey = _toCacheKey({
    principal: write.identity.principal,
    relationId: write.identity.relation.id,
  });
  return {
    identityKey,
    record: {
      entry: {
        identityKey,
        relationKind: write.identity.relation.kind,
        definitionKind: write.identity.definition?.kind,
        sourceVersion: write.identity.sourceVersion,
        byteSize: write.payload.size,
        lastQueriedAt: 0,
        writtenAt: 0,
        freshnessCheckedAt: undefined,
        principalKey: write.identity.principal,
        tableName: write.identity.relation.id,
        definitionToken: "",
        columns: normalizeColumns(write.columns),
        staleAt: write.staleAt,
        locationSources: write.locationSources,
      },
      payload: write.payload,
    },
  };
}

function _assertWritesCurrent(writes: readonly RelationCacheWrite[]): void {
  writes.forEach((write) => {
    write.assertCurrent?.();
  });
}

/**
 * Stores every write or none. The check before the commit runs before the map
 * changes, which leaves the same rows as a rolled back transaction.
 */
function _storeTogether({
  entriesByKey,
  writes,
}: {
  entriesByKey: Map<string, StoredCacheRecord>;
  writes: readonly RelationCacheWrite[];
}): void {
  _assertWritesCurrent(writes);
  const storedRecords = writes.map(_buildStoredRecord);
  _assertWritesCurrent(writes);
  storedRecords.forEach(({ identityKey, record }) => {
    entriesByKey.set(identityKey, record);
  });
}

/**
 * An in-memory `RelationCachePort` for tests that need a real storage tier
 * rather than a stub.
 */
export function createInMemoryRelationCache(): InMemoryRelationCache {
  const entriesByKey = new Map<string, StoredCacheRecord>();

  return {
    probe: async (keys) => {
      return _probeStoredEntries({ entriesByKey, keys });
    },
    readPayload: async (entry) => {
      return entriesByKey.get(entry.identityKey)?.payload;
    },
    write: async (...writes) => {
      _storeTogether({ entriesByKey, writes });
    },
    touch: async (identityKey) => {
      const stored = entriesByKey.get(identityKey);
      if (stored) {
        stored.entry = { ...stored.entry, lastQueriedAt: 1 };
      }
    },
    evict: async (refs, principal) => {
      refs.forEach((ref) => {
        entriesByKey.delete(_toCacheKey({ principal, relationId: ref.id }));
      });
    },
    evictToBudget: async () => {},
    dropPayload: (principal, datasetId) => {
      const stored = entriesByKey.get(
        _toCacheKey({ principal, relationId: datasetId }),
      );
      if (stored) {
        stored.payload = undefined;
      }
    },
    storedKeys: () => {
      return [...entriesByKey.keys()];
    },
  };
}

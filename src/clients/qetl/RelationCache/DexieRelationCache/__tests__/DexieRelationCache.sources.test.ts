/** Tests that stored rows, their sources and their check stay together. */
import "fake-indexeddb/auto";
import { afterAll, beforeEach, expect, it, vi } from "vitest";
import {
  DATASET_A,
  DATASET_B,
  makeWorkspaceCacheKey,
  makeWorkspaceCacheWrite,
} from "@/clients/qetl/RelationCache/DexieRelationCache/__tests__/DexieRelationCache.fixtures";
import { DexieRelationCache } from "@/clients/qetl/RelationCache/DexieRelationCache/DexieRelationCache";
import { AvaDexie } from "@/db/dexie/AvaDexie";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { VirtualLocationSource } from "$/models/relations/RelationCachePort/RelationCachePort.types";

const SOURCES: readonly VirtualLocationSource[] = [
  { datasetId: "upload-1", state: "unbound" },
  {
    datasetId: "upload-2",
    state: "ready",
    bindingRevision: "settings-1",
    stamp: "matches-1",
    joinState: "joined",
  },
];

beforeEach(async () => {
  await AvaDexie.DB.open();
  await AvaDexie.DB.RelationCacheEntry.clear();
  await AvaDexie.DB.RelationCachePayload.clear();
});

afterAll(async () => {
  await AvaDexie.DB.delete();
});

async function _probeEntry(datasetId: Dataset.Id = DATASET_A) {
  const { hits } = await DexieRelationCache.probe([
    makeWorkspaceCacheKey({ relation: { kind: "dataset", id: datasetId } }),
  ]);
  return hits[0]?.entry;
}

async function _readRows(datasetId?: Dataset.Id): Promise<string | undefined> {
  const entry = await _probeEntry(datasetId);
  return entry && (await (await DexieRelationCache.readPayload(entry))?.text());
}

it("keeps the sources of stored rows after the database reopens", async () => {
  await DexieRelationCache.write({
    ...makeWorkspaceCacheWrite({ payload: new Blob(["rows"]) }),
    locationSources: SOURCES,
  });
  AvaDexie.DB.close();
  await AvaDexie.DB.open();
  expect((await _probeEntry())?.locationSources).toEqual(SOURCES);
  expect(await _readRows()).toBe("rows");
});

it.each([1, 2])(
  "keeps the prior rows when check %i of a write fails",
  async (failingCheck) => {
    await DexieRelationCache.write({
      ...makeWorkspaceCacheWrite({ payload: new Blob(["prior"]) }),
      locationSources: SOURCES,
    });
    const assertCurrent = vi.fn((): void => {
      if (assertCurrent.mock.calls.length === failingCheck) {
        throw new Error("The source changed");
      }
    });
    await expect(
      DexieRelationCache.write({
        ...makeWorkspaceCacheWrite({ payload: new Blob(["obsolete"]) }),
        assertCurrent,
      }),
    ).rejects.toThrow("The source changed");
    expect(assertCurrent).toHaveBeenCalledTimes(failingCheck);
    expect(await _readRows()).toBe("prior");
    expect((await _probeEntry())?.locationSources).toEqual(SOURCES);
  },
);

function _makeWritesOfBoth(rows: string) {
  return [DATASET_A, DATASET_B].map((id) => {
    return makeWorkspaceCacheWrite({
      payload: new Blob([rows]),
      identity: { relation: { kind: "dataset", id } },
    });
  });
}

it.each([1, 2])(
  "keeps the prior rows of both relations written together when check %i fails",
  async (failingCheck) => {
    await DexieRelationCache.write(..._makeWritesOfBoth("prior"));
    expect(await _readRows(DATASET_B)).toBe("prior");
    const assertCurrent = vi.fn((): void => {
      if (assertCurrent.mock.calls.length === failingCheck) {
        throw new Error("The source changed");
      }
    });
    const [first, second] = _makeWritesOfBoth("obsolete");

    await expect(
      DexieRelationCache.write(first!, { ...second!, assertCurrent }),
    ).rejects.toThrow("The source changed");

    expect(assertCurrent).toHaveBeenCalledTimes(failingCheck);
    expect(await _readRows(DATASET_A)).toBe("prior");
    expect(await _readRows(DATASET_B)).toBe("prior");
  },
);

it("does not pair an earlier probe's sources with rows written later", async () => {
  await DexieRelationCache.write(
    makeWorkspaceCacheWrite({ payload: new Blob(["first"]) }),
  );
  const entry = await _probeEntry();
  await DexieRelationCache.write(
    makeWorkspaceCacheWrite({ payload: new Blob(["second"]) }),
  );
  expect(entry).toBeDefined();
  expect(await DexieRelationCache.readPayload(entry!)).toBeUndefined();
  expect(await _readRows()).toBe("second");
});

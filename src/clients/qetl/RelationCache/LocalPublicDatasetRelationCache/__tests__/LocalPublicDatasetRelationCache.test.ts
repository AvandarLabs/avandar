import "fake-indexeddb/auto";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import {
  makePrincipalKeyFromPublicSession,
  makePrincipalKeyFromWorkspaceSession,
} from "$/models/relations/RelationCacheKey/RelationCacheKey";
import { LocalPublicDatasetRelationCache } from "@/clients/qetl/RelationCache/LocalPublicDatasetRelationCache/LocalPublicDatasetRelationCache";
import {
  BUCKET,
  CONCEPT_ID,
  DASHBOARD_ID,
  DATASET_A,
  DATASET_B,
  makePublicCacheKey,
  makePublicCacheWrite,
  OTHER_DASHBOARD_ID,
  OTHER_SNAPSHOT_REVISION,
  SNAPSHOT_REVISION,
  USER_ID,
} from "@/clients/qetl/RelationCache/LocalPublicDatasetRelationCache/__tests__/LocalPublicDatasetRelationCache.fixtures";
import {
  AvaDexieVersionManager,
  CURRENT_AVA_DEXIE_VERSION,
} from "@/db/dexie/dexieVersions/dexieVersions";

const db = AvaDexieVersionManager.getVersion(CURRENT_AVA_DEXIE_VERSION);

beforeEach(async () => {
  await db.open();
  await db.LocalPublicDataset.clear();
});

afterAll(async () => {
  await db.delete();
});

describe("LocalPublicDatasetRelationCache.probe", () => {
  it("hits when the principal, dashboard and dataset all match the stored snapshot", async () => {
    await LocalPublicDatasetRelationCache.write(makePublicCacheWrite());

    const { hits, misses } = await LocalPublicDatasetRelationCache.probe([
      makePublicCacheKey(),
    ]);

    expect(misses).toHaveLength(0);
    expect(hits).toHaveLength(1);
    const payload = await LocalPublicDatasetRelationCache.readPayload(
      hits[0]!.entry,
    );
    expect(payload).toBeDefined();
  });

  it("misses when the principal names a different snapshotRevision than what is stored", async () => {
    await LocalPublicDatasetRelationCache.write(makePublicCacheWrite());
    const otherRevisionPrincipal = makePrincipalKeyFromPublicSession({
      bucket: BUCKET,
      dashboardId: DASHBOARD_ID,
      snapshotRevision: OTHER_SNAPSHOT_REVISION,
    });

    const { hits, misses } = await LocalPublicDatasetRelationCache.probe([
      makePublicCacheKey({ principal: otherRevisionPrincipal }),
    ]);

    expect(hits).toHaveLength(0);
    expect(misses).toHaveLength(1);
    expect(misses[0]!.growFrom).toBeUndefined();
  });

  it("misses when the principal names a different dashboardId than what is stored", async () => {
    await LocalPublicDatasetRelationCache.write(makePublicCacheWrite());
    const otherDashboardPrincipal = makePrincipalKeyFromPublicSession({
      bucket: BUCKET,
      dashboardId: OTHER_DASHBOARD_ID,
      snapshotRevision: SNAPSHOT_REVISION,
    });

    const { hits, misses } = await LocalPublicDatasetRelationCache.probe([
      makePublicCacheKey({ principal: otherDashboardPrincipal }),
    ]);

    expect(hits).toHaveLength(0);
    expect(misses).toHaveLength(1);
    expect(misses[0]!.growFrom).toBeUndefined();
  });

  it("misses a concept relation, because this port never stores anything but datasets", async () => {
    await LocalPublicDatasetRelationCache.write(makePublicCacheWrite());

    const { hits, misses } = await LocalPublicDatasetRelationCache.probe([
      makePublicCacheKey({ relation: { kind: "concept", id: CONCEPT_ID } }),
    ]);

    expect(hits).toHaveLength(0);
    expect(misses).toHaveLength(1);
    expect(misses[0]!.growFrom).toBeUndefined();
  });

  it("never serves a workspace-session principal, no matter what is stored", async () => {
    await LocalPublicDatasetRelationCache.write(makePublicCacheWrite());
    // Adversarial: the workspace principal's workspaceId is deliberately set
    // to the very dashboardId that IS stored, so an implementation that
    // forgot to check the "p" vs "w" prefix and only compared positional
    // segments could be fooled into a false hit.
    const workspacePrincipal = makePrincipalKeyFromWorkspaceSession({
      workspaceId: DASHBOARD_ID,
      userId: USER_ID,
    });

    const { hits, misses } = await LocalPublicDatasetRelationCache.probe([
      makePublicCacheKey({ principal: workspacePrincipal }),
    ]);

    expect(hits).toHaveLength(0);
    expect(misses).toHaveLength(1);
    expect(misses[0]!.growFrom).toBeUndefined();
  });

  it("never serves a synthetic principal that has four colon-delimited segments but the workspace prefix", async () => {
    await LocalPublicDatasetRelationCache.write(makePublicCacheWrite());
    const fourSegmentWorkspacePrincipal = `w:${BUCKET}:${DASHBOARD_ID}:${SNAPSHOT_REVISION}`;

    const { hits, misses } = await LocalPublicDatasetRelationCache.probe([
      makePublicCacheKey({ principal: fourSegmentWorkspacePrincipal }),
    ]);

    expect(hits).toHaveLength(0);
    expect(misses).toHaveLength(1);
    expect(misses[0]!.growFrom).toBeUndefined();
  });

  it("partitions a mixed batch so every key lands in exactly one of hits or misses, with no drops or duplicates", async () => {
    await LocalPublicDatasetRelationCache.write(
      makePublicCacheWrite({
        identity: { relation: { kind: "dataset", id: DATASET_A } },
      }),
    );

    const hitKey = makePublicCacheKey({
      relation: { kind: "dataset", id: DATASET_A },
    });
    const wrongRevisionKey = makePublicCacheKey({
      relation: { kind: "dataset", id: DATASET_A },
      principal: makePrincipalKeyFromPublicSession({
        bucket: BUCKET,
        dashboardId: DASHBOARD_ID,
        snapshotRevision: OTHER_SNAPSHOT_REVISION,
      }),
    });
    const neverWrittenKey = makePublicCacheKey({
      relation: { kind: "dataset", id: DATASET_B },
    });
    const keys = [hitKey, wrongRevisionKey, neverWrittenKey];

    const { hits, misses } = await LocalPublicDatasetRelationCache.probe(keys);

    expect(hits.length + misses.length).toBe(keys.length);
    const returnedKeys = new Set([
      ...hits.map((hit) => {
        return hit.key;
      }),
      ...misses.map((miss) => {
        return miss.key;
      }),
    ]);
    expect(returnedKeys).toEqual(new Set(keys));
    expect(
      hits.map((hit) => {
        return hit.key;
      }),
    ).toEqual([hitKey]);
    misses.forEach((miss) => {
      expect(miss.growFrom).toBeUndefined();
    });
  });

  it("never puts growFrom on a hit", async () => {
    await LocalPublicDatasetRelationCache.write(makePublicCacheWrite());

    const { hits } = await LocalPublicDatasetRelationCache.probe([
      makePublicCacheKey(),
    ]);

    expect(hits).toHaveLength(1);
    expect(hits[0]).not.toHaveProperty("growFrom");
  });
});

describe("LocalPublicDatasetRelationCache.readPayload", () => {
  it("returns the row's stored payload for a servable entry", async () => {
    await LocalPublicDatasetRelationCache.write(makePublicCacheWrite());
    const { hits } = await LocalPublicDatasetRelationCache.probe([
      makePublicCacheKey(),
    ]);

    // Not asserting `instanceof Blob` or `.size`: fake-indexeddb's
    // structured clone downgrades a Blob to a plain object in this jsdom
    // harness, which no real browser does. Presence is what this covers.
    const readBack = await LocalPublicDatasetRelationCache.readPayload(
      hits[0]!.entry,
    );

    expect(readBack).toBeDefined();
  });

  it("returns undefined once the underlying row has been deleted", async () => {
    await LocalPublicDatasetRelationCache.write(makePublicCacheWrite());
    const { hits } = await LocalPublicDatasetRelationCache.probe([
      makePublicCacheKey(),
    ]);
    await db.LocalPublicDataset.delete([DASHBOARD_ID, DATASET_A]);

    const readBack = await LocalPublicDatasetRelationCache.readPayload(
      hits[0]!.entry,
    );

    expect(readBack).toBeUndefined();
  });
});

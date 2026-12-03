import {
  atMinute,
  buildCheckpoint,
  buildConnection,
  buildDrive,
  createFakeConfig,
  createRecorder,
  createTestStores,
  getCheckpointsFor,
  getCheckpointValues,
  getDatasetIds,
  runEngine,
  runEngineFailure,
} from "@etl/EtlEngine/createEtlEngine/__tests__/createEtlEngine.fixtures";
import { createInMemoryCheckpointStore } from "@etl/stores/InMemoryCheckpointStore/createInMemoryCheckpointStore";
import { createInMemoryListingsStore } from "@etl/stores/InMemoryListingsStore/createInMemoryListingsStore";
import { describe, expect, it } from "vitest";
import type {
  FakeConnection,
  FakePage,
} from "@etl/EtlEngine/createEtlEngine/__tests__/createEtlEngine.fixtures";
import type {
  CheckpointStore,
  ListingsStore,
} from "@etl/stores/EtlStores.types";

describe("createEtlEngine (checkpoints)", () => {
  it("advances the checkpoint after each loaded page", async () => {
    const listings = createInMemoryListingsStore();
    const checkpoints = getCheckpointsFor(listings);

    await runEngine(
      createFakeConfig({
        drives: [
          buildDrive("a", [
            [buildConnection("c1", 1), buildConnection("c2", 2)],
            [buildConnection("c3", 3)],
          ]),
        ],
        recorder: createRecorder(),
        stores: createTestStores(listings),
      }),
    );

    expect([
      getCheckpointValues(checkpoints),
      checkpoints.getWriteCount(),
    ]).toEqual([[["a", atMinute(3)]], 2]);
  });

  it("resumes a failed crawl from its last loaded page", async () => {
    const listings = createInMemoryListingsStore();
    const pages: FakePage[] = [
      [buildConnection("c1", 1), buildConnection("c2", 2)],
      [buildConnection("c3", 3)],
    ];
    await runEngine(
      createFakeConfig({
        drives: [buildDrive("a", pages, 1)],
        recorder: createRecorder(),
        stores: createTestStores(listings),
      }),
    ).catch(() => {
      return undefined;
    });
    const recorder = createRecorder();

    await runEngine(
      createFakeConfig({
        drives: [buildDrive("a", pages)],
        recorder,
        stores: createTestStores(listings),
      }),
      { mode: "incremental" },
    );

    expect(recorder.windows.get("a")?.since).toEqual(atMinute(2));
  });

  it("keeps a future-dated connection from moving the checkpoint", async () => {
    const listings = createInMemoryListingsStore();
    const futureConnection: FakeConnection = {
      id: "future",
      modifiedAt: new Date("2099-01-01T00:00:00.000Z"),
      relationCount: 1,
    };

    await runEngine(
      createFakeConfig({
        drives: [
          buildDrive("a", [[buildConnection("c1", 1), futureConnection]]),
        ],
        recorder: createRecorder(),
        stores: createTestStores(listings),
      }),
    );

    expect(getCheckpointValues(getCheckpointsFor(listings))).toEqual([
      ["a", atMinute(1)],
    ]);
  });

  it("does not advance the checkpoint from a since later than it", async () => {
    const checkpoints = createInMemoryCheckpointStore({
      checkpoints: [buildCheckpoint("a", 5)],
    });

    await runEngine(
      createFakeConfig({
        drives: [buildDrive("a", [[buildConnection("c1", 11)]])],
        recorder: createRecorder(),
        stores: createTestStores(createInMemoryListingsStore(), checkpoints),
      }),
      { mode: "full", since: atMinute(10) },
    );

    expect(getCheckpointValues(checkpoints)).toEqual([["a", atMinute(5)]]);
  });

  it("does not create a checkpoint from an explicit since", async () => {
    const checkpoints = createInMemoryCheckpointStore();

    await runEngine(
      createFakeConfig({
        drives: [buildDrive("a", [[buildConnection("c1", 11)]])],
        recorder: createRecorder(),
        stores: createTestStores(createInMemoryListingsStore(), checkpoints),
      }),
      { mode: "full", since: atMinute(10) },
    );

    expect(checkpoints.getCheckpoints()).toEqual([]);
  });

  it("advances the checkpoint from a since at or before it", async () => {
    const checkpoints = createInMemoryCheckpointStore({
      checkpoints: [buildCheckpoint("a", 5)],
    });

    await runEngine(
      createFakeConfig({
        drives: [buildDrive("a", [[buildConnection("c1", 6)]])],
        recorder: createRecorder(),
        stores: createTestStores(createInMemoryListingsStore(), checkpoints),
      }),
      { mode: "full", since: atMinute(5) },
    );

    expect(getCheckpointValues(checkpoints)).toEqual([["a", atMinute(6)]]);
  });

  it("never moves the checkpoint backward", async () => {
    const checkpoints = createInMemoryCheckpointStore({
      checkpoints: [buildCheckpoint("a", 10)],
    });

    await runEngine(
      createFakeConfig({
        drives: [
          buildDrive("a", [
            [buildConnection("c1", 2), buildConnection("c2", 3)],
          ]),
        ],
        recorder: createRecorder(),
        stores: createTestStores(createInMemoryListingsStore(), checkpoints),
      }),
      { mode: "full", since: atMinute(1) },
    );

    expect([
      getCheckpointValues(checkpoints),
      checkpoints.getWriteCount(),
    ]).toEqual([[["a", atMinute(10)]], 0]);
  });

  it("advances the checkpoint in a full run from the start", async () => {
    const checkpoints = createInMemoryCheckpointStore();

    await runEngine(
      createFakeConfig({
        drives: [buildDrive("a", [[buildConnection("c1", 1)]])],
        recorder: createRecorder(),
        stores: createTestStores(createInMemoryListingsStore(), checkpoints),
      }),
    );

    expect(getCheckpointValues(checkpoints)).toEqual([["a", atMinute(1)]]);
  });

  it("writes no checkpoint for a pipeline without incremental config", async () => {
    const checkpoints = createInMemoryCheckpointStore();

    await runEngine(
      createFakeConfig({
        drives: [buildDrive("a", [[buildConnection("c1", 1)]])],
        recorder: createRecorder(),
        stores: createTestStores(createInMemoryListingsStore(), checkpoints),
        isIncremental: false,
      }),
    );

    expect(checkpoints.getWriteCount()).toBe(0);
  });

  it("fails a drive whose checkpoint cannot be written and keeps its rows", async () => {
    const listings = createInMemoryListingsStore();
    const failingCheckpoints: CheckpointStore = {
      read: async () => {
        return undefined;
      },
      write: async () => {
        throw new Error("checkpoint write failed");
      },
    };

    const error = await runEngineFailure(
      createFakeConfig({
        drives: [buildDrive("a", [[buildConnection("c1", 1)]])],
        recorder: createRecorder(),
        stores: createTestStores(listings, failingCheckpoints),
      }),
    );

    expect([
      error.report.crawls[0]?.error,
      error.report.crawls[0]?.connectionsFetched,
      error.report.crawls[0]?.relationsWritten,
      getDatasetIds(listings),
    ]).toEqual(["checkpoint write failed", 1, 1, ["c1"]]);
  });

  it("leaves the checkpoint at the last loaded page when a later page fails to load", async () => {
    const listings = createInMemoryListingsStore();
    const checkpoints = createInMemoryCheckpointStore();
    let upsertCalls = 0;
    const failingListings: ListingsStore = {
      ...listings,
      upsertListingsWithColumns: async (entries) => {
        upsertCalls += 1;
        if (upsertCalls === 2) {
          throw new Error("upsert failed");
        }
        return listings.upsertListingsWithColumns(entries);
      },
    };

    await runEngineFailure(
      createFakeConfig({
        drives: [
          buildDrive("a", [
            [buildConnection("c1", 1)],
            [buildConnection("c2", 2)],
          ]),
        ],
        recorder: createRecorder(),
        stores: createTestStores(failingListings, checkpoints),
      }),
    );

    expect(getCheckpointValues(checkpoints)).toEqual([["a", atMinute(1)]]);
  });
});

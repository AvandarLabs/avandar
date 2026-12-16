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
  getUpsertedRowCount,
  runEngine,
} from "@etl/EtlEngine/createEtlEngine/__tests__/createEtlEngine.fixtures";
import { createInMemoryCheckpointStore } from "@etl/stores/InMemoryCheckpointStore/createInMemoryCheckpointStore";
import { createInMemoryListingsStore } from "@etl/stores/InMemoryListingsStore/createInMemoryListingsStore";
import { describe, expect, it } from "vitest";
import type { FakePage } from "@etl/EtlEngine/createEtlEngine/__tests__/createEtlEngine.fixtures";

describe("createEtlEngine (windows and resuming)", () => {
  describe("windows", () => {
    it("starts each drive of an incremental run at its own checkpoint", async () => {
      const recorder = createRecorder();
      const checkpoints = createInMemoryCheckpointStore({
        checkpoints: [buildCheckpoint("a", 10), buildCheckpoint("b", 20)],
      });

      await runEngine(
        createFakeConfig({
          drives: [buildDrive("a", [[]]), buildDrive("b", [[]])],
          recorder,
          stores: createTestStores(createInMemoryListingsStore(), checkpoints),
        }),
        { mode: "incremental" },
      );

      expect([
        recorder.windows.get("a")?.since,
        recorder.windows.get("b")?.since,
      ]).toEqual([atMinute(10), atMinute(20)]);
    });

    it("starts an incremental drive with no checkpoint at no lower bound", async () => {
      const recorder = createRecorder();

      await runEngine(
        createFakeConfig({
          drives: [buildDrive("a", [[]])],
          recorder,
          stores: createTestStores(),
        }),
        { mode: "incremental" },
      );

      expect(recorder.windows.get("a")?.since).toBeUndefined();
    });

    it("ignores the checkpoint in a full run", async () => {
      const recorder = createRecorder();
      const checkpoints = createInMemoryCheckpointStore({
        checkpoints: [buildCheckpoint("a", 10)],
      });

      await runEngine(
        createFakeConfig({
          drives: [buildDrive("a", [[]])],
          recorder,
          stores: createTestStores(createInMemoryListingsStore(), checkpoints),
        }),
      );

      expect(recorder.windows.get("a")?.since).toBeUndefined();
    });

    it("lets an explicit since win over the checkpoint", async () => {
      const recorder = createRecorder();
      const checkpoints = createInMemoryCheckpointStore({
        checkpoints: [buildCheckpoint("a", 30)],
      });

      await runEngine(
        createFakeConfig({
          drives: [buildDrive("a", [[]])],
          recorder,
          stores: createTestStores(createInMemoryListingsStore(), checkpoints),
        }),
        { mode: "incremental", since: atMinute(5) },
      );

      expect(recorder.windows.get("a")?.since).toEqual(atMinute(5));
    });

    it("uses an explicit since as a full run's lower bound", async () => {
      const recorder = createRecorder();

      await runEngine(
        createFakeConfig({
          drives: [buildDrive("a", [[]])],
          recorder,
          stores: createTestStores(),
        }),
        { mode: "full", since: atMinute(5) },
      );

      expect(recorder.windows.get("a")?.since).toEqual(atMinute(5));
    });

    it("passes until to extract and does not write a connection at exactly until", async () => {
      const recorder = createRecorder();
      const listings = createInMemoryListingsStore();

      await runEngine(
        createFakeConfig({
          drives: [
            buildDrive("a", [
              [buildConnection("c1", 1), buildConnection("c2", 5)],
            ]),
          ],
          recorder,
          stores: createTestStores(listings),
        }),
        { mode: "full", until: atMinute(5) },
      );

      expect([recorder.windows.get("a"), getDatasetIds(listings)]).toEqual([
        { since: undefined, until: atMinute(5) },
        ["c1"],
      ]);
    });

    it("fetches the connection at the checkpoint again without rewriting it", async () => {
      const listings = createInMemoryListingsStore();
      const drives = [
        buildDrive("a", [[buildConnection("c1", 1), buildConnection("c2", 5)]]),
      ];
      await runEngine(
        createFakeConfig({
          drives,
          recorder: createRecorder(),
          stores: createTestStores(listings),
        }),
      );

      const report = await runEngine(
        createFakeConfig({
          drives,
          recorder: createRecorder(),
          stores: createTestStores(listings),
        }),
        { mode: "incremental" },
      );

      expect([
        report.crawls[0]?.relationsWritten,
        report.crawls[0]?.relationsUnchanged,
      ]).toEqual([0, 1]);
    });
  });

  describe("resuming", () => {
    it("writes every connection exactly once across a failed run and its resume", async () => {
      const listings = createInMemoryListingsStore();
      const pages: FakePage[] = [
        [buildConnection("c1", 1), buildConnection("c2", 2)],
        [buildConnection("c3", 3), buildConnection("c4", 4)],
        [buildConnection("c5", 5), buildConnection("c6", 6)],
        [buildConnection("c7", 7), buildConnection("c8", 8)],
      ];
      await runEngine(
        createFakeConfig({
          drives: [buildDrive("a", pages, 2)],
          recorder: createRecorder(),
          stores: createTestStores(listings),
        }),
      ).catch(() => {
        return undefined;
      });

      await runEngine(
        createFakeConfig({
          drives: [buildDrive("a", pages)],
          recorder: createRecorder(),
          stores: createTestStores(listings),
        }),
        { mode: "incremental" },
      );

      expect([getDatasetIds(listings), getUpsertedRowCount(listings)]).toEqual([
        ["c1", "c2", "c3", "c4", "c5", "c6", "c7", "c8"],
        8,
      ]);
    });

    it("continues after a limited run at the next connection", async () => {
      const listings = createInMemoryListingsStore();
      const drives = [
        buildDrive("a", [
          [buildConnection("c1", 1), buildConnection("c2", 2)],
          [buildConnection("c3", 3), buildConnection("c4", 4)],
        ]),
      ];
      await runEngine(
        createFakeConfig({
          drives,
          recorder: createRecorder(),
          stores: createTestStores(listings),
        }),
        { mode: "full", limit: 3 },
      );

      const report = await runEngine(
        createFakeConfig({
          drives,
          recorder: createRecorder(),
          stores: createTestStores(listings),
        }),
        { mode: "incremental" },
      );

      expect([
        report.crawls[0]?.relationsWritten,
        getDatasetIds(listings).length,
      ]).toEqual([1, 4]);
    });

    it("advances the checkpoint past a connection with no relations", async () => {
      const listings = createInMemoryListingsStore();

      await runEngine(
        createFakeConfig({
          drives: [
            buildDrive("a", [
              [buildConnection("c1", 1), buildConnection("c2", 2, 0)],
            ]),
          ],
          recorder: createRecorder(),
          stores: createTestStores(listings),
        }),
      );

      expect([
        getDatasetIds(listings),
        getCheckpointValues(getCheckpointsFor(listings)),
      ]).toEqual([["c1"], [["a", atMinute(2)]]]);
    });

    it("writes a connection that shares the checkpoint's timestamp on resume", async () => {
      const listings = createInMemoryListingsStore();
      const drives = [
        buildDrive("a", [
          [
            buildConnection("c1", 1),
            buildConnection("c2", 5),
            buildConnection("c3", 5),
          ],
        ]),
      ];
      await runEngine(
        createFakeConfig({
          drives,
          recorder: createRecorder(),
          stores: createTestStores(listings),
        }),
        { mode: "full", limit: 2 },
      );

      const report = await runEngine(
        createFakeConfig({
          drives,
          recorder: createRecorder(),
          stores: createTestStores(listings),
        }),
        { mode: "incremental" },
      );

      expect([
        report.crawls[0]?.relationsWritten,
        getDatasetIds(listings),
      ]).toEqual([1, ["c1", "c2", "c3"]]);
    });
  });
});

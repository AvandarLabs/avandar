import {
  atMinute,
  buildConnection,
  buildDrive,
  buildRelationsFor,
  createFakeConfig,
  createRecorder,
  createTestStores,
  getCrawlStatuses,
  getDatasetIds,
  runEngine,
  runEngineFailure,
} from "@etl/EtlEngine/createEtlEngine/__tests__/createEtlEngine.fixtures";
import { EtlRunFailedError } from "@etl/EtlEngine/EtlRunFailedError";
import { EtlRunOptionsError } from "@etl/EtlEngine/EtlRunOptionsError";
import { createInMemoryListingsStore } from "@etl/stores/InMemoryListingsStore/createInMemoryListingsStore";
import { describe, expect, it } from "vitest";
import type {
  CheckpointStore,
  ListingsStore,
} from "@etl/stores/EtlStores.types";

describe("createEtlEngine (failures, report, and configuration)", () => {
  describe("failures and the report", () => {
    it("reports a failed drive and still crawls the next one", async () => {
      const report = await runEngine(
        createFakeConfig({
          drives: [
            buildDrive("a", [[buildConnection("a1", 1)]], 0),
            buildDrive("b", [[buildConnection("b1", 1)]]),
          ],
          recorder: createRecorder(),
          stores: createTestStores(),
        }),
      );

      expect(getCrawlStatuses(report)).toEqual([
        ["a", "failed", "a failed"],
        ["b", "ok", undefined],
      ]);
    });

    it("rejects naming every drive's error when every drive fails", async () => {
      const run = runEngine(
        createFakeConfig({
          drives: [buildDrive("a", [[]], 0), buildDrive("b", [[]], 0)],
          recorder: createRecorder(),
          stores: createTestStores(),
        }),
      );

      await expect(run).rejects.toThrow(EtlRunFailedError);
      await expect(run).rejects.toThrow("a [all]: a failed; b [all]: b failed");
    });

    it("keeps every failed drive's error, in drive order, on the rejection", async () => {
      const error = await runEngineFailure(
        createFakeConfig({
          drives: [buildDrive("a", [[]], 0), buildDrive("b", [[]], 0)],
          recorder: createRecorder(),
          stores: createTestStores(),
        }),
      );

      const messages = error.errors.map((driveError) => {
        return driveError instanceof Error ? driveError.message : driveError;
      });
      expect([
        messages,
        error.cause instanceof AggregateError,
        (error.cause as AggregateError).errors,
      ]).toEqual([["a failed", "b failed"], true, error.errors]);
    });

    it("reports a drive that throws undefined as failed", async () => {
      const report = await runEngine(
        createFakeConfig({
          drives: [
            buildDrive("a", [[buildConnection("a1", 1)]]),
            buildDrive("b", [[buildConnection("b1", 1)]]),
          ],
          recorder: createRecorder(),
          stores: createTestStores(),
          transform: ({ drive, connection }) => {
            if (drive.key === "a") {
              throw undefined;
            }
            return buildRelationsFor(connection);
          },
        }),
      );

      expect(getCrawlStatuses(report)).toEqual([
        ["a", "failed", "undefined"],
        ["b", "ok", undefined],
      ]);
    });

    it("reports a drive whose key cannot be read as failed under its listDrives position", async () => {
      const report = await runEngine(
        createFakeConfig({
          drives: [
            buildDrive("a", [[buildConnection("a1", 1)]]),
            buildDrive("b", [[buildConnection("b1", 1)]]),
          ],
          recorder: createRecorder(),
          stores: createTestStores(),
          getDriveKey: (drive) => {
            if (drive.key === "a") {
              throw new Error("no key for a");
            }
            return drive.key;
          },
        }),
      );

      expect(getCrawlStatuses(report)).toEqual([
        ["listDrives[0]", "failed", "no key for a"],
        ["b", "ok", undefined],
      ]);
    });

    it("reports a drive whose checkpoint cannot be read as failed and still crawls the next one", async () => {
      const checkpoints: CheckpointStore = {
        read: async ({ driveKey }) => {
          if (driveKey === "a") {
            throw new Error("checkpoint unavailable");
          }
          return undefined;
        },
        write: async () => {
          return undefined;
        },
      };

      const report = await runEngine(
        createFakeConfig({
          drives: [
            buildDrive("a", [[buildConnection("a1", 1)]]),
            buildDrive("b", [[buildConnection("b1", 1)]]),
          ],
          recorder: createRecorder(),
          stores: createTestStores(createInMemoryListingsStore(), checkpoints),
        }),
        { mode: "incremental" },
      );

      expect(getCrawlStatuses(report)).toEqual([
        ["a", "failed", "checkpoint unavailable"],
        ["b", "ok", undefined],
      ]);
    });

    it("fails a drive at a failed upsert and keeps its earlier pages", async () => {
      const listings = createInMemoryListingsStore();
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

      const report = await runEngine(
        createFakeConfig({
          drives: [
            buildDrive("a", [
              [buildConnection("a1", 1)],
              [buildConnection("a2", 2)],
            ]),
            buildDrive("b", [[buildConnection("b1", 1)]]),
          ],
          recorder: createRecorder(),
          stores: createTestStores(failingListings),
        }),
      );

      expect([
        report.crawls[0]?.status,
        report.crawls[0]?.relationsWritten,
        getDatasetIds(listings),
      ]).toEqual(["failed", 1, ["a1", "b1"]]);
    });

    it("fails a drive at a relation updated later than its connection", async () => {
      const listings = createInMemoryListingsStore();

      const error = await runEngineFailure(
        createFakeConfig({
          drives: [
            buildDrive("a", [
              [buildConnection("c1", 1)],
              [buildConnection("c2", 2)],
            ]),
          ],
          recorder: createRecorder(),
          stores: createTestStores(listings),
          transform: ({ connection }) => {
            return buildRelationsFor(connection).map((relation) => {
              return connection.id === "c2"
                ? { ...relation, sourceUpdatedAt: atMinute(9) }
                : relation;
            });
          },
        }),
      );

      expect([
        error.report.crawls[0]?.error,
        getDatasetIds(listings),
      ]).toEqual([
        expect.stringContaining(
          `Drive a returned c2 with a relation updated at ${atMinute(9).toISOString()}, later than the connection's timestamp ${atMinute(2).toISOString()}.`,
        ),
        ["c1"],
      ]);
    });

    it("reports each drive's window, counts, and newest timestamp", async () => {
      const report = await runEngine(
        createFakeConfig({
          drives: [
            buildDrive("a", [
              [buildConnection("c1", 1), buildConnection("c2", 2)],
            ]),
          ],
          recorder: createRecorder(),
          stores: createTestStores(),
        }),
        { mode: "full", since: atMinute(0) },
      );

      expect(report).toEqual({
        pipelineRunId: expect.stringMatching(/^[0-9a-f-]{36}$/),
        mode: "full",
        crawls: [
          {
            driveKey: "a",
            scopeKey: "all",
            window: { since: atMinute(0), until: undefined },
            connectionsFetched: 2,
            relationsWritten: 2,
            relationsUnchanged: 0,
            newestTimestamp: atMinute(2),
            status: "ok",
            startedAt: expect.any(Date),
            finishedAt: expect.any(Date),
            checkpointBefore: undefined,
            checkpointAfter: undefined,
            metrics: expect.objectContaining({
              denominators: expect.objectContaining({ pageCount: 1 }),
            }),
          },
        ],
        startedAt: expect.any(Date),
        finishedAt: expect.any(Date),
        setupMs: expect.any(Number),
      });
    });
  });

  describe("configuration", () => {
    it("rejects an incremental run without incremental config before listing drives", async () => {
      const recorder = createRecorder();

      const run = runEngine(
        createFakeConfig({
          drives: [buildDrive("a", [[]])],
          recorder,
          stores: createTestStores(),
          isIncremental: false,
        }),
        { mode: "incremental" },
      );

      await expect(run).rejects.toThrow(EtlRunOptionsError);
      await expect(run).rejects.toThrow("does not support incremental runs");
      expect(recorder.events).toEqual([]);
    });

    it.each([
      ["since", { since: new Date("2026-10-01T00:00:00Z") }],
      ["until", { until: new Date("2026-10-15T00:00:00Z") }],
    ])(
      "rejects a %s window without incremental config before listing drives",
      async (_name, window) => {
        const recorder = createRecorder();

        const run = runEngine(
          createFakeConfig({
            drives: [buildDrive("a", [[]])],
            recorder,
            stores: createTestStores(),
            isIncremental: false,
          }),
          { mode: "full", ...window },
        );

        await expect(run).rejects.toThrow(EtlRunOptionsError);
        await expect(run).rejects.toThrow(
          "does not support --since or --until",
        );
        expect(recorder.events).toEqual([]);
      },
    );

    it("rejects missing Supabase credentials before listing drives", async () => {
      const recorder = createRecorder();

      await expect(
        runEngine(
          createFakeConfig({
            drives: [buildDrive("a", [[]])],
            recorder,
            supabase: { url: undefined, serviceRoleKey: "service-role-key" },
          }),
        ),
      ).rejects.toThrow("supabase.url");
      expect(recorder.events).toEqual([]);
    });

    it("rejects an incremental pipeline with no checkpoint store before listing drives", async () => {
      const recorder = createRecorder();

      const run = runEngine(
        createFakeConfig({
          drives: [buildDrive("a", [[]])],
          recorder,
          stores: {
            listings: createInMemoryListingsStore(),
            objects: undefined,
          },
        }),
      );

      await expect(run).rejects.toThrow(
        "needs somewhere to keep its checkpoints",
      );
      expect(recorder.events).toEqual([]);
    });

    it.each([Number.NaN, 1.5, -1])(
      "rejects a limit of %s before listing drives",
      async (limit) => {
        const recorder = createRecorder();

        const run = runEngine(
          createFakeConfig({
            drives: [buildDrive("a", [[]])],
            recorder,
            stores: createTestStores(),
          }),
          { mode: "full", limit },
        );

        await expect(run).rejects.toThrow(EtlRunOptionsError);
        await expect(run).rejects.toThrow(
          "limit must be an integer of 0 or more",
        );
        expect(recorder.events).toEqual([]);
      },
    );

    it("skips every drive with a limit of 0", async () => {
      const recorder = createRecorder();

      const report = await runEngine(
        createFakeConfig({
          drives: [buildDrive("a", [[]])],
          recorder,
          stores: createTestStores(),
        }),
        { mode: "full", limit: 0 },
      );

      expect([recorder.events, getCrawlStatuses(report)]).toEqual([
        ["listDrives"],
        [["a", "skipped", undefined]],
      ]);
    });
  });
});

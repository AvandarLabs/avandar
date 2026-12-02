import { NO_CRAWL_METRICS } from "@etl/EtlEngine/crawlMetrics/crawlMetrics";
import {
  atMinute,
  buildCheckpoint,
  buildConnection,
  buildDrive,
  buildRelationsFor,
  createFakeConfig,
  createRecorder,
  createTestStores,
  createTickingClock,
  runEngine,
  runEngineFailure,
} from "@etl/EtlEngine/createEtlEngine/__tests__/createEtlEngine.fixtures";
import { EtlRunOptionsError } from "@etl/EtlEngine/EtlRunOptionsError";
import { createInMemoryCheckpointStore } from "@etl/stores/InMemoryCheckpointStore/createInMemoryCheckpointStore";
import { createInMemoryExecutionStore } from "@etl/stores/InMemoryExecutionStore/createInMemoryExecutionStore";
import { createInMemoryListingsStore } from "@etl/stores/InMemoryListingsStore/createInMemoryListingsStore";
import { describe, expect, it, vi } from "vitest";
import type { EtlStores } from "@etl/EtlEngine/EtlEngine.types";

const INVOCATION = {
  invokedVia: "cli_local",
  cliArgv: ["pipeline", "run", "fake-pipeline"],
} as const;

function _recordingStores(
  executions = createInMemoryExecutionStore(),
): EtlStores {
  return { ...createTestStores(), executions };
}

describe("createEtlEngine (metrics and recording)", () => {
  describe("metrics", () => {
    it("times each crawl's stages and dates it", async () => {
      const report = await runEngine(
        createFakeConfig({
          drives: [
            buildDrive("a", [
              [buildConnection("c1", 1)],
              [buildConnection("c2", 2)],
            ]),
          ],
          recorder: createRecorder(),
          stores: createTestStores(),
          clock: createTickingClock(),
        }),
        { mode: "incremental" },
      );

      const [crawl] = report.crawls;
      const timings = crawl?.metrics.timings;
      expect([
        timings !== undefined && timings.setupMs > 0,
        timings !== undefined && timings.extractMs > 0,
        timings !== undefined && timings.transformMs > 0,
        timings !== undefined && timings.loadWriteMs > 0,
        timings !== undefined && timings.checkpointWriteMs > 0,
        crawl !== undefined &&
          crawl.finishedAt.getTime() > crawl.startedAt.getTime(),
      ]).toEqual([true, true, true, true, true, true]);
    });

    it("counts pages, datasets, and listings, and records the checkpoint before and after", async () => {
      const checkpoints = createInMemoryCheckpointStore({
        checkpoints: [buildCheckpoint("a", 0)],
      });
      const listings = createInMemoryListingsStore();
      const report = await runEngine(
        createFakeConfig({
          drives: [
            buildDrive("a", [
              [buildConnection("c1", 1, 2)],
              [buildConnection("c2", 2)],
            ]),
          ],
          recorder: createRecorder(),
          stores: createTestStores(listings, checkpoints),
        }),
        { mode: "incremental" },
      );

      const [crawl] = report.crawls;
      expect([
        crawl?.metrics.denominators.pageCount,
        crawl?.metrics.denominators.datasetsFetched,
        crawl?.metrics.denominators.listingsConsidered,
        crawl?.metrics.denominators.listingsWritten,
        crawl?.checkpointBefore,
        crawl?.checkpointAfter,
      ]).toEqual([2, 2, 3, 3, atMinute(0), atMinute(2)]);
    });

    it("collects the pipeline's own metrics from transform", async () => {
      const report = await runEngine(
        createFakeConfig({
          drives: [
            buildDrive("a", [
              [buildConnection("c1", 1), buildConnection("c2", 2)],
            ]),
          ],
          recorder: createRecorder(),
          stores: createTestStores(),
          transform: ({ connection, metrics }) => {
            metrics.increment("fake.transforms");
            return buildRelationsFor(connection);
          },
        }),
      );

      expect(report.crawls[0]?.metrics.pipelineMetrics).toEqual({
        "fake.transforms": 2,
      });
    });

    it("reports zero metrics for a crawl skipped by the limit", async () => {
      const report = await runEngine(
        createFakeConfig({
          drives: [
            buildDrive("a", [[buildConnection("a1", 1)]]),
            buildDrive("b", [[buildConnection("b1", 1)]]),
          ],
          recorder: createRecorder(),
          stores: createTestStores(),
        }),
        { mode: "full", limit: 1 },
      );

      expect(report.crawls[1]).toMatchObject({
        status: "skipped",
        metrics: NO_CRAWL_METRICS,
      });
    });
  });

  describe("recording", () => {
    it("records the run's start, one scope per crawl, and its finish", async () => {
      const executions = createInMemoryExecutionStore();
      const report = await runEngine(
        createFakeConfig({
          drives: [
            buildDrive("a", [[buildConnection("a1", 1)]]),
            buildDrive("b", [[buildConnection("b1", 1)]]),
          ],
          recorder: createRecorder(),
          stores: _recordingStores(executions),
        }),
        { mode: "full", invocation: INVOCATION },
      );

      const [execution] = executions.getExecutions();
      expect([
        execution?.start.id,
        execution?.start.invocation,
        execution?.scopes.map((scope) => {
          return [scope.driveKey, scope.status];
        }),
        execution?.outcome?.status,
      ]).toEqual([
        report.pipelineRunId,
        INVOCATION,
        [
          ["a", "succeeded"],
          ["b", "succeeded"],
        ],
        "succeeded",
      ]);
    });

    it("records partially_failed when some crawls fail", async () => {
      const executions = createInMemoryExecutionStore();
      await runEngine(
        createFakeConfig({
          drives: [
            buildDrive("a", [[buildConnection("a1", 1)]], 0),
            buildDrive("b", [[buildConnection("b1", 1)]]),
          ],
          recorder: createRecorder(),
          stores: _recordingStores(executions),
        }),
        { mode: "full", invocation: INVOCATION },
      );

      expect(executions.getExecutions()[0]?.outcome).toMatchObject({
        status: "partially_failed",
        error: "a failed",
      });
    });

    it("records failed, and still rejects, when every crawl fails", async () => {
      const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
      const executions = createInMemoryExecutionStore();
      await runEngineFailure(
        createFakeConfig({
          drives: [buildDrive("a", [[buildConnection("a1", 1)]], 0)],
          recorder: createRecorder(),
          stores: _recordingStores(executions),
        }),
        { mode: "full", invocation: INVOCATION },
      );

      // No warning: the error handler's second finish is skipped, not refused.
      expect([
        executions.getExecutions()[0]?.outcome?.status,
        executions.getExecutions()[0]?.outcome?.error,
        warn.mock.calls.length,
      ]).toEqual(["failed", "a failed", 0]);
      warn.mockRestore();
    });

    it("records the setup time spent when listing drives throws", async () => {
      const executions = createInMemoryExecutionStore();
      const config = createFakeConfig({
        drives: [],
        recorder: createRecorder(),
        stores: _recordingStores(executions),
        clock: createTickingClock(),
      });
      await expect(
        runEngine(
          {
            ...config,
            listDrives: () => {
              throw new Error("listDrives failed");
            },
          },
          { mode: "full", invocation: INVOCATION },
        ),
      ).rejects.toThrow("listDrives failed");

      const outcome = executions.getExecutions()[0]?.outcome;
      expect([
        outcome?.status,
        outcome?.error,
        outcome !== undefined && outcome.setupMs > 0,
      ]).toEqual(["failed", "listDrives failed", true]);
    });

    it("records failed when a requested scope does not exist", async () => {
      const executions = createInMemoryExecutionStore();
      await expect(
        runEngine(
          createFakeConfig({
            drives: [buildDrive("a", [[]])],
            recorder: createRecorder(),
            stores: _recordingStores(executions),
          }),
          { mode: "full", scopes: ["nope"], invocation: INVOCATION },
        ),
      ).rejects.toThrow(EtlRunOptionsError);

      expect(executions.getExecutions()[0]?.outcome?.status).toBe("failed");
    });

    it("records failed, naming the key, when two drives share a key", async () => {
      const executions = createInMemoryExecutionStore();
      const recorder = createRecorder();
      await expect(
        runEngine(
          createFakeConfig({
            drives: [
              buildDrive("a", [[buildConnection("a1", 1)]]),
              buildDrive("a", [[buildConnection("a2", 1)]]),
            ],
            recorder,
            stores: _recordingStores(executions),
          }),
          { mode: "full", invocation: INVOCATION },
        ),
      ).rejects.toThrow("Two drives have the key a");

      expect([
        executions.getExecutions()[0]?.outcome?.status,
        executions.getExecutions()[0]?.scopes,
        recorder.transforms,
      ]).toEqual(["failed", [], []]);
    });

    it("does not record a run rejected before it starts", async () => {
      const executions = createInMemoryExecutionStore();
      await expect(
        runEngine(
          createFakeConfig({
            drives: [buildDrive("a", [[]])],
            recorder: createRecorder(),
            stores: _recordingStores(executions),
            isIncremental: false,
          }),
          { mode: "incremental", invocation: INVOCATION },
        ),
      ).rejects.toThrow(EtlRunOptionsError);

      expect(executions.getExecutions()).toEqual([]);
    });

    it("does not record a run without an invocation", async () => {
      const executions = createInMemoryExecutionStore();
      await runEngine(
        createFakeConfig({
          drives: [buildDrive("a", [[buildConnection("a1", 1)]])],
          recorder: createRecorder(),
          stores: _recordingStores(executions),
        }),
      );

      expect(executions.getExecutions()).toEqual([]);
    });

    it("runs and reports normally when recording fails", async () => {
      const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
      const failing = {
        ...createInMemoryExecutionStore(),
        start: async () => {
          throw new Error("no such function");
        },
      };

      const report = await runEngine(
        createFakeConfig({
          drives: [buildDrive("a", [[buildConnection("a1", 1)]])],
          recorder: createRecorder(),
          stores: { ...createTestStores(), executions: failing },
        }),
        { mode: "full", invocation: INVOCATION },
      );

      expect([report.crawls[0]?.status, warn.mock.calls.length]).toEqual([
        "ok",
        1,
      ]);
      warn.mockRestore();
    });

    it("reports when the run started and finished, and its setup time", async () => {
      const report = await runEngine(
        createFakeConfig({
          drives: [buildDrive("a", [[buildConnection("a1", 1)]])],
          recorder: createRecorder(),
          stores: createTestStores(),
          clock: createTickingClock(),
        }),
      );

      expect([
        report.finishedAt.getTime() > report.startedAt.getTime(),
        report.setupMs > 0,
      ]).toEqual([true, true]);
    });
  });
});

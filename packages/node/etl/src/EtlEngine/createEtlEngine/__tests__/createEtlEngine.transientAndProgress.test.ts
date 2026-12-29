import {
  atMinute,
  buildConnection,
  buildDrive,
  createFakeConfig,
  createRecorder,
  createTestStores,
  createTickingClock,
  getCheckpointValues,
  getCrawlStatuses,
  getDatasetIds,
  runEngine,
} from "@etl/EtlEngine/createEtlEngine/__tests__/createEtlEngine.fixtures";
import { EtlTransientStoreError } from "@etl/stores/EtlTransientStoreError";
import { createInMemoryCheckpointStore } from "@etl/stores/InMemoryCheckpointStore/createInMemoryCheckpointStore";
import { createInMemoryDrivesStore } from "@etl/stores/InMemoryDrivesStore/createInMemoryDrivesStore";
import { createInMemoryListingsStore } from "@etl/stores/InMemoryListingsStore/createInMemoryListingsStore";
import { describe, expect, it } from "vitest";
import type { FakeConfig } from "@etl/EtlEngine/createEtlEngine/__tests__/createEtlEngine.fixtures";
import type {
  EtlClock,
  EtlRunOptions,
  EtlRunProgress,
  EtlStores,
} from "@etl/EtlEngine/EtlEngine.types";
import type { InMemoryCheckpointStore } from "@etl/stores/InMemoryCheckpointStore/createInMemoryCheckpointStore";
import type { InMemoryListingsStore } from "@etl/stores/InMemoryListingsStore/createInMemoryListingsStore";
import { propEq } from "@avandar/utils";

function _noWaitClock(): EtlClock {
  return {
    ...createTickingClock(),
    sleep: async () => {},
  };
}

function _transientError(): EtlTransientStoreError {
  return new EtlTransientStoreError("statement timeout", {
    status: 500,
    code: "57014",
    cause: undefined,
  });
}

function _failFirstCall<TArgs extends unknown[], TResult>(
  method: (...methodArgs: TArgs) => Promise<TResult>,
): (...methodArgs: TArgs) => Promise<TResult> {
  let hasFailed = false;
  return async (...methodArgs) => {
    if (!hasFailed) {
      hasFailed = true;
      throw _transientError();
    }
    return await method(...methodArgs);
  };
}

function _flakyStores(): Readonly<{
  stores: EtlStores;
  listings: InMemoryListingsStore;
  checkpoints: InMemoryCheckpointStore;
}> {
  const listings = createInMemoryListingsStore();
  const checkpoints = createInMemoryCheckpointStore();
  return {
    listings,
    checkpoints,
    stores: {
      listings: {
        ...listings,
        upsertListingsWithColumns: _failFirstCall(
          listings.upsertListingsWithColumns,
        ),
      },
      objects: undefined,
      checkpoints: {
        read: _failFirstCall(checkpoints.read),
        write: _failFirstCall(checkpoints.write),
      },
    },
  };
}

async function _runAndCollectProgress({
  config,
  options,
}: {
  config: FakeConfig;
  options: EtlRunOptions;
}): Promise<unknown[][]> {
  const events: EtlRunProgress[] = [];
  await runEngine(config, {
    ...options,
    onProgress: (event) => {
      events.push(event);
    },
  });
  return events.map((event) => {
    return [
      event.stage,
      event.driveKey,
      `${String(event.crawlNumber)}/${String(event.crawlCount)}`,
      event.connectionsFetched,
      event.columnsFound,
      event.status,
    ];
  });
}

describe("createEtlEngine (transient store failures and progress)", () => {
  describe("transient store failures", () => {
    it("retries a failed checkpoint read, write batch, and checkpoint write, and finishes with every listing and the checkpoint", async () => {
      const flaky = _flakyStores();

      const report = await runEngine(
        createFakeConfig({
          drives: [
            buildDrive("a", [
              [buildConnection("a1", 1), buildConnection("a2", 2)],
              [buildConnection("a3", 3)],
            ]),
          ],
          recorder: createRecorder(),
          stores: flaky.stores,
          clock: _noWaitClock(),
        }),
      );

      expect(getCrawlStatuses(report)).toEqual([["a", "ok", undefined]]);
      expect(getDatasetIds(flaky.listings)).toEqual(["a1", "a2", "a3"]);
      expect(getCheckpointValues(flaky.checkpoints)).toEqual([
        ["a", atMinute(3)],
      ]);
    });

    it("retries a drive row write that failed, so the crawl still runs", async () => {
      const drives = createInMemoryDrivesStore();
      const listings = createInMemoryListingsStore();

      const report = await runEngine(
        createFakeConfig({
          drives: [buildDrive("a", [[buildConnection("a1", 1)]])],
          recorder: createRecorder(),
          stores: {
            ...createTestStores(listings),
            drives: { upsert: _failFirstCall(drives.upsert) },
          },
          clock: _noWaitClock(),
        }),
      );

      expect(getCrawlStatuses(report)).toEqual([["a", "ok", undefined]]);
      expect(drives.getDrives()).toMatchObject([{ driveKey: "a" }]);
      expect(getDatasetIds(listings)).toEqual(["a1"]);
    });

    it("reports each wait as progress and counts it in the crawl's metrics", async () => {
      const progress: EtlRunProgress[] = [];

      const report = await runEngine(
        createFakeConfig({
          drives: [buildDrive("a", [[buildConnection("a1", 1)]])],
          recorder: createRecorder(),
          stores: _flakyStores().stores,
          clock: _noWaitClock(),
        }),
        {
          mode: "full",
          onProgress: (event) => {
            progress.push(event);
          },
        },
      );

      const throttled = progress.filter(propEq("stage", "write_throttled"));
      expect(
        throttled.map((event) => {
          return [event.driveKey, event.throttle?.reason];
        }),
      ).toEqual([
        ["a", "transient_failure"],
        ["a", "transient_failure"],
        ["a", "transient_failure"],
      ]);
      expect(report.crawls[0]?.metrics.pipelineMetrics).toMatchObject({
        "etl.transient_failures": 3,
      });
    });
  });

  describe("progress", () => {
    it("reports each crawl's start, every loaded page, and its end with run totals", async () => {
      const events = await _runAndCollectProgress({
        config: createFakeConfig({
          drives: [
            buildDrive("a", [
              [buildConnection("a1", 1), buildConnection("a2", 2, 2)],
              [buildConnection("a3", 3)],
            ]),
            buildDrive("b", [[buildConnection("b1", 1)]]),
          ],
          recorder: createRecorder(),
          stores: createTestStores(),
        }),
        options: { mode: "full" },
      });

      expect(events).toEqual([
        ["crawl_started", "a", "1/2", 0, 0, undefined],
        ["page_loaded", "a", "1/2", 2, 3, undefined],
        ["page_loaded", "a", "1/2", 3, 4, undefined],
        ["crawl_finished", "a", "1/2", 3, 4, "ok"],
        ["crawl_started", "b", "2/2", 3, 4, undefined],
        ["page_loaded", "b", "2/2", 4, 5, undefined],
        ["crawl_finished", "b", "2/2", 4, 5, "ok"],
      ]);
    });

    it("reports a crawl the limit skips only as finished, with the limit", async () => {
      const events: EtlRunProgress[] = [];

      await runEngine(
        createFakeConfig({
          drives: [
            buildDrive("a", [
              [buildConnection("a1", 1), buildConnection("a2", 2)],
            ]),
            buildDrive("b", [[buildConnection("b1", 1)]]),
          ],
          recorder: createRecorder(),
          stores: createTestStores(),
        }),
        {
          mode: "full",
          limit: 2,
          onProgress: (event) => {
            events.push(event);
          },
        },
      );

      expect(
        events.map((event) => {
          return [event.stage, event.driveKey, event.limit, event.status];
        }),
      ).toEqual([
        ["crawl_started", "a", 2, undefined],
        ["page_loaded", "a", 2, undefined],
        ["crawl_finished", "a", 2, "ok"],
        ["crawl_finished", "b", 2, "skipped"],
      ]);
    });
  });
});

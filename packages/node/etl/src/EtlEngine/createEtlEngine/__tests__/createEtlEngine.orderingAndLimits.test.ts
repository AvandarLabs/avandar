import {
  atMinute,
  buildConnection,
  buildDrive,
  createFakeConfig,
  createRecorder,
  createTestStores,
  getDatasetIds,
  runEngine,
} from "@etl/EtlEngine/createEtlEngine/__tests__/createEtlEngine.fixtures";
import { EtlRunFailedError } from "@etl/EtlEngine/EtlRunFailedError";
import { OutOfOrderConnectionError } from "@etl/EtlEngine/OutOfOrderConnectionError";
import { createInMemoryListingsStore } from "@etl/stores/InMemoryListingsStore/createInMemoryListingsStore";
import { describe, expect, it } from "vitest";

describe("createEtlEngine (ordering and limits)", () => {
  it("fails a drive whose source returns a connection out of order", async () => {
    const error = await runEngine(
      createFakeConfig({
        drives: [
          buildDrive("a", [
            [buildConnection("c1", 5), buildConnection("c2", 1)],
          ]),
        ],
        recorder: createRecorder(),
        stores: createTestStores(),
      }),
    ).catch((caught: unknown) => {
      return caught;
    });

    expect(error).toBeInstanceOf(EtlRunFailedError);
    expect((error as EtlRunFailedError).report.crawls[0]?.error).toContain(
      "Drive a returned c2",
    );
    expect((error as EtlRunFailedError).errors[0]).toBeInstanceOf(
      OutOfOrderConnectionError,
    );
  });

  it("writes nothing from the out-of-order page and keeps earlier pages", async () => {
    const listings = createInMemoryListingsStore();

    await runEngine(
      createFakeConfig({
        drives: [
          buildDrive("a", [
            [buildConnection("c1", 1)],
            [buildConnection("c2", 5), buildConnection("c3", 2)],
          ]),
        ],
        recorder: createRecorder(),
        stores: createTestStores(listings),
      }),
    ).catch(() => {
      return undefined;
    });

    expect(getDatasetIds(listings)).toEqual(["c1"]);
  });

  it("transforms a connection repeated across overlapping pages once", async () => {
    const recorder = createRecorder();

    // Undropped, the second page's c2 would follow c3 and fail the order
    // check.
    await runEngine(
      createFakeConfig({
        drives: [
          buildDrive("a", [
            [
              buildConnection("c1", 1),
              buildConnection("c2", 2),
              buildConnection("c3", 3),
            ],
            [
              buildConnection("c2", 2),
              buildConnection("c3", 3),
              buildConnection("c4", 4),
            ],
          ]),
        ],
        recorder,
        stores: createTestStores(),
      }),
    );

    expect(recorder.transforms).toEqual(["c1", "c2", "c3", "c4"]);
  });

  it("writes a connection again when it reappears with a newer timestamp", async () => {
    const recorder = createRecorder();
    const listings = createInMemoryListingsStore();

    await runEngine(
      createFakeConfig({
        drives: [
          buildDrive("a", [
            [buildConnection("c1", 1), buildConnection("c2", 2)],
            [buildConnection("c3", 3), buildConnection("c2", 4)],
          ]),
        ],
        recorder,
        stores: createTestStores(listings),
      }),
    );

    const storedC2 = listings.getRows().find((row) => {
      return row.external_dataset_id === "c2";
    });
    expect([recorder.transforms, storedC2?.date_of_last_update]).toEqual([
      ["c1", "c2", "c3", "c2"],
      atMinute(4).toISOString(),
    ]);
  });

  it("does not treat the same connection id in two drives as a repeat", async () => {
    const listings = createInMemoryListingsStore();

    await runEngine(
      createFakeConfig({
        drives: [
          buildDrive("a", [[buildConnection("same", 1)]]),
          buildDrive("b", [[buildConnection("same", 1)]]),
        ],
        recorder: createRecorder(),
        stores: createTestStores(listings),
      }),
    );

    expect(
      listings.getRows().map((row) => {
        return row.api_base_url;
      }),
    ).toEqual(["a", "b"]);
  });

  it("counts the limit across drives", async () => {
    const report = await runEngine(
      createFakeConfig({
        drives: [
          buildDrive("a", [
            [
              buildConnection("a1", 1),
              buildConnection("a2", 2),
              buildConnection("a3", 3),
            ],
          ]),
          buildDrive("b", [
            [buildConnection("b1", 1), buildConnection("b2", 2)],
            [buildConnection("b3", 3), buildConnection("b4", 4)],
          ]),
        ],
        recorder: createRecorder(),
        stores: createTestStores(),
      }),
      { mode: "full", limit: 5 },
    );

    expect(
      report.crawls.map((crawl) => {
        return crawl.connectionsFetched;
      }),
    ).toEqual([3, 2]);
  });

  it("stops fetching once the limit is reached and skips later drives", async () => {
    const recorder = createRecorder();

    const report = await runEngine(
      createFakeConfig({
        drives: [
          buildDrive("a", [
            [buildConnection("a1", 1), buildConnection("a2", 2)],
            [buildConnection("a3", 3)],
          ]),
          buildDrive("b", [[buildConnection("b1", 1)]]),
        ],
        recorder,
        stores: createTestStores(),
      }),
      { mode: "full", limit: 2 },
    );

    expect([recorder.events, report.crawls[1]?.status]).toEqual([
      ["listDrives", "a:page0", "a:closed"],
      "skipped",
    ]);
  });

  it("crawls drives one after another in listDrives order", async () => {
    const recorder = createRecorder();

    await runEngine(
      createFakeConfig({
        drives: [
          buildDrive("a", [
            [buildConnection("a1", 1)],
            [buildConnection("a2", 2)],
          ]),
          buildDrive("b", [[buildConnection("b1", 1)]]),
        ],
        recorder,
        stores: createTestStores(),
      }),
    );

    expect(recorder.events).toEqual([
      "listDrives",
      "a:page0",
      "a:page1",
      "a:closed",
      "b:page0",
      "b:closed",
    ]);
  });

  it("does not check order for a pipeline without incremental config", async () => {
    const listings = createInMemoryListingsStore();

    await runEngine(
      createFakeConfig({
        drives: [
          buildDrive("a", [
            [buildConnection("c1", 5), buildConnection("c2", 1)],
          ]),
        ],
        recorder: createRecorder(),
        stores: createTestStores(listings),
        isIncremental: false,
      }),
    );

    expect(getDatasetIds(listings)).toEqual(["c1", "c2"]);
  });
});

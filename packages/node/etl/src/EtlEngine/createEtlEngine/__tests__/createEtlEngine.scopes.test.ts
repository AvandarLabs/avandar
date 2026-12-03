import {
  atMinute,
  buildCheckpoint,
  buildConnection,
  buildDrive,
  createFakeConfig,
  createRecorder,
  createTestStores,
  getCrawlsSummary,
  runEngine,
} from "@etl/EtlEngine/createEtlEngine/__tests__/createEtlEngine.fixtures";
import { createInMemoryCheckpointStore } from "@etl/stores/InMemoryCheckpointStore/createInMemoryCheckpointStore";
import { createInMemoryListingsStore } from "@etl/stores/InMemoryListingsStore/createInMemoryListingsStore";
import { describe, expect, it } from "vitest";
import type { EtlRunReport, EtlScope } from "@etl/EtlEngine/EtlEngine.types";

const INVALID_SCOPE_LISTS: ReadonlyArray<
  [string, () => readonly EtlScope[], string]
> = [
  [
    "an invalid key",
    () => {
      return [{ key: "Not Valid" }];
    },
    "is not valid",
  ],
  [
    "a repeated key",
    () => {
      return [{ key: "x" }, { key: "x" }];
    },
    "more than once",
  ],
  [
    "no scopes",
    () => {
      return [];
    },
    "declares no scopes",
  ],
  [
    "a throwing listScopes",
    () => {
      throw new Error("no scopes for a");
    },
    "no scopes for a",
  ],
];

function _twoScopes(): readonly EtlScope[] {
  return [{ key: "x" }, { key: "y" }];
}

describe("createEtlEngine (scopes)", () => {
  it("crawls a drive with no listScopes once, as scope all, and keys its rows all", async () => {
    const listings = createInMemoryListingsStore();

    const report = await runEngine(
      createFakeConfig({
        drives: [buildDrive("a", [[buildConnection("c1", 1)]])],
        recorder: createRecorder(),
        stores: createTestStores(listings),
      }),
    );

    expect([
      getCrawlsSummary(report),
      listings.getRows().map((row) => {
        return row.pipeline_scope_keys;
      }),
    ]).toEqual([[["a", "all", "ok"]], [["all"]]]);
  });

  it("crawls each scope of a drive in order, passing the scope to extract and transform", async () => {
    const recorder = createRecorder();

    const report = await runEngine(
      createFakeConfig({
        drives: [buildDrive("a", [[buildConnection("c1", 1)]])],
        recorder,
        stores: createTestStores(),
        listScopes: _twoScopes,
      }),
    );

    expect([
      recorder.events,
      recorder.scopedTransforms,
      getCrawlsSummary(report),
    ]).toEqual([
      ["listDrives", "a/x:page0", "a/x:closed", "a/y:page0", "a/y:closed"],
      ["x:c1", "y:c1"],
      [
        ["a", "x", "ok"],
        ["a", "y", "ok"],
      ],
    ]);
  });

  it("starts each scope of an incremental run at its own checkpoint", async () => {
    const recorder = createRecorder();
    const checkpoints = createInMemoryCheckpointStore({
      checkpoints: [{ ...buildCheckpoint("a", 10), scopeKey: "x" }],
    });

    await runEngine(
      createFakeConfig({
        drives: [buildDrive("a", [[]])],
        recorder,
        stores: createTestStores(createInMemoryListingsStore(), checkpoints),
        listScopes: _twoScopes,
      }),
      { mode: "incremental" },
    );

    expect([
      recorder.scopeWindows.get("a/x")?.since,
      recorder.scopeWindows.get("a/y")?.since,
    ]).toEqual([atMinute(10), undefined]);
  });

  it("keeps one checkpoint per scope", async () => {
    const checkpoints = createInMemoryCheckpointStore();

    await runEngine(
      createFakeConfig({
        drives: [
          {
            key: "a",
            pages: [],
            pagesByScope: {
              x: [[buildConnection("c1", 1)]],
              y: [[buildConnection("c1", 1), buildConnection("c2", 2)]],
            },
          },
        ],
        recorder: createRecorder(),
        stores: createTestStores(createInMemoryListingsStore(), checkpoints),
        listScopes: _twoScopes,
      }),
    );

    expect(
      checkpoints.getCheckpoints().map((checkpoint) => {
        return [checkpoint.scopeKey, checkpoint.highWaterMark];
      }),
    ).toEqual([
      ["x", atMinute(1)],
      ["y", atMinute(2)],
    ]);
  });

  it("records both scopes on a relation two scopes produce, and leaves it unchanged on a rerun", async () => {
    const listings = createInMemoryListingsStore();
    const config = createFakeConfig({
      drives: [buildDrive("a", [[buildConnection("c1", 1)]])],
      recorder: createRecorder(),
      stores: createTestStores(listings),
      listScopes: _twoScopes,
    });

    const first = await runEngine(config);
    const second = await runEngine(config);

    const written = (report: EtlRunReport) => {
      return report.crawls.map((crawl) => {
        return crawl.relationsWritten;
      });
    };
    expect([
      written(first),
      written(second),
      listings.getRows().map((row) => {
        return row.pipeline_scope_keys;
      }),
    ]).toEqual([[1, 1], [0, 0], [["x", "y"]]]);
  });

  it.each(INVALID_SCOPE_LISTS)(
    "fails a drive with %s under scope listScopes and still crawls the next",
    async (_name, scopesForA, message) => {
      const report = await runEngine(
        createFakeConfig({
          drives: [
            buildDrive("a", [[buildConnection("a1", 1)]]),
            buildDrive("b", [[buildConnection("b1", 1)]]),
          ],
          recorder: createRecorder(),
          stores: createTestStores(),
          listScopes: (drive) => {
            return drive.key === "a" ? scopesForA() : [{ key: "all" }];
          },
        }),
      );

      expect([getCrawlsSummary(report), report.crawls[0]?.error]).toEqual([
        [
          ["a", "listScopes", "failed"],
          ["b", "all", "ok"],
        ],
        expect.stringContaining(message),
      ]);
    },
  );

  it("reports a drive whose key cannot be read under scope listScopes", async () => {
    const report = await runEngine(
      createFakeConfig({
        drives: [buildDrive("a", [[]]), buildDrive("b", [[]])],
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

    expect(getCrawlsSummary(report)[0]).toEqual([
      "listDrives[0]",
      "listScopes",
      "failed",
    ]);
  });
});

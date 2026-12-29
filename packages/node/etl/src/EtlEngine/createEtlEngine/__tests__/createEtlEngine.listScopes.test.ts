import {
  buildConnection,
  buildDrive,
  createFakeConfig,
  createRecorder,
  createTestStores,
  getCrawlsSummary,
  runEngine,
  runEngineFailure,
} from "@etl/EtlEngine/createEtlEngine/__tests__/createEtlEngine.fixtures";
import { createEtlEngine } from "@etl/EtlEngine/createEtlEngine/createEtlEngine";
import { EtlRunOptionsError } from "@etl/EtlEngine/EtlRunOptionsError";
import { describe, expect, it } from "vitest";
import type { EtlScope } from "@etl/EtlEngine/EtlEngine.types";
import { prop } from "@avandar/utils";

function _twoScopes(): readonly EtlScope[] {
  return [{ key: "x" }, { key: "y" }];
}

describe("createEtlEngine (requested scopes and listScopes)", () => {
  it("crawls only the scopes a run names", async () => {
    const report = await runEngine(
      createFakeConfig({
        drives: [buildDrive("a", [[]]), buildDrive("b", [[]])],
        recorder: createRecorder(),
        stores: createTestStores(),
        listScopes: (drive) => {
          return drive.key === "a" ? _twoScopes() : [{ key: "z" }];
        },
      }),
      { mode: "full", scopes: ["y"] },
    );

    expect(getCrawlsSummary(report)).toEqual([["a", "y", "ok"]]);
  });

  it("rejects a scope no drive declares before any extract", async () => {
    const recorder = createRecorder();

    const run = runEngine(
      createFakeConfig({
        drives: [buildDrive("a", [[]])],
        recorder,
        stores: createTestStores(),
        listScopes: _twoScopes,
      }),
      { mode: "full", scopes: ["nope"] },
    );

    await expect(run).rejects.toThrow(EtlRunOptionsError);
    await expect(run).rejects.toThrow("has no scope nope");
    expect(recorder.events).toEqual(["listDrives"]);
  });

  it.each([[[] as string[]], [["Not Valid"]]])(
    "rejects the scopes %j before listing drives",
    async (scopes) => {
      const recorder = createRecorder();

      const run = runEngine(
        createFakeConfig({
          drives: [buildDrive("a", [[]])],
          recorder,
          stores: createTestStores(),
        }),
        { mode: "full", scopes },
      );

      await expect(run).rejects.toThrow(EtlRunOptionsError);
      expect(recorder.events).toEqual([]);
    },
  );

  it("counts the limit across scopes", async () => {
    const report = await runEngine(
      createFakeConfig({
        drives: [
          buildDrive("a", [
            [
              buildConnection("c1", 1),
              buildConnection("c2", 2),
              buildConnection("c3", 3),
            ],
          ]),
        ],
        recorder: createRecorder(),
        stores: createTestStores(),
        listScopes: _twoScopes,
      }),
      { mode: "full", limit: 4 },
    );

    expect(
      report.crawls.map(prop("connectionsFetched")),
    ).toEqual([3, 1]);
  });

  it("lists each drive's live scopes without crawling", async () => {
    const recorder = createRecorder();

    const scopes = await createEtlEngine(
      createFakeConfig({
        drives: [buildDrive("a", [[]]), buildDrive("b", [[]])],
        recorder,
        stores: createTestStores(),
        listScopes: (drive) => {
          return drive.key === "a" ? _twoScopes() : [{ key: "all" }];
        },
      }),
    ).listScopes();

    expect([scopes, recorder.events]).toEqual([
      [
        { driveKey: "a", scopeKeys: ["x", "y"] },
        { driveKey: "b", scopeKeys: ["all"] },
      ],
      ["listDrives"],
    ]);
  });

  it("refuses to list scopes when a drive's scopes are invalid", async () => {
    await expect(
      createEtlEngine(
        createFakeConfig({
          drives: [buildDrive("a", [[]])],
          recorder: createRecorder(),
          stores: createTestStores(),
          listScopes: () => {
            return [];
          },
        }),
      ).listScopes(),
    ).rejects.toThrow("could not list the scopes of drive a");
  });

  it("refuses to list scopes when two drives share a key", async () => {
    await expect(
      createEtlEngine(
        createFakeConfig({
          drives: [buildDrive("a", [[]]), buildDrive("a", [[]])],
          recorder: createRecorder(),
          stores: createTestStores(),
        }),
      ).listScopes(),
    ).rejects.toThrow("Two drives have the key a");
  });

  it("lists the default scope without Supabase credentials", async () => {
    const scopes = await createEtlEngine(
      createFakeConfig({
        drives: [buildDrive("a", [[]])],
        recorder: createRecorder(),
        supabase: { url: undefined, serviceRoleKey: undefined },
      }),
    ).listScopes();

    expect(scopes).toEqual([{ driveKey: "a", scopeKeys: ["all"] }]);
  });

  it("rejects with every crawl's report when every crawl fails", async () => {
    const error = await runEngineFailure(
      createFakeConfig({
        drives: [buildDrive("a", [[]], 0)],
        recorder: createRecorder(),
        stores: createTestStores(),
        listScopes: _twoScopes,
      }),
    );

    expect([getCrawlsSummary(error.report), error.message]).toEqual([
      [
        ["a", "x", "failed"],
        ["a", "y", "failed"],
      ],
      "Every crawl failed. a [x]: a/x failed; a [y]: a/y failed",
    ]);
  });
});

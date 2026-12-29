import {
  buildConnection,
  buildDrive,
  createFakeConfig,
  createRecorder,
  createTestStores,
  getCrawlStatuses,
  getDatasetIds,
  PIPELINE_NAME,
  runEngine,
} from "@etl/EtlEngine/createEtlEngine/__tests__/createEtlEngine.fixtures";
import { createInMemoryDrivesStore } from "@etl/stores/InMemoryDrivesStore/createInMemoryDrivesStore";
import { createInMemoryListingsStore } from "@etl/stores/InMemoryListingsStore/createInMemoryListingsStore";
import { describe, expect, it } from "vitest";

describe("createEtlEngine (drives)", () => {
  it("records each drive once, with its labels, and writes its id on every listing", async () => {
    const recorder = createRecorder();
    const listings = createInMemoryListingsStore();
    const drives = createInMemoryDrivesStore();

    await runEngine(
      createFakeConfig({
        drives: [
          buildDrive("a", [
            [buildConnection("a1", 1)],
            [buildConnection("a2", 2)],
          ]),
          buildDrive("b", [[buildConnection("b1", 3)]]),
        ],
        recorder,
        stores: { ...createTestStores(listings), drives },
        listScopes: () => {
          return [{ key: "one" }, { key: "two" }];
        },
        describeDrive: (drive) => {
          return { organizationLabels: { 1: `Label ${drive.key}` } };
        },
      }),
    );

    expect(drives.getUpsertCount()).toBe(2);
    const [driveA, driveB] = drives.getDrives();
    expect(driveA).toMatchObject({
      pipelineName: PIPELINE_NAME,
      driveKey: "a",
      organizationLabels: { 1: "Label a" },
    });
    const driveIdByDataset = Object.fromEntries(
      listings.getRows().map((row) => {
        return [row.external_dataset_id, row.drive_id];
      }),
    );
    expect(driveIdByDataset).toEqual({
      a1: driveA?.id,
      a2: driveA?.id,
      b1: driveB?.id,
    });
  });

  it("records a drive with no labels when the config does not describe drives", async () => {
    const drives = createInMemoryDrivesStore();

    await runEngine(
      createFakeConfig({
        drives: [buildDrive("a", [[buildConnection("a1", 1)]])],
        recorder: createRecorder(),
        stores: { ...createTestStores(), drives },
      }),
    );

    expect(drives.getDrives()).toMatchObject([
      { driveKey: "a", organizationLabels: {} },
    ]);
  });

  it("fails only that drive's crawls when its drive row cannot be written", async () => {
    const recorder = createRecorder();
    const listings = createInMemoryListingsStore();
    const drives = createInMemoryDrivesStore();
    const failingDrives = {
      upsert: async (drive: Parameters<typeof drives.upsert>[0]) => {
        if (drive.driveKey === "a") {
          throw new Error("drives table unavailable");
        }
        return await drives.upsert(drive);
      },
    };

    const report = await runEngine(
      createFakeConfig({
        drives: [
          buildDrive("a", [[buildConnection("a1", 1)]]),
          buildDrive("b", [[buildConnection("b1", 2)]]),
        ],
        recorder,
        stores: { ...createTestStores(listings), drives: failingDrives },
      }),
    );

    expect(getCrawlStatuses(report)).toEqual([
      ["a", "failed", expect.stringContaining("drives table unavailable")],
      ["b", "ok", undefined],
    ]);
    expect(getDatasetIds(listings)).toEqual(["b1"]);
  });

  it("writes no drive row for a crawl the limit skips", async () => {
    const listings = createInMemoryListingsStore();
    const drives = createInMemoryDrivesStore();
    const failingDrives = {
      upsert: async (drive: Parameters<typeof drives.upsert>[0]) => {
        if (drive.driveKey === "b") {
          throw new Error("drives table unavailable");
        }
        return await drives.upsert(drive);
      },
    };

    const report = await runEngine(
      createFakeConfig({
        drives: [
          buildDrive("a", [[buildConnection("a1", 1)]]),
          buildDrive("b", [[buildConnection("b1", 2)]]),
        ],
        recorder: createRecorder(),
        stores: { ...createTestStores(listings), drives: failingDrives },
      }),
      { mode: "full", limit: 1 },
    );

    expect(getCrawlStatuses(report)).toEqual([
      ["a", "ok", undefined],
      ["b", "skipped", undefined],
    ]);
    expect(drives.getUpsertCount()).toBe(1);
    expect(listings.getRows()[0]?.drive_id).toBe(drives.getDrives()[0]?.id);
  });

  it("writes no drive_id when the stores have no drives store", async () => {
    const recorder = createRecorder();
    const listings = createInMemoryListingsStore();

    await runEngine(
      createFakeConfig({
        drives: [buildDrive("a", [[buildConnection("a1", 1)]])],
        recorder,
        stores: createTestStores(listings),
      }),
    );

    expect(listings.getRows()[0]?.drive_id).toBeNull();
  });
});

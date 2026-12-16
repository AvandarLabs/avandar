import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  resetEtlPathsRootForTesting,
  setEtlPathsRootForTesting,
} from "@etl/EtlEngine/etlPaths";
import {
  buildApiRelation,
  buildParquetRelation,
  createLoadPageContext,
} from "@etl/EtlEngine/loadRelationsPage/__tests__/loadRelationsPage.fixtures";
import { loadRelationsPage } from "@etl/EtlEngine/loadRelationsPage/loadRelationsPage";
import { createInMemoryListingsStore } from "@etl/stores/InMemoryListingsStore/createInMemoryListingsStore";
import { createInMemoryObjectStore } from "@etl/stores/InMemoryObjectStore/createInMemoryObjectStore";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { EtlStores } from "@etl/EtlEngine/EtlEngine.types";

describe("loadRelationsPage (with a Parquet relation)", () => {
  let testRoot: string;

  beforeEach(async () => {
    testRoot = await mkdtemp(join(tmpdir(), "etl-load-page-"));
    setEtlPathsRootForTesting(testRoot);
    await writeFile(join(testRoot, "WDICSV.csv"), "a,b\n1,x\n");
  });

  afterEach(async () => {
    resetEtlPathsRootForTesting();
    await rm(testRoot, { force: true, recursive: true });
  });

  it("writes both listing kinds in one call, in page order", async () => {
    const listings = createInMemoryListingsStore();

    await loadRelationsPage({
      relations: [
        buildApiRelation(1),
        buildParquetRelation(join(testRoot, "WDICSV.csv")),
        buildApiRelation(2),
      ],
      context: createLoadPageContext(
        { listings, objects: createInMemoryObjectStore() },
        { bucket: "opendata" },
      ),
    });

    expect(
      listings.getUpsertBatches().map((batch) => {
        return batch.map(({ row }) => {
          return row.external_dataset_id;
        });
      }),
    ).toEqual([["ds-001", "WDICSV", "ds-002"]]);
  });

  it("uploads the object before writing its row", async () => {
    const events: string[] = [];
    const listings = createInMemoryListingsStore();
    const objects = createInMemoryObjectStore();
    const stores: EtlStores = {
      listings: {
        ...listings,
        upsertListingsWithColumns: async (entries) => {
          events.push("upsert");
          return listings.upsertListingsWithColumns(entries);
        },
      },
      objects: {
        ...objects,
        upload: async (args) => {
          events.push("upload");
          return objects.upload(args);
        },
      },
    };

    await loadRelationsPage({
      relations: [buildParquetRelation(join(testRoot, "WDICSV.csv"))],
      context: createLoadPageContext(stores, {
        pipelineName: "world-bank__wdi",
        service: undefined,
        driveKey: "world-bank__wdi",
        bucket: "opendata",
      }),
    });

    expect(events).toEqual(["upload", "upsert"]);
  });
});

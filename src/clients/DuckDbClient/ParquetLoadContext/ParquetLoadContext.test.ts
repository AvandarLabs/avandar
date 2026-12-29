/**
 * Unit tests for `ParquetLoadContext`, verifying lease-object and dataset
 * scoping plus cleanup in `finally` on both resolve and reject.
 */

import { describe, expect, it } from "vitest";
import { ParquetLoadContext } from "@/clients/DuckDbClient/ParquetLoadContext/ParquetLoadContext";
import type { DatasetDuckDbLease } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";

const DATASET_A = "22222222-2222-4222-8222-222222222222";
const DATASET_B = "33333333-3333-4333-8333-333333333333";

function _makeLease(): DatasetDuckDbLease {
  return { datasetIds: new Set([DATASET_A, DATASET_B]) } as DatasetDuckDbLease;
}

describe("ParquetLoadContext", () => {
  it("scopes context strictly by lease object and dataset name", async () => {
    const leaseA = _makeLease();
    const leaseB = _makeLease();
    const expectedContext = {
      checkStoredHeaders: true,
      requiredLocationInputColumns: ["street", "city"],
    } as const;

    const observed = await ParquetLoadContext.runWithContext(
      {
        datasetDuckDbLease: leaseA,
        tableName: DATASET_A,
        context: expectedContext,
      },
      async () => {
        return {
          matching: ParquetLoadContext.get({
            datasetDuckDbLease: leaseA,
            tableName: DATASET_A,
          }),
          otherDataset: ParquetLoadContext.get({
            datasetDuckDbLease: leaseA,
            tableName: DATASET_B,
          }),
          otherLease: ParquetLoadContext.get({
            datasetDuckDbLease: leaseB,
            tableName: DATASET_A,
          }),
        };
      },
    );

    expect(observed.matching).toEqual(expectedContext);
    expect(observed.otherDataset).toBeUndefined();
    expect(observed.otherLease).toBeUndefined();
    expect(
      ParquetLoadContext.get({
        datasetDuckDbLease: leaseA,
        tableName: DATASET_A,
      }),
    ).toBeUndefined();
  });

  it("clears context in finally even when the wrapped operation throws", async () => {
    const lease = _makeLease();

    await expect(
      ParquetLoadContext.runWithContext(
        {
          datasetDuckDbLease: lease,
          tableName: DATASET_A,
          context: { checkStoredHeaders: true },
        },
        async () => {
          expect(
            ParquetLoadContext.get({
              datasetDuckDbLease: lease,
              tableName: DATASET_A,
            }),
          ).toEqual({ checkStoredHeaders: true });
          throw new Error("load failed");
        },
      ),
    ).rejects.toThrow("load failed");

    expect(
      ParquetLoadContext.get({
        datasetDuckDbLease: lease,
        tableName: DATASET_A,
      }),
    ).toBeUndefined();
  });
});

/** Pins the in-memory record of which columns DuckDB currently holds. */

import { beforeEach, describe, expect, it } from "vitest";
import { QueryableRelationColumns } from "@/clients/qetl/QueryMediator/QueryableRelationColumns/QueryableRelationColumns";
import { getProjectionKey } from "@/clients/qetl/QueryMediator/relationLoading/getColumnReplacementsFromColumns/getColumnReplacementsFromColumns";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";

const DATASET_ID = "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa" as Dataset.Id;

describe("QueryableRelationColumns", () => {
  beforeEach(() => {
    QueryableRelationColumns.clear();
  });

  it("remembers a finite set until forgotten", () => {
    QueryableRelationColumns.remember({
      datasetId: DATASET_ID,
      columns: ["a", "b"],
      staleAt: undefined,
    });
    expect(QueryableRelationColumns.getColumns(DATASET_ID)).toEqual(["a", "b"]);
    QueryableRelationColumns.forget(DATASET_ID);
    expect(QueryableRelationColumns.getColumns(DATASET_ID)).toBeUndefined();
  });

  it("remembers 'all'", () => {
    QueryableRelationColumns.remember({
      datasetId: DATASET_ID,
      columns: "all",
      staleAt: undefined,
    });
    expect(QueryableRelationColumns.getColumns(DATASET_ID)).toBe("all");
  });

  it("reports a loaded relation stale once its stale-at time has passed", () => {
    QueryableRelationColumns.remember({
      datasetId: DATASET_ID,
      columns: "all",
      staleAt: 1_000,
    });
    expect(
      QueryableRelationColumns.isStale({ datasetId: DATASET_ID, now: 999 }),
    ).toBe(false);
    expect(
      QueryableRelationColumns.isStale({ datasetId: DATASET_ID, now: 1_000 }),
    ).toBe(true);
  });

  it("never reports a relation stale when it has no stale-at time", () => {
    QueryableRelationColumns.remember({
      datasetId: DATASET_ID,
      columns: "all",
      staleAt: undefined,
    });
    expect(
      QueryableRelationColumns.isStale({
        datasetId: DATASET_ID,
        now: Number.MAX_SAFE_INTEGER,
      }),
    ).toBe(false);
  });

  it("reports the projection a view was built with as current only for that key", () => {
    QueryableRelationColumns.remember({
      datasetId: DATASET_ID,
      columns: "all",
      staleAt: undefined,
      projectionKey: "key-1",
    });

    expect(
      QueryableRelationColumns.isProjectionCurrent({
        datasetId: DATASET_ID,
        projectionKey: "key-1",
      }),
    ).toBe(true);
    expect(
      QueryableRelationColumns.isProjectionCurrent({
        datasetId: DATASET_ID,
        projectionKey: "key-2",
      }),
    ).toBe(false);
  });

  it("never judges a view recorded without a key out of date", () => {
    QueryableRelationColumns.remember({
      datasetId: DATASET_ID,
      columns: "all",
      staleAt: undefined,
    });

    expect(
      QueryableRelationColumns.isProjectionCurrent({
        datasetId: DATASET_ID,
        projectionKey: "key-1",
      }),
    ).toBe(true);
  });

  it("judges a view loaded outside the recorder current only while it needs no projection", () => {
    // An upload's transcode loads its table as stored, with no renames,
    // casts, or conversions.
    expect(
      QueryableRelationColumns.isProjectionCurrent({
        datasetId: DATASET_ID,
        projectionKey: getProjectionKey([]),
      }),
    ).toBe(true);
    expect(
      QueryableRelationColumns.isProjectionCurrent({
        datasetId: DATASET_ID,
        projectionKey: "key-1",
      }),
    ).toBe(false);
  });

  it("names the earliest stale-at time among the datasets it is asked about", () => {
    const otherId = "bbbbbbbb-2222-4222-8222-bbbbbbbbbbbb" as Dataset.Id;
    QueryableRelationColumns.remember({
      datasetId: DATASET_ID,
      columns: "all",
      staleAt: 5_000,
    });
    QueryableRelationColumns.remember({
      datasetId: otherId,
      columns: "all",
      staleAt: 2_000,
    });

    expect(
      QueryableRelationColumns.getEarliestStaleAt([DATASET_ID, otherId]),
    ).toBe(2_000);
  });

  it("names no stale-at time when none of the datasets goes stale", () => {
    QueryableRelationColumns.remember({
      datasetId: DATASET_ID,
      columns: "all",
      staleAt: undefined,
    });

    expect(
      QueryableRelationColumns.getEarliestStaleAt([DATASET_ID]),
    ).toBeUndefined();
  });

  it("remembers what a view's rows were read from until they are replaced", () => {
    const virtualSources = [
      { datasetId: "upload-1", state: "unbound" },
    ] as const;
    QueryableRelationColumns.remember({
      datasetId: DATASET_ID,
      columns: "all",
      staleAt: undefined,
      locationJoinState: "joined",
      virtualSources,
    });
    expect(QueryableRelationColumns.getVirtualSources(DATASET_ID)).toEqual(
      virtualSources,
    );
    expect(QueryableRelationColumns.getLocationJoinState(DATASET_ID)).toBe(
      "joined",
    );
    QueryableRelationColumns.remember({
      datasetId: DATASET_ID,
      columns: "all",
      staleAt: undefined,
    });
    expect(
      QueryableRelationColumns.getVirtualSources(DATASET_ID),
    ).toBeUndefined();
    expect(
      QueryableRelationColumns.getLocationJoinState(DATASET_ID),
    ).toBeUndefined();
  });
});

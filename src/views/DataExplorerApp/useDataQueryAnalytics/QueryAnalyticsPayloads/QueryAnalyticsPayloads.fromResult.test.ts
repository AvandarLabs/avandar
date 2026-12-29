import { describe, expect, it } from "vitest";
import { QueryAnalyticsPayloads } from "@/views/DataExplorerApp/useDataQueryAnalytics/QueryAnalyticsPayloads/QueryAnalyticsPayloads";

describe("QueryAnalyticsPayloads.fromResult", () => {
  it("reports the result size and timing the run itself recorded", () => {
    const payload = QueryAnalyticsPayloads.fromResult({
      runMetadata: {
        trigger: "sql_submit",
        runId: 3,
        durationMs: 128.6,
        outcome: "success",
        didAutoLimit: true,
        rowCount: 42,
        columnCount: 2,
        source: "rawSql",
        dataSourceType: "dataset",
      },
    });

    expect(payload).toEqual({
      trigger: "sql_submit",
      source: "rawSql",
      dataSourceType: "dataset",
      rowCount: 42,
      columnCount: 2,
      durationMs: 129,
      didAutoLimit: true,
    });
  });

  it("rounds a sub-millisecond duration down to zero", () => {
    const payload = QueryAnalyticsPayloads.fromResult({
      runMetadata: {
        trigger: "structured_change",
        runId: 1,
        durationMs: 0.4,
        outcome: "success",
        didAutoLimit: false,
        rowCount: 0,
        columnCount: 0,
        source: "structured",
        dataSourceType: "entity",
      },
    });

    expect(payload.durationMs).toBe(0);
  });
});

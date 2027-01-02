import { describe, expect, it } from "vitest";
import {
  beginDataAgentRun,
  createDataAgentRunState,
} from "./DataAgentRunState";

describe("beginDataAgentRun", () => {
  it("keeps earlier user texts and clears the previous query", () => {
    const previous = createDataAgentRunState();
    previous.userTexts = ["Are the two datasets appendable?"];
    previous.queryRuns = 2;
    previous.needsEscalation = true;
    previous.lastQuery = {
      sql: "SELECT 1",
      summary: "One row.",
      outcome: { kind: "rows", columns: [], rowCount: 1 },
    };

    const nextState = beginDataAgentRun(previous, "Try again");

    expect(nextState.userTexts).toEqual([
      "Are the two datasets appendable?",
      "Try again",
    ]);
    expect(nextState.queryRuns).toBe(0);
    expect(nextState.needsEscalation).toBe(false);
    expect(nextState.lastQuery).toBeUndefined();
  });

  it("clears the previous query when merged into the live state", () => {
    const previous = createDataAgentRunState();
    previous.lastQuery = {
      sql: "SELECT 1",
      summary: "One row.",
      outcome: { kind: "rows", columns: [], rowCount: 1 },
    };

    const merged = { ...previous, ...beginDataAgentRun(previous, "Again") };

    expect(merged.lastQuery).toBeUndefined();
  });

  it("keeps the columns the model was told about", () => {
    const previous = createDataAgentRunState();
    previous.describedColumns = [
      {
        toolCallId: "call-1",
        datasetId: "requests",
        tableName: "requests",
        description: {
          alias: "t0",
          details: { rowCount: 90, columns: [] },
          asksForLabels: true,
          sharedLists: [{ columnName: "Estado", labels: ["Recibida"] }],
          droppedColumnNames: [],
        },
      },
    ];

    const merged = { ...previous, ...beginDataAgentRun(previous, "Again") };

    expect(merged.describedColumns).toBe(previous.describedColumns);
  });

  it("starts over on filters the app could not read", () => {
    const previous = createDataAgentRunState();
    previous.hasAskedForPlainFilter = true;
    previous.unreadLabelUse = [{ columnName: "Estado", labels: ["Recibida"] }];

    const merged = { ...previous, ...beginDataAgentRun(previous, "Again") };

    expect(merged.hasAskedForPlainFilter).toBeUndefined();
    expect(merged.unreadLabelUse).toBeUndefined();
  });

  it("clears the dashboard block the previous answer added", () => {
    const previous = createDataAgentRunState();
    previous.dashboardBlock = { summary: "Added a heading to COVID 2022." };

    const merged = { ...previous, ...beginDataAgentRun(previous, "Again") };

    expect(merged.dashboardBlock).toBeUndefined();
  });
});

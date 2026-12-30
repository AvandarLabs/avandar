import { describe, expect, it } from "vitest";
import { isSchemaAnswerTurn } from "@/lib/agent/schemaAnswer/isSchemaAnswerTurn";
import {
  beginDataAgentRun,
  createDataAgentRunState,
} from "./DataAgentRunState";

describe("beginDataAgentRun", () => {
  it("classifies the isolated latest question while retaining schema retries", () => {
    const initial = beginDataAgentRun({
      previous: createDataAgentRunState(),
      message: "List the columns",
    });
    const retry = beginDataAgentRun({
      previous: initial,
      message: "Try again",
    });
    expect(isSchemaAnswerTurn(retry.userTexts)).toBe(true);
    const nextState = beginDataAgentRun({
      previous: initial,
      message:
        "Earlier in this conversation: List the columns\n\nShow null counts in these two columns",
      latestQuestion: "Show null counts in these two columns",
    });
    expect(nextState.userTexts).toEqual([
      "List the columns",
      "Show null counts in these two columns",
    ]);
    expect(isSchemaAnswerTurn(nextState.userTexts)).toBe(false);
  });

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

    const nextState = beginDataAgentRun({ previous, message: "Try again" });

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

    const merged = {
      ...previous,
      ...beginDataAgentRun({
        previous,
        message: "Again",
      }),
    };

    expect(merged.lastQuery).toBeUndefined();
  });

  it("clears the dashboard block the previous answer added", () => {
    const previous = createDataAgentRunState();
    previous.dashboardBlock = { summary: "Added a heading to COVID 2022." };

    const merged = {
      ...previous,
      ...beginDataAgentRun({
        previous,
        message: "Again",
      }),
    };

    expect(merged.dashboardBlock).toBeUndefined();
  });
});

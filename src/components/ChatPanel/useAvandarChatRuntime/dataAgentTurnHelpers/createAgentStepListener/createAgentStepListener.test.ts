import { describe, expect, it, vi } from "vitest";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { createAgentStepListener } from "./createAgentStepListener";
import type { AgentEvent } from "@earendil-works/pi-agent-core";

const TURN_START = createPartialDoubleForTest<AgentEvent>({
  type: "turn_start",
});

function _toolStart(toolName: string): AgentEvent {
  return createPartialDoubleForTest<AgentEvent>({
    type: "tool_execution_start",
    toolName,
    args: { sql: "SELECT 'Doe'", summary: "Private words" },
  });
}

function _toolEnd(outcome?: string): AgentEvent {
  return createPartialDoubleForTest<AgentEvent>({
    type: "tool_execution_end",
    toolName: "run_query",
    result: { content: [], details: outcome ? { outcome } : undefined },
  });
}

/** Every step reported while the agent sends `events`. */
function _getReportedSteps(events: readonly AgentEvent[]): unknown[] {
  const report = vi.fn();
  const listener = createAgentStepListener(report);
  events.forEach(listener);
  return report.mock.calls.flat();
}

describe("createAgentStepListener", () => {
  it("says the agent is working out how to answer when a turn starts", () => {
    expect(_getReportedSteps([TURN_START])).toEqual(["deciding"]);
  });

  it.each([
    ["run_query", "getting-results"],
    ["plan_query", "getting-results"],
    ["lookup_values", "checking-values"],
    ["add_dashboard_block", "preparing-for-dashboard"],
    ["plugin_forecast", "using-plugin"],
  ])("shows the work of %s as %s", (toolName, step) => {
    expect(_getReportedSteps([_toolStart(toolName)])).toEqual([step]);
  });

  it("reports no step when the agent asks the user a question", () => {
    expect(_getReportedSteps([_toolStart("ask_user")])).toEqual([]);
  });

  it.each([
    ["failed", "retrying-after-failure"],
    ["empty", "retrying-after-no-match"],
    ["rows", "deciding"],
  ])("starts the turn after a query that ended %s as %s", (outcome, step) => {
    expect(_getReportedSteps([_toolEnd(outcome), TURN_START])).toEqual([step]);
  });

  it("says nothing about another try when the run ends after a failure", () => {
    expect(_getReportedSteps([_toolEnd("failed")])).toEqual([]);
  });

  it("returns to working out the answer on the turn after a retry", () => {
    expect(
      _getReportedSteps([_toolEnd("failed"), TURN_START, TURN_START]),
    ).toEqual(["retrying-after-failure", "deciding"]);
  });

  it.each(["failed", "empty"] as const)(
    "resets to deciding when a later query in the same turn returns rows after %s",
    (priorOutcome) => {
      expect(
        _getReportedSteps([
          _toolEnd(priorOutcome),
          _toolEnd("rows"),
          TURN_START,
        ]),
      ).toEqual(["deciding"]);
    },
  );

  it("keeps retrying after failure when a tool without an outcome follows", () => {
    expect(
      _getReportedSteps([_toolEnd("failed"), _toolEnd(), TURN_START]),
    ).toEqual(["retrying-after-failure"]);
  });
});

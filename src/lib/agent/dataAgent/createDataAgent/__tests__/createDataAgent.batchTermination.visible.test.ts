import { describe, expect, it, vi } from "vitest";
import { AgentQueryResult } from "@/components/ChatPanel/ChatThread/AgentQueryResultPart/AgentQueryResult";
import { askWithPageBlock, createFakeConversation, makeConversationTurn } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/dataAgentTurnHelpers/__tests__/dataAgentTurnHelpers.fixtures";
import { createAssistantMessage, HOST, MODEL, scriptedStream, textMessage } from "@/lib/agent/dataAgent/createDataAgent/__tests__/createDataAgent.fixtures";
import { createDataAgent } from "@/lib/agent/dataAgent/createDataAgent/createDataAgent";
import type { DataAgentHost } from "@/lib/agent/dataAgent/DataAgentHost";
import type { JsonObject } from "@earendil-works/pi-ai";

const TEST_POLICY = { primary: { model: MODEL, thinkingLevel: "off" as const } };
function _makeHost(overrides: Partial<DataAgentHost>): DataAgentHost {
  return { ...HOST, approveValuesForModel: vi.fn().mockResolvedValue(true), ...overrides };
}
function _batchCall(calls: ReadonlyArray<{ id: string; name: string; arguments: JsonObject }>) {
  return createAssistantMessage(calls.map((call) => ({ type: "toolCall" as const, ...call })), "toolUse");
}


describe("visible mixed query and dashboard outcomes", () => {
  const failed = { kind: "failed" as const, error: "bad SQL" };
  const rows = { kind: "rows" as const, columns: [{ name: "n", type: "INTEGER" }], rowCount: 1 };
  const empty = { kind: "empty" as const, columns: [{ name: "n", type: "INTEGER" }], rowCount: 0 };
  const query = (id: string, summary = "Counted rows") => ({ id, name: "run_query", arguments: { sql: 'SELECT 1 FROM "t0"', summary } });
  const rename = { id: "rename", name: "rename_dashboard", arguments: { dashboard: "current", title: "New name" } };
  const chart = { id: "chart", name: "add_dashboard_block", arguments: { dashboard: "current", summary: "Chart", block: { kind: "DataViz", prompt: "Chart", sql: 'SELECT 1 FROM "t0"', vizType: "table" } } };

  async function run(script: Parameters<typeof scriptedStream>[0], outcomes: Array<typeof failed | typeof rows | typeof empty>, chartOutcome: typeof failed | typeof rows, target: "not_found" | "added_to_editor" = "added_to_editor") {
    const conversation = createFakeConversation();
    const showQuery = vi.fn(async () => {
      const outcome = outcomes.shift() ?? failed;
      if (outcome.kind === "rows") {
        conversation.results.push(AgentQueryResult.create({ sql: "SELECT 1", title: "Counted rows" }));
      }
      return outcome;
    });
    const renameDashboard = vi.fn().mockResolvedValue({ kind: "added_to_editor" });
    const agent = createDataAgent({ datasets: [], host: _makeHost({ showQuery, renameDashboard, checkQuery: vi.fn().mockResolvedValue(chartOutcome), askUser: vi.fn().mockResolvedValue({ kind: "deferred" }), addDashboardBlock: vi.fn().mockResolvedValue({ kind: target }) }), policy: TEST_POLICY, streamFn: scriptedStream(script), today: "2026-12-21" });
    conversation.dataAgent = agent;
    const result = await askWithPageBlock(new Map([["workspace-1:0", conversation]]), makeConversationTurn("Count and update dashboard"));
    return { result, renameDashboard };
  }

  it("keeps final rows after an earlier failed chart", async () => {
    const { result } = await run([_batchCall([chart]), _batchCall([query("q1")]), _batchCall([query("q2")])], [failed, rows], failed);
    expect(result.content[0]).toEqual({ type: "text", text: "Counted rows" });
    expect(result.content).toHaveLength(2);
  });

  it("keeps clarification after a successful cap-final chart check", async () => {
    const { result } = await run([_batchCall([query("q1")]), _batchCall([query("q2")]), _batchCall([chart]), textMessage("Which dashboard?")], [failed, failed], rows, "not_found");
    expect(result.content[0]).toEqual({ type: "text", text: "Which dashboard?" });
  });

  it("keeps deferred question replies empty", async () => {
    const ask = { id: "ask", name: "ask_user", arguments: { question: "Which metric?", options: ["Cases", "Deaths"] } };
    const { result, renameDashboard } = await run([_batchCall([ask, rename])], [], failed);
    expect(renameDashboard).not.toHaveBeenCalled();
    expect(result.content[0]).toEqual({ type: "text", text: "" });
  });

  it("reports an exhausted chart check", async () => {
    const { result } = await run([_batchCall([chart]), _batchCall([chart]), _batchCall([chart])], [], failed);
    expect(result.content[0]).toEqual({ type: "text", text: "Chart not built." });
  });

  it("reports the skipped rename when final rows are shown", async () => {
    const { result, renameDashboard } = await run([_batchCall([query("q1")]), _batchCall([query("q2")]), _batchCall([query("q3"), rename])], [failed, failed, rows], failed);
    expect(renameDashboard).not.toHaveBeenCalled();
    expect(result.content[0]).toEqual({ type: "text", text: "The query result is shown. The dashboard was not renamed." });
    expect(result.content).toHaveLength(2);
  });

  it("shows confirmation when rename executes first", async () => {
    const { result, renameDashboard } = await run([_batchCall([rename, query("q1")])], [], failed);
    expect(renameDashboard).toHaveBeenCalledOnce();
    expect(result.content[0]).toEqual({ type: "text", text: 'Renamed this dashboard to "New name". Remember to Save your changes.' });
  });

  it.each([empty, failed])("does not claim a skipped rename after a $kind query", async (outcome) => {
    const { result, renameDashboard } = await run([_batchCall([query("q1")]), _batchCall([query("q2")]), _batchCall([query("q3", "Counted rows and renamed dashboard"), rename]), textMessage("Counted rows and renamed dashboard")], [failed, failed, outcome], failed);
    expect(renameDashboard).not.toHaveBeenCalled();
    expect(result.content[0]).toEqual({ type: "text", text: expect.stringContaining("was not renamed") });
    expect(JSON.stringify(result.content)).not.toContain("result is shown");
  });
});


import { prop } from "@avandar/utils";
import { buildDataAgentProxyContext } from "@sbfn/chat/PostAgentStream/buildDataAgentProxyContext.ts";
import { describe, expect, it } from "vitest";
import { DATA_AGENT_TOOLS } from "$/agent/dataAgent/dataAgentTools.ts";
import { PLUGIN_AI_TOOLS } from "$/agent/dataAgent/pluginAiTools.gen.ts";
import type { DataAgentPromptId } from "$/agent/dataAgent/dataAgentTools.ts";

/** A conversation in which the agent already described a column. */
const MESSAGES = [
  { role: "user", content: "Who has the most open?", timestamp: 1 },
  {
    role: "assistant",
    content: [
      {
        type: "toolCall",
        id: "call-1",
        name: "describe_columns",
        arguments: { table: "t0", columns: ["Status"], labels: true },
      },
    ],
    timestamp: 2,
  },
];

function _build(
  promptId: DataAgentPromptId,
): ReturnType<typeof buildDataAgentProxyContext> {
  return buildDataAgentProxyContext({
    clientMessages: MESSAGES,
    datasets: [],
    today: "2026-12-30",
    promptId,
    pluginTools: PLUGIN_AI_TOOLS.slice(0, 1),
  });
}

describe("buildDataAgentProxyContext and describe_columns", () => {
  it("lists the tool for v8, before plugin tools", () => {
    expect(_build("data-agent-v8").tools?.map(prop("name"))).toEqual([
      ...DATA_AGENT_TOOLS.map(prop("name")),
      "add_dashboard_block",
      "describe_columns",
      PLUGIN_AI_TOOLS[0]!.name,
    ]);
  });

  it("refuses a call to it on v7, whose prompt does not describe it", () => {
    expect(() => {
      return _build("data-agent-v7");
    }).toThrow(/no tool "describe_columns"/);
  });
});

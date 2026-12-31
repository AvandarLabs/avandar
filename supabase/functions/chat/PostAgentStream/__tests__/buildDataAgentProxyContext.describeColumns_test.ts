import { propEq } from "@avandar/utils";
import { buildDataAgentProxyContext } from "@sbfn/chat/PostAgentStream/buildDataAgentProxyContext.ts";
import type { DataAgentPromptId } from "$/agent/dataAgent/dataAgentTools.ts";

/** Exercises the proxy's tool gate in the Deno runtime used by chat. */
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

function _build(promptId: DataAgentPromptId) {
  return buildDataAgentProxyContext({
    clientMessages: MESSAGES,
    datasets: [],
    today: "2026-12-30",
    promptId,
    pluginTools: [],
  });
}

Deno.test("v8 serves describe_columns and accepts its conversation call", () => {
  const context = _build("data-agent-v8");
  if (!context.tools?.some(propEq("name", "describe_columns"))) {
    throw new Error("v8 did not serve describe_columns");
  }
  if (context.messages.length !== MESSAGES.length) {
    throw new Error("v8 did not retain the conversation");
  }
});

const PRIOR_PROMPT_IDS = [
  "data-agent-v1",
  "data-agent-v2",
  "data-agent-v3",
  "data-agent-v4",
  "data-agent-v5",
  "data-agent-v6",
  "data-agent-v7",
] as const satisfies readonly DataAgentPromptId[];

PRIOR_PROMPT_IDS.forEach((promptId) => {
  Deno.test(`${promptId} refuses a describe_columns conversation call`, () => {
    let error: unknown;
    try {
      _build(promptId);
    } catch (caught) {
      error = caught;
    }
    if (
      !(error instanceof Error) ||
      !error.message.includes('no tool "describe_columns"')
    ) {
      throw new Error(`${promptId} did not reject the unknown tool call`);
    }
  });
});

import { vi } from "vitest";
import {
  MODEL,
  scriptedStream,
} from "@/lib/agent/dataAgent/createDataAgent/__tests__/createDataAgent.fixtures";
import { createDataAgent } from "@/lib/agent/dataAgent/createDataAgent/createDataAgent";
import type { DataAgentPromptId } from "$/agent/dataAgent/dataAgentTools";
import type { DataAgent } from "@/lib/agent/dataAgent/createDataAgent/createDataAgent.types";
import type { DataAgentHost } from "@/lib/agent/dataAgent/DataAgentHost";
import type { AssistantMessage, JsonObject } from "@earendil-works/pi-ai";
import type { Mock } from "vitest";

/** Builds an assistant message with optional narration and tool calls. */
export function batchMessage(options: {
  text?: string;
  calls: ReadonlyArray<{
    id: string;
    name: string;
    arguments: JsonObject;
  }>;
}): AssistantMessage {
  return {
    role: "assistant",
    content: [
      ...(options.text ? [{ type: "text" as const, text: options.text }] : []),
      ...options.calls.map((call) => {
        return { type: "toolCall" as const, ...call };
      }),
    ],
    api: MODEL.api,
    provider: MODEL.provider,
    model: MODEL.id,
    usage: {
      input: 1,
      output: 1,
      cacheRead: 0,
      cacheWrite: 0,
      totalTokens: 2,
      cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 },
    },
    stopReason: "toolUse",
    timestamp: 1,
  };
}

/** Creates a data agent whose model calls follow `messages` in order. */
export function makeAgentWithScript(options: {
  messages: AssistantMessage[];
  host: DataAgentHost;
  promptId?: DataAgentPromptId;
}): { dataAgent: DataAgent; streamCalls: Mock } {
  const streamCalls = vi.fn();
  const baseStream = scriptedStream(options.messages);
  const dataAgent = createDataAgent({
    datasets: [
      {
        id: "bbbbbbbb-2222-4222-8222-bbbbbbbbbbbb",
        name: "Requests",
        columns: [{ name: "state", dataType: "varchar" }],
      },
    ],
    host: options.host,
    policy: { primary: { model: MODEL, thinkingLevel: "off" } },
    streamFn: (model, context, streamOptions) => {
      streamCalls();
      return baseStream(model, context, streamOptions);
    },
    today: "2026-12-21",
    promptId: options.promptId ?? "data-agent-v7",
  });
  return { dataAgent, streamCalls };
}

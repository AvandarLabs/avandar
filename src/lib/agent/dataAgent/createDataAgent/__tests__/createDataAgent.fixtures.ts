import { createAssistantMessageEventStream } from "@earendil-works/pi-ai";
import { vi } from "vitest";
import { createLocalModel } from "@/lib/agent/localModels/createLocalModelStreamFn/createLocalModelStreamFn";
import type { PluginAiToolDeclaration } from "$/agent/dataAgent/pluginAiTools.types";
import type { DataAgentHost } from "@/lib/agent/dataAgent/DataAgentHost";
import type { StreamFn } from "@earendil-works/pi-agent-core";
import type {
  AssistantMessage,
  JsonObject,
  StopReason,
} from "@earendil-works/pi-ai";

/** Model available to create data agent tests. */
export const MODEL = createLocalModel({
  id: "test",
  name: "test",
  contextWindow: 8,
});

/** Host available to create data agent tests. */
export const HOST: DataAgentHost = {
  showQuery: vi.fn(),
  readColumnValues: vi.fn(),
  askUser: vi.fn(),
  approveValuesForModel: vi.fn(),
};

/** A stream function whose every model call ends as `reason`. */
export function createEndingStreamFn(
  reason: Extract<StopReason, "error" | "aborted">,
  errorMessage?: string,
): StreamFn {
  return () => {
    const stream = createAssistantMessageEventStream();
    const message: AssistantMessage = {
      role: "assistant",
      content: [],
      api: MODEL.api,
      provider: MODEL.provider,
      model: MODEL.id,
      usage: {
        input: 0,
        output: 0,
        cacheRead: 0,
        cacheWrite: 0,
        totalTokens: 0,
        cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 },
      },
      stopReason: reason,
      errorMessage,
      timestamp: 0,
    };
    queueMicrotask(() => {
      stream.push({ type: "start", partial: message });
      stream.push({ type: "error", reason, error: message });
    });
    return stream;
  };
}

/** Options available to create data agent tests. */
export const OPTIONS = {
  /** Datasets used by the create data agent test assertions. */
  datasets: [],
  /** Host used by the create data agent test assertions. */
  host: HOST,
  /** Policy used by the create data agent test assertions. */
  policy: { primary: { model: MODEL, thinkingLevel: "off" as const } },
  /** Today used by the create data agent test assertions. */
  today: "2026-11-08",
};

/** Stop stream available to create data agent tests. */
export const STOP_STREAM = createEndingStreamFn("aborted");

/** Fit declaration available to create data agent tests. */
export const FIT_DECLARATION: PluginAiToolDeclaration = {
  pluginId: "avandar.epidemiology",
  permissions: ["data:read"],
  name: "fitRegression",
  description: "Fits a line to two numeric columns.",
  parameters: {
    type: "object",
    additionalProperties: false,
    required: [],
    properties: {},
  },
};

/**
 * Constructs a synthetic `AssistantMessage` transcript fixture with zeroed
 * token usage for `scriptedStream` model turns.
 */
export function createAssistantMessage(
  content: AssistantMessage["content"],
  stopReason: Extract<StopReason, "stop" | "toolUse">,
): AssistantMessage {
  return {
    role: "assistant",
    content,
    api: MODEL.api,
    provider: MODEL.provider,
    model: MODEL.id,
    usage: {
      input: 0,
      output: 0,
      cacheRead: 0,
      cacheWrite: 0,
      totalTokens: 0,
      cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 },
    },
    stopReason,
    timestamp: 0,
  };
}

/** Builds an `AssistantMessage` fixture containing one scripted tool call. */
export function toolCallMessage(
  name: string,
  args: JsonObject,
): AssistantMessage {
  return createAssistantMessage(
    [{ type: "toolCall", id: "call-1", name, arguments: args }],
    "toolUse",
  );
}

/** Builds a plain-text `AssistantMessage` fixture for a scripted turn. */
export function textMessage(text: string): AssistantMessage {
  return createAssistantMessage([{ type: "text", text }], "stop");
}

/** A stream function that answers model call N with `messages[N]`. */
export function scriptedStream(
  messages: readonly AssistantMessage[],
): StreamFn {
  let callCount = 0;
  return () => {
    const message = messages[callCount];
    callCount += 1;
    if (!message) {
      throw new Error("The script has no response for this model call.");
    }
    const stream = createAssistantMessageEventStream();
    queueMicrotask(() => {
      stream.push({ type: "start", partial: message });
      stream.push({
        type: "done",
        reason: message.stopReason as "stop" | "toolUse",
        message,
      });
    });
    return stream;
  };
}

/** Concatenates text blocks from a tool-result transcript message fixture. */
export function toolResultText(message: unknown): string {
  const { content } = message as {
    content: Array<{ type: string; text?: string }>;
  };
  return content
    .map((block) => {
      return block.text ?? "";
    })
    .join("");
}

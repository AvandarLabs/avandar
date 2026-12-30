import { vi } from "vitest";
import {
  MODEL,
  scriptedStream,
  textMessage,
  toolCallMessage,
  createEndingStreamFn,
} from "@/lib/agent/dataAgent/createDataAgent/__tests__/createDataAgent.fixtures";
import { createDataAgent } from "@/lib/agent/dataAgent/createDataAgent/createDataAgent";
import type { DataAgentDataset } from "$/agent/dataAgent/buildDataAgentSystemPrompt";
import type { DataAgent } from "@/lib/agent/dataAgent/createDataAgent/createDataAgent";
import type { DataAgentHost } from "@/lib/agent/dataAgent/DataAgentHost";
import type { StreamFn } from "@earendil-works/pi-agent-core";
import type { AssistantMessage } from "@earendil-works/pi-ai";

/** Shared request observations across the original ask and its retry. */
export type ColdModelState = {
  first: "lookup" | "kept" | "error";
  payloads: string[];
  calls: number;
  lateValue: string;
};

function _coldResponse(state: ColdModelState): AssistantMessage {
  return state.calls === 1 && state.first === "lookup"
    ? toolCallMessage("lookup_values", {
        table: "t0",
        column: "status",
        values: [{ named: state.lateValue, forms: [] }],
        question: "Which status?",
      })
    : textMessage(state.calls === 1 ? "Kept cold answer" : "Retry answer");
}

function _createColdStream(state: ColdModelState): StreamFn {
  const aborted = createEndingStreamFn("aborted");
  const failed = createEndingStreamFn("error", "Model unavailable");
  return (...args) => {
    state.payloads.push(JSON.stringify(args[1].messages));
    state.calls += 1;
    if (args[2]?.signal?.aborted) {
      return aborted(...args);
    }
    if (state.calls === 1 && state.first === "error") {
      return failed(...args);
    }
    return scriptedStream([_coldResponse(state)])(...args);
  };
}

/**
 * Builds a real data agent on the given host, driven by a scripted model that
 * records every request it receives. Called by `_createColdConversation` so the
 * cold retry harness can control how the first ask ends and inspect what each
 * later ask sends.
 */
export function createColdRetryAgent(options: {
  host: DataAgentHost;
  datasets: readonly DataAgentDataset[];
  model: ColdModelState;
}): DataAgent {
  const { host, datasets, model } = options;
  vi.spyOn(host, "readColumnValues").mockResolvedValue([model.lateValue]);
  return createDataAgent({
    datasets,
    host,
    today: "2026-12-22",
    policy: { primary: { model: MODEL, thinkingLevel: "off" } },
    streamFn: _createColdStream(model),
  });
}

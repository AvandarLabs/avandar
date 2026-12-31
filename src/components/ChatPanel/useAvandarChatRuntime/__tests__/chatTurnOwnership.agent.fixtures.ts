import { vi } from "vitest";
import {
  MODEL,
  scriptedStream,
  textMessage,
  createEndingStreamFn,
} from "@/lib/agent/dataAgent/createDataAgent/__tests__/createDataAgent.fixtures";
import type {
  CreateDataAgentOptions,
  DataAgent,
} from "@/lib/agent/dataAgent/createDataAgent/createDataAgent";
import type { StreamFn } from "@earendil-works/pi-agent-core";
import type { AssistantMessage } from "@earendil-works/pi-ai";

type ModelScript = (payload: string) => AssistantMessage;
type AgentFactory = (options: CreateDataAgentOptions) => DataAgent;
type OuterAgentState = {
  payloads: string[];
  replies: Array<Awaited<ReturnType<DataAgent["ask"]>>>;
  agents: DataAgent[];
  nextMessage: ModelScript;
  heldUntil?: Promise<unknown>;
};
type OuterAgentRecorder = OuterAgentState & {
  setModel: (script: ModelScript) => void;
  /** Keeps every later ask unsettled until `gate` resolves. */
  holdAsksUntil: (gate: Promise<unknown>) => void;
  createAgent: (
    options: CreateDataAgentOptions,
    factory: AgentFactory,
  ) => DataAgent;
};

function _createOuterStream(state: OuterAgentState): StreamFn {
  const aborted = createEndingStreamFn("aborted");
  return (...args) => {
    const payload = JSON.stringify(args[1].messages);
    state.payloads.push(payload);
    return args[2]?.signal?.aborted
      ? aborted(...args)
      : scriptedStream([state.nextMessage(payload)])(...args);
  };
}

function _recordOuterAsk(options: {
  agent: DataAgent;
  state: OuterAgentState;
}): void {
  const { agent, state } = options;
  vi.spyOn(agent.agent, "abort");
  const ask = agent.ask;
  agent.ask = vi.fn(async (...args: Parameters<DataAgent["ask"]>) => {
    const reply = await ask(...args);
    await state.heldUntil;
    state.replies.push(reply);
    return reply;
  });
  state.agents.push(agent);
}

function _createOuterAgent(options: {
  agentOptions: CreateDataAgentOptions;
  factory: AgentFactory;
  state: OuterAgentState;
}): DataAgent {
  const { agentOptions, factory, state } = options;
  vi.spyOn(agentOptions.host, "readColumnValues").mockResolvedValue([
    "Late approved value",
  ]);
  const agent = factory({
    datasets: agentOptions.datasets,
    host: agentOptions.host,
    today: "2026-12-22",
    policy: { primary: { model: MODEL, thinkingLevel: "off" } },
    streamFn: _createOuterStream(state),
  });
  _recordOuterAsk({ agent, state });
  return agent;
}

/**
 * Observes real Pi asks and streams without replacing their host or effects.
 */
export function makeOuterAgentRecorder(): OuterAgentRecorder {
  const state: OuterAgentState = {
    payloads: [],
    replies: [],
    agents: [],
    nextMessage: (payload) => {
      return textMessage(
        payload.includes("Newest") ? "Newest answer" : "Older answer",
      );
    },
  };
  return {
    ...state,
    setModel: (script: ModelScript): void => {
      state.nextMessage = script;
    },
    holdAsksUntil: (gate): void => {
      state.heldUntil = gate;
    },
    createAgent: (agentOptions, factory): DataAgent => {
      return _createOuterAgent({ agentOptions, factory, state });
    },
  };
}

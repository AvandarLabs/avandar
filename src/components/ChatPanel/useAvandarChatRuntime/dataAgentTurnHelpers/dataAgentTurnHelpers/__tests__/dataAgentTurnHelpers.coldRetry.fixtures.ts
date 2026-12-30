import { Model } from "@avandar/models";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { buildAgentTurnInputs } from "../../buildAgentTurnInputs/buildAgentTurnInputs";
import { createAgentConversation } from "../../createConversationAgentHost/createConversationAgentHost";
import { askConversationDataAgent } from "../dataAgentTurnHelpers";
import { createColdRetryAgent } from "./dataAgentTurnHelpers.coldRetry.agent.fixtures";
import { makeOwnershipTurn } from "./dataAgentTurnHelpers.ownership.fixtures";
import type { DataAgentDataset } from "$/agent/dataAgent/buildDataAgentSystemPrompt";
import type { User } from "$/models/User/User";
import type { Workspace } from "$/models/Workspace/Workspace";
import type {
  AgentConversationState,
  DataAgentConversation,
  DataAgentTurnOptions,
} from "../../dataAgentConversation.types";
import type { AgentTurnInputs } from "../dataAgentTurnHelpers";
import type { ColdModelState } from "./dataAgentTurnHelpers.coldRetry.agent.fixtures";
import type { ChatModelRunResult } from "@assistant-ui/react";

/** Unique stored and latest strings for exact request occurrence assertions. */
export const COLD_THREAD = [
  "Stored user U1",
  "Stored assistant A1",
  "Cold latest U2",
] as const;
/** A matched value whose late consent must not enter the retried request. */
export const COLD_LATE_VALUE = "Late approved private status";

const DATASETS: readonly DataAgentDataset[] = [
  {
    id: "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa",
    name: "Cases",
    columns: [{ name: "status", dataType: "VARCHAR" }],
  },
];
type ColdHarnessState = {
  workspaceId: Workspace.Id;
  conversations: Map<string, DataAgentConversation>;
  conversation?: DataAgentConversation;
  buildContexts: boolean[];
  model: ColdModelState;
};
type ColdTurnOptions = {
  state: ColdHarnessState;
  thread: readonly string[];
  signal?: AbortSignal;
};

function _makeColdTurn(options: ColdTurnOptions): DataAgentTurnOptions {
  return makeOwnershipTurn({
    workspaceId: options.state.workspaceId,
    chatGeneration: 0,
    abortSignal: options.signal,
    currentUser: createPartialDoubleForTest<User.T>({ id: "user-1" }),
    apiMessages: options.thread.map((content, index) => {
      return Model.make("ChatClientMessage", {
        role: index % 2 === 0 ? "user" : "assistant",
        content,
      });
    }),
  });
}

function _coldTurnInputs(options: {
  state: ColdHarnessState;
  conversation: DataAgentConversation;
  turn: DataAgentTurnOptions;
  context?: { isNew: boolean };
}): AgentTurnInputs {
  options.state.buildContexts.push(Boolean(options.context?.isNew));
  return buildAgentTurnInputs({
    conversation: options.conversation,
    turn: options.turn,
    datasets: DATASETS,
    privacy: "hosted",
    pageContext: undefined,
    isNewConversation: options.context?.isNew,
  });
}

function _createColdConversation(options: {
  state: ColdHarnessState;
  turnRef: AgentConversationState["turnRef"];
}): DataAgentConversation {
  const { state, turnRef } = options;
  state.conversation = createAgentConversation({
    turnRef,
    datasets: DATASETS,
    createDataAgent: (host) => {
      return createColdRetryAgent({
        host,
        datasets: DATASETS,
        model: state.model,
      });
    },
  });
  return state.conversation;
}

function _runColdQuestion(
  options: ColdTurnOptions,
): Promise<ChatModelRunResult> {
  const { state } = options;
  const turn = _makeColdTurn(options);
  return askConversationDataAgent({
    conversations: state.conversations,
    turn,
    buildTurnInputs: (conversation, context) => {
      return _coldTurnInputs({ state, conversation, turn, context });
    },
    createConversation: async (turnRef) => {
      return _createColdConversation({ state, turnRef });
    },
  });
}

/**
 * Builds a harness that runs successive asks in one chat through the real
 * conversation host and data agent, with a chosen ending for the first ask. It
 * records each model request, so tests can check that a recap of stored history
 * is sent once after a canceled or failed first ask.
 */
export function makeColdRetryHarness(first: ColdModelState["first"]): {
  run: (
    thread: readonly string[],
    signal?: AbortSignal,
  ) => Promise<ChatModelRunResult>;
  payloads: string[];
  buildContexts: boolean[];
  readConversation: () => DataAgentConversation;
} {
  const state: ColdHarnessState = {
    workspaceId: `cold-retry-${crypto.randomUUID()}` as Workspace.Id,
    conversations: new Map(),
    buildContexts: [],
    model: { first, calls: 0, payloads: [], lateValue: COLD_LATE_VALUE },
  };
  return {
    payloads: state.model.payloads,
    buildContexts: state.buildContexts,
    run: (thread, signal): Promise<ChatModelRunResult> => {
      return _runColdQuestion({ state, thread, signal });
    },
    readConversation: (): DataAgentConversation => {
      return state.conversation!;
    },
  };
}

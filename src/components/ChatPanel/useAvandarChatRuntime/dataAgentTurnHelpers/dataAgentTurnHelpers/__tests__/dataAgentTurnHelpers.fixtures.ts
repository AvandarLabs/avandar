import { Model } from "@avandar/models";
import { vi } from "vitest";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { AgentQueryResult } from "@/components/ChatPanel/ChatThread/AgentQueryResultPart/AgentQueryResult";
import { createDataAgentRunState } from "@/lib/agent/dataAgent/DataAgentRunState";
import {
  askConversationDataAgent,
  buildConversationKey,
} from "../dataAgentTurnHelpers";
import type {
  DataAgentConversation,
  DataAgentTurnOptions,
} from "../../dataAgentConversation.types";
import type { DataAgentReply } from "@/lib/agent/dataAgent/createDataAgent/createDataAgent";
import type { ChatModelRunResult } from "@assistant-ui/react";

/** Fake conversation used when testing data agent turn helpers. */
export type FakeConversation = DataAgentConversation & { asked: string[] };

/** Page block available to data agent turn helpers tests. */
export const PAGE_BLOCK = "<current_page>\nPage: Map\n</current_page>";

/** Stub mention namer returning an empty string. */
export function noName(): string {
  return "";
}

/** Identity text masker for test stubs. */
export function keepText(text: string): string {
  return text;
}

/** Builds a base `DataAgentTurnOptions` fixture for data agent helper tests. */
export function createTurnOptions(): DataAgentTurnOptions {
  return {
    apiMessages: [],
    workspaceId: "workspace-1" as DataAgentTurnOptions["workspaceId"],
    currentUser: undefined,
    chatGeneration: 0,
    parseSqlRef: {
      current: () => {
        throw new Error("no structured mapping");
      },
    },
    dataExplorerDispatch: createPartialDoubleForTest<
      DataAgentTurnOptions["dataExplorerDispatch"]
    >({
      setRawSql: vi.fn(),
      setNlPrompt: vi.fn(),
      applySqlMapping: vi.fn(),
      applyChatQueryViz: vi.fn(),
    }),
    chatPanelDispatch: {} as DataAgentTurnOptions["chatPanelDispatch"],
    copy: { chartNotBuilt: "Chart not built." },
  };
}

/** Default conversation key for `createTurnOptions()` in helper tests. */
export const DEFAULT_CONVERSATION_KEY =
  buildConversationKey(createTurnOptions());

/** Builds a minimal `DataAgentReply` with zero usage for tests. */
export function createFakeReply(text: string): DataAgentReply {
  return {
    text,
    state: createDataAgentRunState(),
    usage: {
      calls: 0,
      inputTokens: 0,
      cachedInputTokens: 0,
      outputTokens: 0,
      reasoningTokens: 0,
      cost: 0,
    },
    modelIds: [],
  };
}

/** Aborts the fake agent if the signal aborts while its answer is pending. */
async function _askUntilSettled<Reply>(
  options: Readonly<{
    signal: AbortSignal | undefined;
    abort: () => void;
    ask: () => Promise<Reply>;
  }>,
): Promise<Reply> {
  const { signal, abort, ask } = options;
  const onAbort = (): void => {
    abort();
  };
  signal?.addEventListener("abort", onAbort, { once: true });
  try {
    return await ask();
  } finally {
    signal?.removeEventListener("abort", onAbort);
  }
}

/** The agent parts a conversation uses to stop a run and follow its work. */
function _createFakeAgent(messages: readonly string[]): object {
  return {
    abort: vi.fn(),
    subscribe: vi.fn(() => {
      return vi.fn();
    }),
    state: { messages },
  };
}

/** Builds an in-memory fake conversation that records every asked prompt. */
export function createFakeConversation(
  ask?: (
    text: string,
    askOptions?: { latestUserText?: string },
  ) => Promise<{ text: string; failure?: string }>,
): FakeConversation {
  const asked: string[] = [];
  // Like the real agent, the fake takes a turn's text into its transcript
  // before the model answers, so a failed answer still leaves it there.
  const messages: string[] = [];
  const conversation = createPartialDoubleForTest<FakeConversation>({
    asked,
    turnRef: { current: createTurnOptions() },
    results: [],
    resultsByTurn: [],
    dashboardCards: [],
    datasets: [],
    dataAgent: {
      agent: _createFakeAgent(messages),
      ask: vi.fn(
        async (options: {
          message: string;
          askOptions?: { latestUserText?: string };
          signal?: AbortSignal;
        }) => {
          const { message, askOptions, signal } = options;
          asked.push(message);
          messages.push(message);
          if (ask) {
            return _askUntilSettled({
              signal,
              abort: conversation.dataAgent.agent.abort,
              ask: () => {
                return ask(message, askOptions);
              },
            });
          }
          conversation.results.push(
            AgentQueryResult.create({ sql: "SELECT 1", title: "t" }),
          );
          return { text: "Here it is." };
        },
      ),
    },
  });
  return conversation;
}

/** Builds a turn with alternating user/assistant messages. */
export function makeConversationTurn(
  content: string | readonly string[],
  chatGeneration = 0,
): DataAgentTurnOptions {
  const contents = typeof content === "string" ? [content] : content;
  return createPartialDoubleForTest<DataAgentTurnOptions>({
    ...createTurnOptions(),
    chatGeneration,
    apiMessages: contents.map((text, index) => {
      return { role: index % 2 === 0 ? "user" : "assistant", content: text };
    }),
    chatPanelDispatch: { setPendingClarification: vi.fn() },
  });
}

/** A turn with each message's role given, for two user messages in a row. */
export function makeTurnWithRoles(
  messages: ReadonlyArray<readonly ["user" | "assistant", string]>,
): DataAgentTurnOptions {
  return {
    ...makeConversationTurn([]),
    apiMessages: messages.map(([role, content]) => {
      return Model.make("ChatClientMessage", { role, content });
    }),
  };
}

/** Invokes `askConversationDataAgent` with an optional page block stub. */
export function askWithPageBlock(
  conversations: Map<string, DataAgentConversation>,
  turn: DataAgentTurnOptions,
  pageBlock?: string,
): Promise<ChatModelRunResult> {
  return askConversationDataAgent({
    conversations,
    turn,
    buildTurnInputs: () => {
      return {
        blocks: { pageBlock },
        nameOf: noName,
        maskAssistantText: keepText,
      };
    },
    createConversation: vi.fn(),
  });
}

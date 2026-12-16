import { Model } from "@avandar/models";
import { vi } from "vitest";
import { AgentQueryResult } from "@/components/ChatPanel/ChatThread/AgentQueryResultPart/AgentQueryResult";
import { askConversationDataAgent } from "../dataAgentTurnHelpers";
import type {
  DataAgentConversation,
  DataAgentTurnOptions,
} from "../../dataAgentConversation.types";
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
    /* oxlint-disable-next-line avandar/no-double-assertion --
       The dispatch holds four stub actions, and a full state-manager
       registry is not built here, so TypeScript cannot relate the stub to the
       full dispatch type. */
    dataExplorerDispatch: {
      setRawSql: vi.fn(),
      setNlPrompt: vi.fn(),
      applySqlMapping: vi.fn(),
      setActiveVizType: vi.fn(),
    } as unknown as DataAgentTurnOptions["dataExplorerDispatch"],
    chatPanelDispatch: {} as DataAgentTurnOptions["chatPanelDispatch"],
    copy: { chartNotBuilt: "Chart not built." },
  };
}

/** Builds an in-memory fake conversation that records every asked prompt. */
export function createFakeConversation(
  ask?: (text: string) => Promise<{ text: string; failure?: string }>,
): FakeConversation {
  const asked: string[] = [];
  // Like the real agent, the fake takes a turn's text into its transcript
  // before the model answers, so a failed answer still leaves it there.
  const messages: string[] = [];
    /* oxlint-disable-next-line avandar/no-double-assertion --
       The fake implements only the conversation members the helpers
       read, not the full DataAgentConversation shape. */
  const conversation = {
    asked,
    turnRef: { current: createTurnOptions() },
    results: [],
    resultsByTurn: [],
    dashboardCards: [],
    datasets: [],
    dataAgent: {
      agent: { abort: vi.fn(), state: { messages } },
      ask: vi.fn(async (text: string) => {
        asked.push(text);
        messages.push(text);
        if (ask) {
          return await ask(text);
        }
        conversation.results.push(
          AgentQueryResult.create({ sql: "SELECT 1", title: "t" }),
        );
        return { text: "Here it is." };
      }),
    },
  } as unknown as FakeConversation;
  return conversation;
}

/** Builds a turn with alternating user/assistant messages. */
export function makeConversationTurn(
  content: string | readonly string[],
  chatGeneration = 0,
): DataAgentTurnOptions {
  const contents = typeof content === "string" ? [content] : content;
    /* oxlint-disable-next-line avandar/no-double-assertion --
       The turn copies the options, but its message stubs and
       chatPanelDispatch are partial, so TypeScript cannot relate them to
       the full DataAgentTurnOptions type. */
  return {
    ...createTurnOptions(),
    chatGeneration,
    apiMessages: contents.map((text, index) => {
      return { role: index % 2 === 0 ? "user" : "assistant", content: text };
    }),
    chatPanelDispatch: { setPendingClarification: vi.fn() },
  } as unknown as DataAgentTurnOptions;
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

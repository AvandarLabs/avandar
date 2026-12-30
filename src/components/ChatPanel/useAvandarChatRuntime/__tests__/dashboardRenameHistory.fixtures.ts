// @vitest-isolate
import { i18n } from "@lingui/core";
import { formatter } from "@lingui/format-po";
import { vi } from "vitest";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { prepareTurnMessages } from "@/components/ChatPanel/useAvandarChatRuntime/createChatModelAdapter/prepareTurnMessages";
import { buildAgentTurnInputs } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/buildAgentTurnInputs/buildAgentTurnInputs";
import { askConversationDataAgent } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/dataAgentTurnHelpers/dataAgentTurnHelpers";
import spanishCatalog from "@/i18n/locales/es/messages.po?raw";
import { createRenameDashboardTool } from "@/lib/agent/dataAgent/createDataAgentTools/renameDashboardTool/renameDashboardTool";
import { createDataAgentRunState } from "@/lib/agent/dataAgent/DataAgentRunState";
import { createSqlPlaceholderVault } from "@/lib/agent/dataAgent/pagePrivacy/SqlPlaceholderVault";
import type { ThreadMessages } from "@/components/ChatPanel/useAvandarChatRuntime/createChatModelAdapter/prepareTurnMessages";
import type {
  DataAgentConversation,
  DataAgentTurnOptions,
} from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/dataAgentConversation.types";
import type { QueryToolContext } from "@/lib/agent/dataAgent/createDataAgentTools/runQueryTool";
import type { ChatModelRunResult } from "@assistant-ui/react";

const QUESTION = "Rename this dashboard";

/** Loads source PO translations for privacy tests without compiled catalogs. */
export async function activateDashboardRenameLocale(
  locale: "en" | "es",
): Promise<void> {
  if (locale === "en") {
    i18n.loadAndActivate({ locale, messages: {} });
    return;
  }
  const catalog = await formatter().parse(spanishCatalog, {
    locale,
    sourceLocale: "en",
    filename: "messages.po",
  });
  i18n.loadAndActivate({
    locale,
    messages: Object.fromEntries(
      Object.entries(catalog).flatMap(([id, message]) => {
        return message.translation ? [[id, message.translation]] : [];
      }),
    ),
  });
}

function _createHistoryConversation(
  turn: DataAgentTurnOptions,
): DataAgentConversation {
  return createPartialDoubleForTest<DataAgentConversation>({
    turnRef: { current: turn },
    sqlVault: createSqlPlaceholderVault(),
    datasets: [],
    results: [],
    resultsByTurn: [],
    dashboardCards: [],
    dataAgent: {
      ask: vi.fn().mockResolvedValue({ text: "Recapped." }),
      agent: { abort: vi.fn(), state: { messages: [] } },
    },
  });
}

function _context(): {
  turn: DataAgentTurnOptions;
  conversation: DataAgentConversation;
  ask: () => Promise<ChatModelRunResult>;
  mask: (text: string) => string;
} {
  const titleMaskRef: { current: ((text: string) => string) | undefined } = {
    current: undefined,
  };
  const turn = createPartialDoubleForTest<DataAgentTurnOptions>({
    workspaceId: "workspace-rename-history",
    chatGeneration: 1,
    apiMessages: [
      { __type: "ChatClientMessage", role: "user", content: QUESTION },
    ],
    chatPanelDispatch: { setPendingClarification: vi.fn() },
    copy: { chartNotBuilt: "No chart" },
    titleMaskRef,
  });
  const conversation = _createHistoryConversation(turn);
  const ask = () => {
    return askConversationDataAgent({
      conversations: new Map(),
      turn,
      createConversation: () => {
        return conversation;
      },
      buildTurnInputs: (current, context) => {
        return buildAgentTurnInputs({
          conversation: current,
          turn,
          datasets: [],
          pageContext: undefined,
          privacy: "hosted",
          isNewConversation: context?.isNew,
        });
      },
    });
  };
  const mask = (text: string) => {
    return titleMaskRef.current?.(text) ?? text;
  };
  return { turn, conversation, ask, mask };
}

/** Produces a tool-only rename reply through the real tool and chat helper. */
export async function createAgentDashboardRenameReply(
  options: Readonly<{
    title: string;
    outcome: "added_to_editor" | "card_shown" | "unchanged";
  }>,
): Promise<{ result: ChatModelRunResult; mask: (text: string) => string }> {
  const context = _context();
  const state = createDataAgentRunState();
  const tool = createRenameDashboardTool(
    createPartialDoubleForTest<QueryToolContext>({
      state,
      host: {
        renameDashboard: vi.fn().mockResolvedValue({ kind: options.outcome }),
      },
    }),
  );
  context.conversation.dataAgent.ask = vi.fn().mockImplementation(async () => {
    await tool.execute("rename-history", {
      dashboard: "current",
      title: options.title,
    });
    return { text: "", state };
  });
  return { result: await context.ask(), mask: context.mask };
}

/** Serializes a run result as the stored thread reader sees it. */
export function reloadDashboardRenameThread(
  result: ChatModelRunResult,
): ThreadMessages {
  return createPartialDoubleForTest<ThreadMessages>(
    JSON.parse(
      JSON.stringify([
        { role: "user", content: [{ type: "text", text: QUESTION }] },
        {
          role: "assistant",
          content: result.content,
          metadata: result.metadata,
        },
      ]),
    ),
  );
}

/**
 * Captures a fresh agent's recap payload and title mask from stored history.
 */
export async function readColdDashboardRenameReply(
  result: ChatModelRunResult,
): Promise<{ prompt: string; mask: (text: string) => string }> {
  const context = _context();
  const messages = createPartialDoubleForTest<ThreadMessages>([
    ...reloadDashboardRenameThread(result),
    {
      role: "user",
      content: [{ type: "text", text: "Summarize earlier change" }],
    },
  ]);
  const prepared = await prepareTurnMessages({
    messages,
    attachedRefs: [],
    workspaceId: context.turn.workspaceId,
    isAgentTurn: true,
  });
  context.turn.apiMessages = prepared.apiMessages;
  const ask = vi.fn().mockResolvedValue({ text: "Recapped." });
  context.conversation.dataAgent.ask = ask;
  await context.ask();
  return {
    prompt: ask.mock.calls[0]?.[0].message as string,
    mask: context.mask,
  };
}

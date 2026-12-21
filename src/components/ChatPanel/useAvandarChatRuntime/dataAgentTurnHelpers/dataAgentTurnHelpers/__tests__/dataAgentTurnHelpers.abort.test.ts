import { describe, expect, it, vi } from "vitest";
import { askConversationDataAgent } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/dataAgentTurnHelpers/dataAgentTurnHelpers";
import { AnalyticsClient } from "@/lib/analytics/AnalyticsClient";
import type { Workspace } from "$/models/Workspace/Workspace";
import type {
  DataAgentConversation,
  DataAgentTurnOptions,
} from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/dataAgentConversation.types";

function _makeTurn(
  overrides: Partial<DataAgentTurnOptions> = {},
): DataAgentTurnOptions {
  return {
    apiMessages: [
      { __type: "ChatClientMessage", role: "user", content: "Count rows" },
    ],
    workspaceId: "ws-1" as Workspace.Id,
    currentUser: undefined,
    chatGeneration: 1,
    parseSqlRef: { current: (() => {}) as never },
    dataExplorerDispatch: {} as never,
    chatPanelDispatch: { setPendingClarification: vi.fn() } as never,
    copy: { chartNotBuilt: "Chart could not be built." },
    ...overrides,
  };
}

describe("askConversationDataAgent abortSignal lifecycle", () => {
  it("does not start a pre-aborted turn", async () => {
    const controller = new AbortController();
    controller.abort();
    const createConversation = vi.fn();
    await expect(
      askConversationDataAgent({
        conversations: new Map(),
        turn: _makeTurn({ abortSignal: controller.signal }),
        createConversation,
      }),
    ).rejects.toMatchObject({ name: "AbortError" });
    expect(createConversation).not.toHaveBeenCalled();
  });

  it("aborts the active turn, cleans listeners, skips analytics/onReplied, and never aborts a successor", async () => {
    const logSpy = vi
      .spyOn(AnalyticsClient, "logEvent")
      .mockResolvedValue(undefined);
    const abort = vi.fn();
    let resolveFirst!: (value: unknown) => void;
    let markStarted!: () => void;
    const started = new Promise<void>((resolve) => {
      markStarted = resolve;
    });
    const ask = vi
      .fn()
      .mockImplementationOnce(() => {
        markStarted();
        return new Promise((resolve) => {
          resolveFirst = resolve;
        });
      })
      .mockResolvedValueOnce({ text: "Second answer", state: {} });
    const conversations = new Map<string, DataAgentConversation>();
    const conversation: DataAgentConversation = {
      sqlVault: {} as never,
      turnRef: { current: _makeTurn() },
      results: [],
      resultsByTurn: [],
      dashboardCards: [],
      datasets: [],
      dataAgent: {
        agent: { abort, state: { messages: [] } } as never,
        ask,
      },
    };
    const onReplied = vi.fn();
    const controller1 = new AbortController();
    const turn1 = _makeTurn({ abortSignal: controller1.signal });

    const firstPromise = askConversationDataAgent({
      conversations,
      turn: turn1,
      buildTurnInputs: () => {
        return {
          blocks: {},
          nameOf: () => {
            return "";
          },
          maskAssistantText: (t) => {
            return t;
          },
          onReplied,
        };
      },
      createConversation: async (turnRef) => {
        conversation.turnRef = turnRef;
        return conversation;
      },
    });

    await started;
    conversation.lastShownQuery = { sql: "SELECT 1", app: "dashboards" };
    controller1.abort();
    expect(abort).toHaveBeenCalledTimes(1);

    resolveFirst({ text: "Late first answer", state: {} });
    await expect(firstPromise).rejects.toMatchObject({ name: "AbortError" });
    expect(onReplied).not.toHaveBeenCalled();
    expect(logSpy).not.toHaveBeenCalled();
    expect(conversation.lastAsk?.isKept).toBe(false);

    // Start successor turn 2; a stale controller must not abort turn 2.
    abort.mockClear();
    const controller2 = new AbortController();
    const turn2 = _makeTurn({ abortSignal: controller2.signal });
    const second = await askConversationDataAgent({
      conversations,
      turn: turn2,
      createConversation: async () => {
        return conversation;
      },
    });
    expect(second.content?.[0]).toEqual({
      type: "text",
      text: "Second answer",
    });
    expect(abort).not.toHaveBeenCalled();
    logSpy.mockRestore();
  });
});

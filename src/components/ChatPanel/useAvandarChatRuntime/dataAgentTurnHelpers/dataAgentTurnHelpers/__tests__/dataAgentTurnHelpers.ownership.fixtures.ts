import { Model } from "@avandar/models";
import { vi } from "vitest";
import { createSqlPlaceholderVault } from "@/lib/agent/dataAgent/pagePrivacy/SqlPlaceholderVault";
import type { Workspace } from "$/models/Workspace/Workspace";
import type {
  AgentConversationState,
  DataAgentConversation,
  DataAgentTurnOptions,
} from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/dataAgentConversation.types";

/** A controllable promise for ownership setup and consent races. */
export function deferredOwnership<T>(): {
  promise: Promise<T>;
  resolve: (value: T) => void;
} {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((settle) => {
    resolve = settle;
  });
  return { promise, resolve };
}

/** Builds a fresh turn for the ownership and consent regression suites. */
export function makeOwnershipTurn(
  overrides: Partial<DataAgentTurnOptions> = {},
): DataAgentTurnOptions {
  return {
    apiMessages: [
      Model.make("ChatClientMessage", { role: "user", content: "Count rows" }),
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

/**
 * Wraps `ask` in a fake agent that behaves like the real one while it runs:
 * the message joins the transcript before the model answers, and the run
 * aborts when the ask's own signal does.
 */
export function makeOwnershipDataAgent(options: {
  ask: ReturnType<typeof vi.fn>;
  abort?: ReturnType<typeof vi.fn>;
}): DataAgentConversation["dataAgent"] {
  const { ask } = options;
  const abort = options.abort ?? vi.fn();
  const messages: string[] = [];
  return {
    agent: { abort, state: { messages } } as never,
    ask: async (askOptions) => {
      const onAbort = (): void => {
        abort();
      };
      messages.push(askOptions.message);
      askOptions.onQuestionSent?.();
      askOptions.signal?.addEventListener("abort", onAbort, { once: true });
      try {
        return await ask(askOptions);
      } finally {
        askOptions.signal?.removeEventListener("abort", onAbort);
      }
    },
  };
}

/** Builds a recording conversation for the ownership regression suite. */
export function makeOwnershipConversation(options: {
  turnRef: AgentConversationState["turnRef"];
  ask: ReturnType<typeof vi.fn>;
  abort?: ReturnType<typeof vi.fn>;
}): DataAgentConversation {
  return {
    sqlVault: createSqlPlaceholderVault(),
    turnRef: options.turnRef,
    results: [],
    resultsByTurn: [],
    dashboardCards: [],
    datasets: [],
    dataAgent: makeOwnershipDataAgent(options),
  };
}

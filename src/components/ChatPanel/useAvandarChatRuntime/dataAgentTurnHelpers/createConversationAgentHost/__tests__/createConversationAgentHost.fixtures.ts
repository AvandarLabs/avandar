import { vi } from "vitest";
import { createSqlPlaceholderVault } from "@/lib/agent/dataAgent/pagePrivacy/SqlPlaceholderVault";
import type {
  AgentConversationState,
  DataAgentTurnOptions,
} from "../../dataAgentConversation.types";

/** Host request available to create conversation agent host tests. */
export const HOST_REQUEST = {
  /** SQL used by the create conversation agent host test assertions. */
  sql: "SELECT 1",
  /** Summary used by the create conversation agent host test assertions. */
  summary: "s",
};

/** Builds a minimal `DataAgentTurnOptions` fixture for host tests. */
export function makeAgentTurn(
  app: "data-explorer" | "dashboard" | undefined,
  overrides: Partial<DataAgentTurnOptions> = {},
): DataAgentTurnOptions {
  return {
    apiMessages: [{ role: "user", content: "How many?" }],
    workspaceId: "workspace-1",
    currentUser: undefined,
    chatGeneration: 0,
    parseSqlRef: { current: vi.fn() },
    dataExplorerDispatch: {},
    chatPanelDispatch: { setPendingClarification: vi.fn() },
    pageContext: app ? { app } : undefined,
    ...overrides,
  } as unknown as DataAgentTurnOptions;
}

/** Builds a fresh `AgentConversationState` fixture for `turn`. */
export function makeAgentState(
  turn: DataAgentTurnOptions,
): AgentConversationState {
  return {
    turnRef: { current: turn },
    results: [],
    resultsByTurn: [],
    sqlVault: createSqlPlaceholderVault(),
    dashboardCards: [],
  };
}

/** A conversation state whose vault holds `'Kings'` as `<value 1>`. */
export function makeAgentStateWithKings(
  turn: DataAgentTurnOptions,
): AgentConversationState {
  const state = makeAgentState(turn);
  state.sqlVault.redact(`SELECT 1 FROM t WHERE "patient_name" = 'Kings'`, {
    isSensitiveColumn: (columnName) => {
      return columnName === "patient_name";
    },
    isSensitiveValue: () => {
      return false;
    },
  });
  return state;
}

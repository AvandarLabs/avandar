import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { createSqlPlaceholderVault } from "@/lib/agent/dataAgent/pagePrivacy/SqlPlaceholderVault";
import type { DataAgentDataset } from "$/agent/dataAgent/buildDataAgentSystemPrompt";
import type {
  AgentPageContext,
  AgentPageTile,
} from "$/agent/pageContext/AgentPageContext";
import type {
  DataAgentConversation,
  DataAgentTurnOptions,
} from "../../dataAgentConversation.types";

/** Card-store identity for the turn-input tests. */
export const IDENTITY = {
  /** Workspace used by the constructed turns and card outcomes. */
  workspaceId: "ws-1",
  /** Current user associated with the stored card outcome. */
  userId: "user-1",
  /** Chat session whose resolved cards are reported. */
  sessionId: "s-1",
};

/** Dataset metadata used to redact the fixture page's actual SQL. */
export const DATASETS: readonly DataAgentDataset[] = [
  {
    id: "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa",
    name: "deaths.csv",
    columns: [
      { name: "patient_name", dataType: "varchar" },
      { name: "deaths", dataType: "bigint" },
    ],
  },
];

function _tile(title: string): AgentPageTile {
  return {
    title,
    chartType: "bar",
    sql: `SELECT 1 FROM "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa" WHERE "patient_name" = 'Jane Doe'`,
  };
}

/** Dashboard page with personal SQL values and more than three charts. */
export const PAGE: AgentPageContext = {
  /** Selects the real dashboard block renderer. */
  app: "dashboard",
  /** Named dashboard and SQL-bearing charts supplied to the renderer. */
  dashboard: {
    id: "d-1",
    name: "Clinic visits",
    tiles: [_tile("a"), _tile("b"), _tile("c"), _tile("d")],
  },
};

/**
 * Builds an empty conversation, with a fresh SQL placeholder vault, bound to
 * the given turn. Use it as the `conversation` argument in tests of
 * `buildAgentTurnInputs`, for example to check that personal values in page SQL
 * are redacted.
 */
export function makeTurnInputConversation(
  turn: DataAgentTurnOptions,
): DataAgentConversation {
  return createPartialDoubleForTest<DataAgentConversation>({
    turnRef: { current: turn },
    sqlVault: createSqlPlaceholderVault(),
    results: [],
    dashboardCards: [],
  });
}

/** Constructs the current turn used by the block and card input tests. */
export function makeTurnInputTurn(): DataAgentTurnOptions {
  return createPartialDoubleForTest<DataAgentTurnOptions>({
    workspaceId: IDENTITY.workspaceId,
    currentUser: { id: IDENTITY.userId },
    sessionId: IDENTITY.sessionId,
    apiMessages: [{ role: "user", content: "add a heading" }],
  });
}

import { WorkspaceQuerySession } from "@/clients/qetl/WorkspaceQuerySession/WorkspaceQuerySession";
import { decideIfDataCanCrossBoundary } from "@/components/privacy/privacy-helpers/decideIfDataCanCrossBoundary";
import { readCachedColumnDetails } from "@/lib/agent/dataAgent/browser/readCachedColumnDetails/readCachedColumnDetails";
import type { Workspace } from "$/models/Workspace/Workspace";
import type {
  ChatClarifyRequest,
  ChatClarifyResponseShape,
} from "$/types/chat.types";
import type { DataAgentHost } from "@/lib/agent/dataAgent/DataAgentHost";

/** What the browser host needs from the chat runtime and the page. */
export type BrowserDataAgentHostOptions = {
  workspaceId: Workspace.Id;
  userId: string | undefined;
  /**
   * Runs SQL and shows the result: in the Data Explorer or in the chat, as
   * the caller decides.
   */
  showQuery: DataAgentHost["showQuery"];
  /** Checks a dashboard chart's SQL on this device. */
  checkQuery?: DataAgentHost["checkQuery"];
  /** Places a dashboard block in the open editor or on a card. */
  addDashboardBlock?: DataAgentHost["addDashboardBlock"];
  /**
   * Records and shows a question card in the chat panel. The turn number
   * is the caller's, which reads the thread.
   */
  showQuestionCard: (
    card: Omit<ChatClarifyRequest, "turnNumber">,
    signal?: AbortSignal,
  ) => Promise<void>;
};

async function _readColumnValues({
  workspaceId,
  sql,
  signal,
}: Readonly<{
  workspaceId: Workspace.Id;
  sql: string;
  signal?: AbortSignal;
}>): Promise<string[] | { error: string }> {
  try {
    const result = await WorkspaceQuerySession.runQuery<
      Record<string, unknown>
    >({
      rawSql: sql,
      workspaceId,
      signal,
    });
    return result.data.flatMap((row) => {
      const value = Object.values(row)[0];
      return value === null || value === undefined ? [] : [String(value)];
    });
  } catch (error) {
    return { error: error instanceof Error ? error.message : String(error) };
  }
}

/** The question card's answer shape for what the agent asked. */
function _buildResponseShape(
  request: Parameters<DataAgentHost["askUser"]>[0],
): ChatClarifyResponseShape {
  if (request.lookup) {
    return {
      kind: "discovery",
      query: request.lookup.listQuery,
      column: request.lookup.column,
      multi: request.isMulti,
      candidateValues: [...request.lookup.candidateValues],
    };
  }
  return {
    kind: "fixed_options",
    options: [...request.options],
    ...(request.optionLabels
      ? { optionLabels: [...request.optionLabels] }
      : {}),
    multi: request.isMulti,
  };
}

/**
 * The data agent's host in the app. Queries run where the caller's
 * `showQuery` sends them (DuckDB-Wasm, in the browser). Lookups and column
 * details run locally through the workspace query session. Question cards
 * appear in the chat panel and are answered as the user's next message, and
 * values pass the privacy check before they reach the model.
 */
export function createBrowserDataAgentHost(
  options: Readonly<BrowserDataAgentHostOptions>,
): DataAgentHost {
  const { workspaceId, userId } = options;
  return {
    showQuery: options.showQuery,
    checkQuery: options.checkQuery,
    addDashboardBlock: options.addDashboardBlock,
    readColumnValues: (sql, signal) => {
      return _readColumnValues({ workspaceId, sql, signal });
    },
    readColumnDetails: (request) => {
      const owner = { workspaceId, userId };
      return readCachedColumnDetails({ request, owner });
    },
    askUser: async (request) => {
      await options.showQuestionCard(
        {
          question: request.question,
          responseShape: _buildResponseShape(request),
        },
        request.signal,
      );
      return { kind: "deferred" };
    },
    approveValuesForModel: async (request) => {
      if (request.values.length === 0 || !userId) {
        return request.values.length === 0;
      }
      const consent = await decideIfDataCanCrossBoundary({
        values: [...request.values],
        text: `data_agent:${request.reason}:${request.values.join("\u001f")}`,
        context: "discovery_clarification",
        workspaceId,
        userId,
        signal: request.signal,
      });
      return consent.approved;
    },
  };
}

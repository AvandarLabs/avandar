import { makeMap, where } from "@avandar/utils";
import { ColumnCodes } from "$/models/dataDictionaries/ColumnCodes/ColumnCodes";
import { VizTypes } from "$/models/vizs/AvaVizConfig/AvaVizConfigs/AvaVizConfigs";
import { DatasetClient } from "@/clients/datasets/DatasetClient/DatasetClient";
import { buildLocalGadgetName } from "@/components/ChatPanel/useAvandarChatRuntime/agentMentions/loadTurnGadgetContext";
import { DataAgentDatasetCache } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/DataAgentDatasetCache";
import { getLastQuestionFromMessages } from "@/components/ChatPanel/useAvandarChatRuntime/getLastQuestionFromMessages/getLastQuestionFromMessages";
import {
  readAppliedSqlResult,
  waitForAppliedSqlOutcome,
} from "@/components/ChatPanel/useAvandarChatRuntime/waitForAppliedSqlOutcome/waitForAppliedSqlOutcome";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import { loadColumnCodes } from "@/lib/dataDictionaries/loadColumnCodes/loadColumnCodes";
import type { DataAgentDataset } from "$/agent/dataAgent/buildDataAgentSystemPrompt";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { DataAgentTurnOptions } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/dataAgentConversation.types";
import type { DataAgentQueryOutcome } from "@/lib/agent/dataAgent/DataAgentHost";

/** The query request the explorer host answers, as the agent sends it. */
type ShowQueryRequest = Readonly<{
  sql: string;
  summary: string;
  chart?: string;
  previewRowCount?: number;
  signal?: AbortSignal;
}>;

function _getPreviewRows(options: {
  read: ReturnType<typeof readAppliedSqlResult>;
  previewRowCount: number;
}): ReadonlyArray<readonly unknown[]> {
  const { read, previewRowCount } = options;
  const columnNames = (read.result?.columns ?? []).map((column) => {
    return column.name;
  });
  return (read.result?.data ?? []).slice(0, previewRowCount).map((row) => {
    return columnNames.map((name) => {
      return row[name];
    });
  });
}

function _toQueryOutcome(options: {
  outcome: Awaited<ReturnType<typeof waitForAppliedSqlOutcome>>;
  read: ReturnType<typeof readAppliedSqlResult>;
  previewRowCount: number | undefined;
}): DataAgentQueryOutcome {
  const { outcome, read, previewRowCount } = options;
  if (outcome === "failed" || outcome === "unknown") {
    return {
      kind: "failed",
      error: read.errorMessage ?? "The query did not finish.",
    };
  }
  const columns = (read.result?.columns ?? []).map((column) => {
    return { name: column.name, type: String(column.dataType) };
  });
  return {
    kind: outcome,
    columns,
    rowCount: read.result?.numRows ?? 0,
    ...(previewRowCount !== undefined
      ? { previewRows: _getPreviewRows({ read, previewRowCount }) }
      : {}),
  };
}

/**
 * The turn's question as a label shows it on this device: the turn's
 * `questionLabel`, or its last question with each mention as `@Name`.
 */
export function getTurnQuestionLabel(
  turn: Readonly<DataAgentTurnOptions>,
): string {
  return (
    turn.questionLabel ??
    getLastQuestionFromMessages(
      turn.apiMessages,
      buildLocalGadgetName(turn.gadgetContext),
    )
  );
}

/** Puts the agent's SQL into the Data Explorer, which runs and shows it. */
function _applySqlToExplorer(
  options: Readonly<DataAgentTurnOptions> & { request: ShowQueryRequest },
): void {
  const { request } = options;
  const { dataExplorerDispatch } = options;
  dataExplorerDispatch.setRawSql(request.sql);
  dataExplorerDispatch.setNlPrompt(getTurnQuestionLabel(options));
  try {
    const mapping = options.parseSqlRef.current({ sql: request.sql });
    dataExplorerDispatch.applySqlMapping(mapping);
  } catch {
    // The structured form stays out of sync; the SQL still runs.
  }
  // Dispatched for every answer, chart or not, so a chart left by an earlier
  // answer is checked against this one's columns.
  dataExplorerDispatch.applyChatQueryViz(
    VizTypes.find((vizType) => {
      return vizType === request.chart;
    }),
  );
}

/**
 * The host's `showQuery` for the Data Explorer: applies the SQL, waits for
 * the explorer's query to settle, and reports its shape, plus its first rows
 * when the request asks for `previewRowCount` of them. Stopping the run ends
 * the wait. The explorer keeps the SQL and runs it, since it is on screen.
 */
export function createExplorerShowQuery(
  options: Readonly<DataAgentTurnOptions>,
): (request: ShowQueryRequest) => Promise<DataAgentQueryOutcome> {
  return async (request) => {
    // Approval can outlive the turn that requested it.
    if (options.isStale?.()) {
      return { kind: "failed", error: "The chat turn was superseded." };
    }
    _applySqlToExplorer({ ...options, request });
    const queryCache = AvaQueryClient.getQueryCache();
    const { workspaceId } = options;
    const outcome = await waitForAppliedSqlOutcome({
      queryCache,
      workspaceId,
      rawSql: request.sql,
      signal: request.signal,
    });
    return _toQueryOutcome({
      outcome,
      read: readAppliedSqlResult({
        queryCache,
        workspaceId,
        rawSql: request.sql,
      }),
      previewRowCount: request.previewRowCount,
    });
  };
}

async function _fetchDataAgentDatasets(
  workspaceId: Workspace.Id,
): Promise<DataAgentDataset[]> {
  const [datasets, codesByColumnId] = await Promise.all([
    DatasetClient.getAllDatasetsWithColumns(
      where("workspace_id", "eq", workspaceId),
    ),
    loadColumnCodes(workspaceId),
  ]);
  return datasets.map((dataset) => {
    return {
      id: dataset.id,
      name: dataset.name,
      columns: dataset.columns.map((column) => {
        const codes = codesByColumnId.get(column.id);
        return {
          name: column.name,
          dataType: String(column.dataType),
          ...(codes ? { codes: ColumnCodes.toContext(codes) } : {}),
        };
      }),
    };
  });
}

/**
 * Gives `loadDataAgentDatasets` one entry per dataset for the agent's aliases,
 * even when a fetch or cached snapshot contains repeated rows.
 */
function _getDistinctDatasets(
  datasets: readonly DataAgentDataset[],
): DataAgentDataset[] {
  return Array.from(makeMap(datasets, { key: "id" }).values());
}

/**
 * The workspace's distinct datasets and columns for the agent's prompt.
 * Loaded from the server when online and kept for this tab; offline, or
 * when the server cannot be reached, the kept copy answers instead.
 */
export async function loadDataAgentDatasets(
  workspaceId: Workspace.Id,
  userId?: string,
): Promise<DataAgentDataset[]> {
  const cached = DataAgentDatasetCache.read(workspaceId, userId);
  if (!navigator.onLine && cached) {
    return _getDistinctDatasets(cached);
  }
  try {
    const datasets = _getDistinctDatasets(
      await _fetchDataAgentDatasets(workspaceId),
    );
    DataAgentDatasetCache.write(workspaceId, datasets, userId);
    return datasets;
  } catch (error) {
    if (cached) {
      return _getDistinctDatasets(cached);
    }
    throw error;
  }
}

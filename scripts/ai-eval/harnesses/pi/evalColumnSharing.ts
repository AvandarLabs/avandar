import { DESCRIBE_COLUMNS_TOOL } from "$/agent/dataAgent/dataAgentTools";
import { readColumnDetails } from "@/lib/agent/dataAgent/columnDetails/readColumnDetails/readColumnDetails";
import { runEvalSql } from "../../runtime/runEvalSql";
import type { EvalDatabase } from "../../runtime/EvalDatabase";
import type { QuestionRecorder } from "./piEvalHostHelpers";
import type { ColumnDetailsRow } from "@/lib/agent/dataAgent/columnDetails/ColumnDetailsSql/ColumnDetailsSql";
import type { DataAgent } from "@/lib/agent/dataAgent/createDataAgent/createDataAgent";
import type { DataAgentHost } from "@/lib/agent/dataAgent/DataAgentHost";
import type { DataAgentRunState } from "@/lib/agent/dataAgent/DataAgentRunState";

/** The host methods `describe_columns` needs. */
type ColumnSharingMethods = Required<
  Pick<
    DataAgentHost,
    "readColumnDetails" | "approveColumnLabels" | "isColumnShared"
  >
>;

/** Runs a query in DuckDB and returns its rows by column name. */
async function _queryRows({
  database,
  sql,
}: {
  database: EvalDatabase;
  sql: string;
}): Promise<ColumnDetailsRow[]> {
  const outcome = await runEvalSql(database, sql);
  if (outcome.kind === "failed") {
    throw new Error(outcome.error);
  }
  const { columns, rows } = outcome.result;
  return rows.map((row) => {
    return Object.fromEntries(
      columns.map((column, index) => {
        return [column.name, row[index]];
      }),
    );
  });
}

function _makeColumnKey(
  column: Readonly<{ datasetId: string; columnName: string }>,
): string {
  return JSON.stringify([column.datasetId, column.columnName]);
}

/**
 * Reads column details from DuckDB and answers the sharing prompt for the
 * simulated user, who agrees unless the question names `withheldLabels`. As
 * in the browser, an agreed column is not asked about again, and a refusal
 * lasts for the conversation. Counts each prompt in `recorder`.
 */
export function createEvalColumnSharing(
  options: Readonly<{ database: EvalDatabase; recorder: QuestionRecorder }>,
): ColumnSharingMethods {
  const { database, recorder } = options;
  const sharedKeys = new Set<string>();
  const sharing = { hasRefused: false };
  return {
    readColumnDetails: ({ tableName, columns, includesLabels }) => {
      return readColumnDetails({
        tableName,
        columns,
        includesLabels,
        runQuery: (sql) => {
          return _queryRows({ database, sql });
        },
      });
    },
    approveColumnLabels: async ({ datasetId, lists }) => {
      const undecidedKeys = lists.flatMap(({ columnName }) => {
        const key = _makeColumnKey({ datasetId, columnName });
        return sharedKeys.has(key) ? [] : [key];
      });
      if (undecidedKeys.length > 0 && !sharing.hasRefused) {
        recorder.sharingPrompts += 1;
        sharing.hasRefused = recorder.question?.withheldLabels !== undefined;
        if (!sharing.hasRefused) {
          undecidedKeys.forEach((key) => {
            sharedKeys.add(key);
          });
        }
      }
      return lists.flatMap(({ columnName }) => {
        return sharedKeys.has(_makeColumnKey({ datasetId, columnName }))
          ? [columnName]
          : [];
      });
    },
    isColumnShared: (column) => {
      return sharedKeys.has(_makeColumnKey(column));
    },
  };
}

/**
 * What the browser adds under a reply whose query used shared labels the
 * app could not read, in English.
 */
export function describeUnreadLabelUse(
  state: Readonly<Pick<DataAgentRunState, "unreadLabelUse">>,
): string[] {
  return (state.unreadLabelUse ?? []).map(({ columnName, labels }) => {
    return `This answer uses these values of ${columnName}: ${labels.join(", ")}.`;
  });
}

/** What `describe_columns` told the model after message `firstIndex`. */
export function getColumnDescriptionsSince(
  options: Readonly<{ dataAgent: DataAgent; firstIndex: number }>,
): string[] {
  const { dataAgent, firstIndex } = options;
  return dataAgent.agent.state.messages.slice(firstIndex).flatMap((message) => {
    return message.role === "toolResult" &&
      message.toolName === DESCRIBE_COLUMNS_TOOL.name
      ? message.content.flatMap((block) => {
          return block.type === "text" ? [block.text] : [];
        })
      : [];
  });
}

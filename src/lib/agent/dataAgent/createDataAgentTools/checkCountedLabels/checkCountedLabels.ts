import { SqlLiterals } from "$/agent/pageContext/SqlLiterals";
import { extractSingleQuotedSqlLiterals } from "@/components/privacy/privacy-helpers/generatedSqlAssumptions/generatedSqlAssumptions";
import { ColumnLabelCounts } from "@/lib/agent/dataAgent/columnLabels/ColumnLabelCounts/ColumnLabelCounts";
import type { CountedColumn } from "@/lib/agent/dataAgent/columnLabels/ColumnLabelCounts/ColumnLabelCounts";
import type {
  ColumnLabelList,
  SharedLabelList,
} from "@/lib/agent/dataAgent/columnLabels/ColumnLabelList";
import type { DataAgentHost } from "@/lib/agent/dataAgent/DataAgentHost";
import type { DataAgentRunState } from "@/lib/agent/dataAgent/DataAgentRunState";

/** What one query does with the labels the user shared. */
export type CountedLabelsCheck =
  | {
      /** Ask the model for a filter the app can read. Do not run the query. */
      kind: "needs_plain_filter";
      message: string;
    }
  | {
      kind: "ready";
      /** Columns the query narrows, and the labels it counts. */
      countedColumns: readonly CountedColumn[];
      /** Labels written in a query the app cannot read, per column. */
      unreadLabels: readonly ColumnLabelList[];
      /** The query's text values that no agreement covers yet. */
      unsharedValues: readonly string[];
    };

/** The lists the model was sent and the user still shares. */
function _getSharedLists({
  state,
  host,
}: {
  state: DataAgentRunState;
  host: DataAgentHost;
}): SharedLabelList[] {
  return (state.describedColumns ?? []).flatMap((described) => {
    const { datasetId, tableName, description } = described;
    return description.sharedLists
      .filter(({ columnName }) => {
        return host.isColumnShared?.({ datasetId, columnName }) ?? false;
      })
      .map((list) => {
        return { ...list, tableName };
      });
  });
}

/** The labels of the unread columns that the SQL writes out, per column. */
function _getWrittenLabels(options: {
  columnNames: readonly string[];
  lists: readonly ColumnLabelList[];
  literals: readonly string[];
}): ColumnLabelList[] {
  return options.columnNames.flatMap((columnName) => {
    const written = options.literals.filter((literal) => {
      return options.lists.some((list) => {
        return list.columnName === columnName && list.labels.includes(literal);
      });
    });
    return written.length === 0
      ? []
      : [{ columnName, labels: [...new Set(written)] }];
  });
}

function _getUnsharedValues({
  sql,
  lists,
}: {
  sql: string;
  lists: readonly ColumnLabelList[];
}): string[] {
  return extractSingleQuotedSqlLiterals(sql).filter((literal) => {
    return !lists.some((list) => {
      return list.labels.includes(literal);
    });
  });
}

/**
 * Works out which shared labels a query counts, before it runs, so the
 * answer can name them. When the app cannot tell, the model is asked once
 * per answer for a plain `IN` list. If its next query cannot be read either,
 * that query runs, and the check returns the labels it writes out. Called by
 * `approveQueryFilter`.
 */
export function checkCountedLabels(
  options: Readonly<{
    sql: string;
    host: DataAgentHost;
    state: DataAgentRunState;
  }>,
): CountedLabelsCheck {
  const { sql, host, state } = options;
  const lists = _getSharedLists({ state, host });
  const unsharedValues = _getUnsharedValues({ sql, lists });
  const counted = ColumnLabelCounts.getFromSql({ sql, lists });
  if (counted.kind === "read") {
    return {
      kind: "ready",
      countedColumns: counted.columns,
      unreadLabels: [],
      unsharedValues,
    };
  }
  if (!state.hasAskedForPlainFilter) {
    state.hasAskedForPlainFilter = true;
    const names = counted.columnNames.map((columnName) => {
      return JSON.stringify(columnName);
    });
    return {
      kind: "needs_plain_filter",
      message: `The query was not run, because the app cannot tell which values of ${names.join(", ")} it counts. Filter with a plain IN list of the exact labels, name them in summary, and run it again.`,
    };
  }
  return {
    kind: "ready",
    countedColumns: [],
    unreadLabels: _getWrittenLabels({
      columnNames: counted.columnNames,
      lists: ColumnLabelCounts.getUsedLabelListsFromSql({ sql, lists }),
      literals: SqlLiterals.list(sql).flatMap((literal) => {
        return literal.kind === "number" ? [] : [literal.value];
      }),
    }),
    unsharedValues,
  };
}

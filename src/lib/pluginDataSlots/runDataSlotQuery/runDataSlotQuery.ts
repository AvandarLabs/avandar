import { WorkspaceQuerySession } from "@/clients/qetl/WorkspaceQuerySession/WorkspaceQuerySession";
import type { QueryResult } from "$/models/queries/QueryResult/QueryResult";
import type { Workspace } from "$/models/Workspace/Workspace";
import type {
  DataSlotSource,
  DataSlotSourceField,
} from "@/lib/pluginDataSlots/DataSlotSource.types";

type RunDataSlotQueryOptions = {
  workspaceId: Workspace.Id;
  source: DataSlotSource;
  sql: string;
  fields?: readonly DataSlotSourceField[];
  signal?: AbortSignal;
};

/**
 * Runs SQL that reads a data slot's source in the browser's DuckDB, with
 * the current user's own access to that source. For a dataset it names the
 * columns to load, the given `fields` or every field of the source, so the
 * engine does not have to infer them from the SQL, each column once even when
 * several slot attributes map to it. A case type's view plans its own columns.
 *
 * Pass a `signal` to cancel the query, for example when the screen that
 * asked for it closes.
 *
 * Use it for SQL made by `makeDataSlotSqlFromBinding`, or SQL that wraps it,
 * for example a count over a slot's rows.
 */
export async function runDataSlotQuery(
  options: Readonly<RunDataSlotQueryOptions>,
): Promise<QueryResult.T> {
  const { workspaceId, source, sql, signal, fields = source.fields } = options;
  return await WorkspaceQuerySession.runQuery({
    rawSql: sql,
    workspaceId,
    signal,
    neededColumnsByDatasetId:
      source.kind === "dataset"
        ? {
            [source.datasetId]: [
              ...new Set(
                fields.map((field) => {
                  return field.columnName;
                }),
              ),
            ],
          }
        : undefined,
  });
}

import { ColumnDetailsSql } from "@/lib/agent/dataAgent/columnDetails/ColumnDetailsSql/ColumnDetailsSql";
import type { ColumnDetails } from "@/lib/agent/dataAgent/columnDetails/ColumnDetails";
import type {
  ColumnDetailsRow,
  DetailedColumn,
} from "@/lib/agent/dataAgent/columnDetails/ColumnDetailsSql/ColumnDetailsSql";

/** Runs one read-only query on this device and returns its rows. */
export type ColumnDetailsQueryRunner = (
  sql: string,
) => Promise<readonly ColumnDetailsRow[]>;

/**
 * Reads what a dataset's columns hold: how many rows are filled, how many
 * different values there are, the format the values are stored in, and,
 * when `includesLabels` is set, every distinct value of a short text
 * column. Nothing it returns has left the device.
 *
 * Give it any way to run a query, for example the workspace query session in
 * the browser, or DuckDB in Node for the eval. Returns the error's message
 * when a query fails.
 */
export async function readColumnDetails(
  options: Readonly<{
    tableName: string;
    columns: readonly DetailedColumn[];
    includesLabels: boolean;
    runQuery: ColumnDetailsQueryRunner;
  }>,
): Promise<ColumnDetails | { error: string }> {
  const { tableName, columns, runQuery } = options;
  try {
    const factsRows = await runQuery(
      ColumnDetailsSql.buildFactsSql({ tableName, columns }),
    );
    const factsRow = factsRows[0] ?? {};
    const listedColumns = options.includesLabels
      ? ColumnDetailsSql.getListedColumns({ columns, factsRow })
      : [];
    const labelRows =
      listedColumns.length === 0
        ? []
        : await runQuery(
            ColumnDetailsSql.buildLabelsSql({
              tableName,
              columns: listedColumns,
            }),
          );
    return ColumnDetailsSql.makeColumnDetailsFromRows({
      columns,
      factsRow,
      labelRows,
    });
  } catch (error) {
    return { error: error instanceof Error ? error.message : String(error) };
  }
}

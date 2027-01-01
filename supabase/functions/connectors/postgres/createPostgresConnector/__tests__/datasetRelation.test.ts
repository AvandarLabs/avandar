import { prop, sortObjList } from "@avandar/utils";
import {
  ConnectorError,
  type ConnectorContext,
  type ConnectorDatasetRelation,
} from "@sbfn/connectors/Connector.ts";
import { createPostgresConnector } from "@sbfn/connectors/postgres/createPostgresConnector/createPostgresConnector.ts";
import { PostgresCatalog } from "@sbfn/connectors/postgres/createPostgresConnector/PostgresCatalog.ts";
import { describe, expect, it, vi } from "vitest";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest.ts";

const DATASET_ID = "11111111-1111-4111-8111-111111111111";
const WORKSPACE_ID = "33333333-3333-4333-8333-333333333333";
const CONNECTION_ID = "44444444-4444-4444-8444-444444444444";
const BOUND_LAT_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const BOUND_LON_ID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const BOUND_MATCH_ID = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const DICT_ID = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";

const DEFAULT_SOURCE_ROW = {
  workspace_id: WORKSPACE_ID,
  connection_id: CONNECTION_ID,
  schema_name: "public",
  table_name: "customers",
};

const SCOPED_FILTERS = { dataset_id: DATASET_ID, workspace_id: WORKSPACE_ID };
const SOURCE_QUERY_FILTER = {
  table: "datasets__postgres_table",
  filters: { dataset_id: DATASET_ID },
};
const ORDER_BY_COLUMN_IDX = { column: "column_idx", ascending: true };

type QueryLogEntry = {
  table: string;
  select?: string;
  filters: Record<string, unknown>;
  orderBy?: { column: keyof StoredColumnRow; ascending: boolean };
};

/** A `dataset_columns` row, as much of it as this lookup reads or sorts. */
type StoredColumnRow = {
  id: string;
  original_name: string;
  column_idx: number;
  dictionary_binding_id: string | null;
};

/** A `datasets__geocoding_bindings` row, as much of it as this lookup reads. */
type BindingRow = {
  latitude_column_id: string;
  longitude_column_id: string;
  match_column_id: string;
};

type MakeAdminClientOptions = {
  sourceRow: Record<string, unknown> | null;
  storedColumns: readonly StoredColumnRow[];
  queryLog: QueryLogEntry[];
  bindingRow?: BindingRow | null;
  bindingError?: { message: string } | null;
  bindingRejection?: Error;
};

/** Builds a `dataset_columns` fixture row with a nullable dictionary marker. */
function _col(
  options: Readonly<{
    id: string;
    name: string;
    idx: number;
    dictId?: string | null;
  }>,
): StoredColumnRow {
  return {
    id: options.id,
    original_name: options.name,
    column_idx: options.idx,
    dictionary_binding_id: options.dictId ?? null,
  };
}

/** Splits a PostgREST select list into trimmed column names. */
function _splitSelect(selectClause: string | undefined): string[] {
  return (selectClause ?? "").split(",").map((columnName) => {
    return columnName.trim();
  });
}

/** Projects logged queries down to table names and applied equality filters. */
function _tableFilters(
  queryLog: readonly QueryLogEntry[],
): Array<{ table: string; filters: Record<string, unknown> }> {
  return queryLog.map((entry) => {
    return { table: entry.table, filters: entry.filters };
  });
}

/** Finds the logged query entry for a given table. */
function _findQuery(
  options: Readonly<{ queryLog: readonly QueryLogEntry[]; table: string }>,
): QueryLogEntry | undefined {
  return options.queryLog.find((entry) => {
    return entry.table === options.table;
  });
}

/**
 * The stored columns as the database would return them, ordered by `column`
 * in the direction asked for, keeping IDs and dictionary binding markers.
 */
function _orderStoredColumns(
  options: Readonly<{
    storedColumns: readonly StoredColumnRow[];
    column: keyof StoredColumnRow;
    ascending: boolean;
  }>,
): Array<Omit<StoredColumnRow, "column_idx">> {
  const sorted = sortObjList(options.storedColumns, {
    // `prop` can return null for `dictionary_binding_id`. `sortObjList`
    // already sorts nullish keys last at runtime.
    sortBy: prop(options.column) as (row: StoredColumnRow) => string | number,
  });
  const ordered = options.ascending ? sorted : sorted.reverse();
  return ordered.map((row) => {
    return {
      id: row.id,
      original_name: row.original_name,
      dictionary_binding_id: row.dictionary_binding_id,
    };
  });
}

/** Answers `maybeSingle()` for the table being queried by the fake client. */
async function _runMaybeSingle(
  options: Readonly<{
    table: string;
    clientOptions: Readonly<MakeAdminClientOptions>;
  }>,
): Promise<{ data: unknown; error: { message: string } | null }> {
  if (options.table === "datasets__postgres_table") {
    return { data: options.clientOptions.sourceRow, error: null };
  }
  if (options.table === "datasets__geocoding_bindings") {
    if (options.clientOptions.bindingRejection) {
      throw options.clientOptions.bindingRejection;
    }
    if (options.clientOptions.bindingError) {
      return { data: null, error: options.clientOptions.bindingError };
    }
    return { data: options.clientOptions.bindingRow ?? null, error: null };
  }
  throw new Error(`Unexpected maybeSingle table: ${options.table}`);
}

/**
 * A service-role client holding one dataset's Postgres source row (or none),
 * optional location settings, and stored columns, logging each query's table,
 * select list, filters, and sort. Its `order` really sorts by the column and
 * direction it is given, so a lookup asking for the wrong order gets it.
 */
function _makeAdminClient(
  options: Readonly<MakeAdminClientOptions>,
): ConnectorContext["supabaseAdminClient"] {
  const from = vi.fn((table: string) => {
    const entry: QueryLogEntry = { table, filters: {} };
    options.queryLog.push(entry);
    const builder = {
      select: vi.fn((columns: string) => {
        entry.select = columns;
        return builder;
      }),
      eq: vi.fn((column: string, value: unknown) => {
        entry.filters[column] = value;
        return builder;
      }),
      maybeSingle: vi.fn(async () => {
        return await _runMaybeSingle({ table, clientOptions: options });
      }),
      order: vi.fn(
        async (
          column: keyof StoredColumnRow,
          { ascending = true }: { ascending?: boolean } = {},
        ) => {
          entry.orderBy = { column, ascending };
          const ordered = _orderStoredColumns({
            storedColumns: options.storedColumns,
            column,
            ascending,
          });
          return { data: ordered, error: null };
        },
      ),
    };
    return builder;
  });
  // A partial fake: only the query builder calls this lookup makes.
  return createPartialDoubleForTest<ConnectorContext["supabaseAdminClient"]>({
    from,
  });
}

/** Runs `getDatasetRelation` with a fake admin client and returns its log. */
async function _readRelation(
  options: Readonly<Omit<MakeAdminClientOptions, "queryLog">>,
): Promise<{
  relation: ConnectorDatasetRelation | undefined;
  queryLog: QueryLogEntry[];
}> {
  const queryLog: QueryLogEntry[] = [];
  const relation = await createPostgresConnector().getDatasetRelation({
    supabaseAdminClient: _makeAdminClient({ ...options, queryLog }),
    datasetId: DATASET_ID,
  });
  return { relation, queryLog };
}

/** Asserts that a failed settings read throws a safe `ConnectorError`. */
async function _expectSafeSettingsFailure(
  options: Readonly<{
    clientOptions: Omit<MakeAdminClientOptions, "queryLog" | "sourceRow">;
    leakedFragments: readonly string[];
  }>,
): Promise<void> {
  const queryLog: QueryLogEntry[] = [];
  const connectToPostgres = vi.fn();
  const connector = createPostgresConnector({ connectToPostgres });
  const caughtError = await connector
    .getDatasetRelation({
      supabaseAdminClient: _makeAdminClient({
        sourceRow: DEFAULT_SOURCE_ROW,
        ...options.clientOptions,
        queryLog,
      }),
      datasetId: DATASET_ID,
    })
    .catch((error) => {
      return error;
    });

  expect(caughtError).toBeInstanceOf(ConnectorError);
  expect((caughtError as ConnectorError).code).toBe("unknown");
  expect((caughtError as ConnectorError).message).toBe(
    "Failed to read dataset location settings",
  );
  options.leakedFragments.forEach((fragment) => {
    expect((caughtError as ConnectorError).message).not.toContain(fragment);
  });
  expect(queryLog.map(prop("table"))).toEqual([
    "datasets__postgres_table",
    "datasets__geocoding_bindings",
  ]);
  expect(connectToPostgres).not.toHaveBeenCalled();
}

describe("createPostgresConnector - what a dataset reads", () => {
  it("reads a dataset's connection, relation and stored columns in their stored order", async () => {
    const { relation } = await _readRelation({
      sourceRow: {
        workspace_id: WORKSPACE_ID,
        connection_id: CONNECTION_ID,
        schema_name: "sales",
        table_name: "orders.2024",
      },
      // Neither alphabetical nor reversed order matches the stored one.
      storedColumns: [
        _col({ id: "col-2", name: "placed_at", idx: 1 }),
        _col({ id: "col-1", name: "order_id", idx: 0 }),
        _col({ id: "col-3", name: "amount", idx: 2 }),
      ],
    });

    expect(relation).toMatchObject({
      workspaceId: WORKSPACE_ID,
      connectionId: CONNECTION_ID,
      columnNames: ["order_id", "placed_at", "amount"],
    });
    // The table name's own dot survives the round trip through the id.
    expect(PostgresCatalog.parseRelationId(relation!.relationId)).toEqual({
      schemaName: "sales",
      tableName: "orders.2024",
    });
  });

  it("projects only physical source columns in column_idx order, keeping a physical latitude", async () => {
    const { relation, queryLog } = await _readRelation({
      sourceRow: DEFAULT_SOURCE_ROW,
      bindingRow: {
        latitude_column_id: BOUND_LAT_ID,
        longitude_column_id: BOUND_LON_ID,
        match_column_id: BOUND_MATCH_ID,
      },
      // Unsorted physical rows plus bound outputs with suffixes/aliases
      // and a nonphysical dictionary copy.
      storedColumns: [
        _col({ id: "col-zip", name: "zip_code", idx: 2 }),
        _col({ id: BOUND_LAT_ID, name: "location_latitude_2", idx: 5 }),
        _col({ id: "col-lat", name: "latitude", idx: 4 }),
        _col({
          id: "col-dict",
          name: "zip_code_label",
          idx: 1,
          dictId: DICT_ID,
        }),
        _col({ id: BOUND_MATCH_ID, name: "custom_match_alias", idx: 6 }),
        _col({ id: "col-id", name: "id", idx: 0 }),
        _col({ id: BOUND_LON_ID, name: "location_longitude_2", idx: 3 }),
      ],
    });

    expect(relation?.columnNames).toEqual(["id", "zip_code", "latitude"]);
    expect(_findQuery({ queryLog, table: "dataset_columns" })?.orderBy).toEqual(
      ORDER_BY_COLUMN_IDX,
    );
  });

  it("scopes both location settings and stored columns to the dataset and source workspace", async () => {
    const { queryLog } = await _readRelation({
      sourceRow: DEFAULT_SOURCE_ROW,
      bindingRow: null,
      storedColumns: [_col({ id: "col-id", name: "id", idx: 0 })],
    });

    expect(_tableFilters(queryLog)).toEqual([
      SOURCE_QUERY_FILTER,
      { table: "datasets__geocoding_bindings", filters: SCOPED_FILTERS },
      { table: "dataset_columns", filters: SCOPED_FILTERS },
    ]);
    const settingsQuery = _findQuery({
      queryLog,
      table: "datasets__geocoding_bindings",
    });
    const columnsQuery = _findQuery({ queryLog, table: "dataset_columns" });
    expect(_splitSelect(settingsQuery?.select)).toEqual([
      "latitude_column_id",
      "longitude_column_id",
      "match_column_id",
    ]);
    expect(_splitSelect(columnsQuery?.select)).toEqual([
      "id",
      "original_name",
      "dictionary_binding_id",
    ]);
    expect(columnsQuery?.orderBy).toEqual(ORDER_BY_COLUMN_IDX);
  });

  it("keeps unbound location-named physical columns and excludes dictionary copies when no binding exists", async () => {
    const { relation } = await _readRelation({
      sourceRow: DEFAULT_SOURCE_ROW,
      bindingRow: null,
      storedColumns: [
        _col({ id: "col-match", name: "location_match", idx: 3 }),
        _col({ id: "col-lat", name: "latitude", idx: 1 }),
        _col({ id: "col-dict", name: "region_label", idx: 2, dictId: DICT_ID }),
        _col({ id: "col-id", name: "id", idx: 0 }),
      ],
    });

    expect(relation?.columnNames).toEqual(["id", "latitude", "location_match"]);
  });

  it("finds nothing for a dataset no Postgres table backs, without reading settings or columns", async () => {
    const { relation, queryLog } = await _readRelation({
      sourceRow: null,
      storedColumns: [],
    });

    expect(relation).toBeUndefined();
    expect(_tableFilters(queryLog)).toEqual([SOURCE_QUERY_FILTER]);
  });

  it("throws a safe ConnectorError before reading columns or external rows when settings lookup fails", async () => {
    const rawDetail = "permission denied on secret schema 123 Main St";
    await _expectSafeSettingsFailure({
      clientOptions: {
        bindingError: { message: rawDetail },
        storedColumns: [_col({ id: "col-id", name: "id", idx: 0 })],
      },
      leakedFragments: [rawDetail, "123 Main St"],
    });
  });

  it("throws a safe ConnectorError when settings lookup rejects unexpectedly", async () => {
    const rawDetail = "ECONNRESET against private-db.internal";
    await _expectSafeSettingsFailure({
      clientOptions: {
        bindingRejection: new Error(rawDetail),
        storedColumns: [],
      },
      leakedFragments: [rawDetail],
    });
  });
});

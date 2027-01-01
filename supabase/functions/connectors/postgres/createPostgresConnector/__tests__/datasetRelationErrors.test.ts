import {
  ConnectorError,
  type ConnectorContext,
} from "@sbfn/connectors/Connector.ts";
import { createPostgresConnector } from "@sbfn/connectors/postgres/createPostgresConnector/createPostgresConnector.ts";
import { describe, expect, it, vi } from "vitest";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest.ts";

const DATASET_ID = "11111111-1111-4111-8111-111111111111";
const WORKSPACE_ID = "33333333-3333-4333-8333-333333333333";
const CONNECTION_ID = "44444444-4444-4444-8444-444444444444";
const BOUND_LAT_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const BOUND_LON_ID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

const DEFAULT_SOURCE_ROW = {
  workspace_id: WORKSPACE_ID,
  connection_id: CONNECTION_ID,
  schema_name: "public",
  table_name: "customers",
};

type FakeTableOutcome = {
  data?: unknown;
  error?: { message: string } | null;
  rejection?: Error;
};

type FakeAdminOutcomes = {
  source?: FakeTableOutcome;
  binding?: FakeTableOutcome;
  columns?: FakeTableOutcome;
};

/** Answers one fake PostgREST query using its configured outcome. */
async function _runTableOutcome(
  options: Readonly<{
    outcome: Readonly<FakeTableOutcome> | undefined;
    fallbackData: unknown;
  }>,
): Promise<{ data: unknown; error: { message: string } | null }> {
  if (options.outcome?.rejection) {
    throw options.outcome.rejection;
  }
  if (options.outcome?.error) {
    return { data: null, error: options.outcome.error };
  }
  const hasExplicitData =
    options.outcome !== undefined && "data" in options.outcome;
  return {
    data: hasExplicitData ? options.outcome?.data : options.fallbackData,
    error: null,
  };
}

/** Answers `maybeSingle()` for source and binding table queries. */
async function _runMaybeSingle(
  options: Readonly<{
    table: string;
    outcomes: Readonly<FakeAdminOutcomes>;
  }>,
): Promise<{ data: unknown; error: { message: string } | null }> {
  if (options.table === "datasets__postgres_table") {
    return await _runTableOutcome({
      outcome: options.outcomes.source,
      fallbackData: DEFAULT_SOURCE_ROW,
    });
  }
  if (options.table === "datasets__geocoding_bindings") {
    return await _runTableOutcome({
      outcome: options.outcomes.binding,
      fallbackData: null,
    });
  }
  throw new Error(`Unexpected maybeSingle table: ${options.table}`);
}

/** Builds a minimal fake admin client that records queried tables. */
function _makeAdminClient(
  options: Readonly<{
    outcomes: Readonly<FakeAdminOutcomes>;
    queriedTables: string[];
  }>,
): ConnectorContext["supabaseAdminClient"] {
  const from = vi.fn((table: string) => {
    options.queriedTables.push(table);
    const builder = {
      select: vi.fn(() => {
        return builder;
      }),
      eq: vi.fn(() => {
        return builder;
      }),
      maybeSingle: vi.fn(async () => {
        return await _runMaybeSingle({ table, outcomes: options.outcomes });
      }),
      order: vi.fn(async () => {
        if (table === "dataset_columns") {
          return await _runTableOutcome({
            outcome: options.outcomes.columns,
            fallbackData: [],
          });
        }
        throw new Error(`Unexpected order table: ${table}`);
      }),
    };
    return builder;
  });
  return createPartialDoubleForTest<ConnectorContext["supabaseAdminClient"]>({
    from,
  });
}

/** Asserts that a relation lookup fails closed with an exact safe message. */
async function _expectSafeRelationError(
  options: Readonly<{
    outcomes: Readonly<FakeAdminOutcomes>;
    expectedMessage: string;
    expectedTables: readonly string[];
    leakedFragments: readonly string[];
  }>,
): Promise<void> {
  const queriedTables: string[] = [];
  const connectToPostgres = vi.fn();
  const connector = createPostgresConnector({ connectToPostgres });
  const caughtError = await connector
    .getDatasetRelation({
      supabaseAdminClient: _makeAdminClient({
        outcomes: options.outcomes,
        queriedTables,
      }),
      datasetId: DATASET_ID,
    })
    .catch((error) => {
      return error;
    });

  expect(caughtError).toBeInstanceOf(ConnectorError);
  expect((caughtError as ConnectorError).code).toBe("unknown");
  expect((caughtError as ConnectorError).message).toBe(options.expectedMessage);
  options.leakedFragments.forEach((fragment) => {
    expect((caughtError as ConnectorError).message).not.toContain(fragment);
  });
  expect(queriedTables).toEqual(options.expectedTables);
  expect(connectToPostgres).not.toHaveBeenCalled();
}

describe("createPostgresConnector - dataset relation errors", () => {
  it("throws a fixed safe ConnectorError without leaking raw PostgREST text when dataset source lookup errors", async () => {
    const rawDetail =
      'relation "private.datasets__postgres_table" denied for service_role';
    await _expectSafeRelationError({
      outcomes: { source: { error: { message: rawDetail } } },
      expectedMessage: "Failed to read dataset source",
      expectedTables: ["datasets__postgres_table"],
      leakedFragments: [rawDetail, "private.datasets__postgres_table"],
    });
  });

  it("throws a fixed safe ConnectorError without leaking raw transport details when dataset source lookup rejects", async () => {
    const rawDetail = "ECONNREFUSED 10.0.0.42:5432 internal-db";
    await _expectSafeRelationError({
      outcomes: { source: { rejection: new Error(rawDetail) } },
      expectedMessage: "Failed to read dataset source",
      expectedTables: ["datasets__postgres_table"],
      leakedFragments: [rawDetail, "10.0.0.42"],
    });
  });

  it("throws a fixed safe ConnectorError without leaking raw PostgREST text when dataset columns lookup errors", async () => {
    const rawDetail =
      'column "internal_secret_col" does not exist in dataset_columns';
    await _expectSafeRelationError({
      outcomes: { columns: { error: { message: rawDetail } } },
      expectedMessage: "Failed to read dataset columns",
      expectedTables: [
        "datasets__postgres_table",
        "datasets__geocoding_bindings",
        "dataset_columns",
      ],
      leakedFragments: [rawDetail, "internal_secret_col"],
    });
  });

  it("throws a fixed safe ConnectorError without leaking raw transport details when dataset columns lookup rejects", async () => {
    const rawDetail = "ETIMEDOUT querying internal-replica.local";
    await _expectSafeRelationError({
      outcomes: { columns: { rejection: new Error(rawDetail) } },
      expectedMessage: "Failed to read dataset columns",
      expectedTables: [
        "datasets__postgres_table",
        "datasets__geocoding_bindings",
        "dataset_columns",
      ],
      leakedFragments: [rawDetail, "internal-replica.local"],
    });
  });

  it("throws the fixed safe settings ConnectorError before reading columns when a location binding row has a null bound column ID", async () => {
    await _expectSafeRelationError({
      outcomes: {
        binding: {
          data: {
            latitude_column_id: BOUND_LAT_ID,
            longitude_column_id: BOUND_LON_ID,
            match_column_id: null,
          },
        },
      },
      expectedMessage: "Failed to read dataset location settings",
      expectedTables: [
        "datasets__postgres_table",
        "datasets__geocoding_bindings",
      ],
      leakedFragments: [BOUND_LAT_ID, BOUND_LON_ID],
    });
  });
});

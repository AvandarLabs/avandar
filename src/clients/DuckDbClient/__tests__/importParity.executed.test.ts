import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { isDeepStrictEqual } from "node:util";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { runCsvParseAttempts } from "@/clients/DuckDbClient/csvParse/csvParseAttempts";
import { createCsvParseOptionsFromUserHints } from "@/clients/DuckDbClient/csvParse/csvParseOptions";
import { getCsvPreviewData } from "@/clients/DuckDbClient/csvParse/csvPreview";
import { sniffCsvWithDuckDb } from "@/clients/DuckDbClient/csvParse/csvSniff";
import { getQueryStringFromParams } from "@/clients/DuckDbClient/duckDbSqlText";
import { withDuckDb } from "../../../../tests/integration/queries/executedDuckDb";
import type { DuckDbDataType } from "$/models/datasets/DatasetColumn/DuckDbDataTypes";
import type { CsvParseUserHints } from "@/clients/DuckDbClient/csvParse/csvParse.types";
import type {
  DuckDbColumnSchema,
  UnknownRow,
} from "@/clients/DuckDbClient/DuckDbClient.types";
import type {
  DuckDbClientOperations,
  DuckDbRunRawQuery,
} from "@/clients/DuckDbClient/duckDbClientOperations";
import type { DuckDBConnection } from "@duckdb/node-api";
import type { AsyncDuckDB, AsyncDuckDBConnection } from "@duckdb/duckdb-wasm";

/** The options of a sample, with the names that the desktop gives them. */
type SampleOptions = {
  skip_rows?: number;
  delimiter?: string;
  quote?: string;
  escape?: string;
  comment?: string;
  has_header?: boolean;
  date_format?: string;
  timestamp_format?: string;
  columns?: ReadonlyArray<{ name: string; data_type: DuckDbDataType }>;
};

type Refusal = { error: string };

/** The columns with their types, and how many rows there are. */
type TableShape = {
  columns: Array<[name: string, dataType: string]>;
  rowCount: number;
};

/** Every value as text. A long table has a SHA-256 instead of its rows. */
type Table = TableShape & {
  rows?: Array<Array<string | null>>;
  rowsSha256?: string;
};

type ImportOutcome = {
  table: Table | Refusal;
  /** Left out when the preview has the columns and first rows of the table. */
  preview?: TableShape | Refusal;
};

type CsvSample = {
  name: string;
  file: string;
  options?: SampleOptions;
  web: ImportOutcome;
  desktop?: ImportOutcome & { reason: string };
};

/** One sample with everything that the web's functions need to read it. */
type Reading = {
  connection: DuckDBConnection;
  csvPath: string;
  file: File;
  parquetPath: string;
  runRawQuery: DuckDbRunRawQuery;
  userHints: CsvParseUserHints;
};

type Preview = { columns: TableShape["columns"]; rows: UnknownRow[] };

const REPO_ROOT = path.resolve(import.meta.dirname, "../../../..");
const MAX_PREVIEW_ROWS = 200;
const MAX_LISTED_ROWS = 100;

/** Stands for the browser's zone, which decides what a time without one is. */
const BROWSER_TIME_ZONE = "America/New_York";

const { csv: csvSamples } = JSON.parse(
  readFileSync(
    path.join(REPO_ROOT, "tests/data/native-import/expected.json"),
    "utf8",
  ),
) as { csv: CsvSample[] };

let stagingFolder: string;

beforeAll(() => {
  stagingFolder = mkdtempSync(path.join(tmpdir(), "import-parity-"));
});

afterAll(() => {
  rmSync(stagingFolder, { recursive: true });
});

function _getUserHints(
  options: Readonly<SampleOptions> = {},
): CsvParseUserHints {
  return {
    numRowsToSkip: options.skip_rows,
    delimiter: options.delimiter,
    quoteChar: options.quote,
    escapeChar: options.escape,
    commentChar: options.comment,
    hasHeader: options.has_header,
    dateFormat: options.date_format,
    timestampFormat: options.timestamp_format,
    columns: options.columns?.map((column) => {
      return [column.name, column.data_type] as const;
    }),
  };
}

/** Runs the web's SQL on files of the disk instead of registered ones. */
function _makeRunRawQuery(connection: DuckDBConnection): DuckDbRunRawQuery {
  return createPartialDoubleForTest<DuckDbRunRawQuery>(
    async (
      queryString: string,
      options?: Parameters<DuckDbRunRawQuery>[1],
    ) => {
      const reader = await connection.runAndReadAll(
        getQueryStringFromParams({
          queryString,
          params: options?.params ?? {},
        }),
      );
      return { data: reader.getRowObjectsJS() };
    },
  );
}

function _getColumns(
  columns: readonly DuckDbColumnSchema[],
): TableShape["columns"] {
  return columns.map((column) => {
    return [column.column_name, column.column_type];
  });
}

async function _readPreview(
  reading: Readonly<Reading>,
): Promise<Preview | Refusal> {
  const source = {
    runRawQuery: reading.runRawQuery,
    conn: createPartialDoubleForTest<AsyncDuckDBConnection>({}),
    stagingFile: reading.csvPath,
  };
  try {
    const { parseOptions } = await sniffCsvWithDuckDb({
      ...source,
      userHints: reading.userHints,
      parseOptions: createCsvParseOptionsFromUserHints(reading.userHints),
      file: reading.file,
    });
    const preview = await getCsvPreviewData({
      ...source,
      parseOptions,
      maxPreviewRows: MAX_PREVIEW_ROWS,
    });
    return { columns: _getColumns(preview.columns), rows: preview.previewRows };
  } catch {
    return { error: "Refused" };
  }
}

/** Describes a Parquet file with every value as the text of the engine. */
async function _describeParquet(reading: Readonly<Reading>): Promise<Table> {
  const { connection, parquetPath, runRawQuery } = reading;
  const described = await runRawQuery<DuckDbColumnSchema>(
    `DESCRIBE FROM read_parquet('${parquetPath}')`,
  );
  const columns = _getColumns(described.data);
  const texts = columns.map(([name, dataType]) => {
    const column = `"${name.replaceAll('"', '""')}"`;
    return dataType === "TIMESTAMP WITH TIME ZONE"
      ? `(${column} AT TIME ZONE 'UTC')::VARCHAR`
      : `${column}::VARCHAR`;
  });
  const reader = await connection.runAndReadAll(
    `SELECT to_json([${texts.join(", ")}])::VARCHAR
     FROM read_parquet('${parquetPath}')`,
  );
  const lines = reader.getRows().map(([line]) => {
    return String(line);
  });
  const shape = { columns, rowCount: lines.length };
  return lines.length > MAX_LISTED_ROWS
    ? {
        ...shape,
        rowsSha256: createHash("sha256").update(lines.join("\n")).digest("hex"),
      }
    : {
        ...shape,
        rows: lines.map((line) => {
          return JSON.parse(line);
        }),
      };
}

async function _loadTable(
  reading: Readonly<Reading>,
): Promise<Table | Refusal> {
  const db = createPartialDoubleForTest<AsyncDuckDB>({
    dropFile: async () => {
      return null;
    },
  });
  try {
    await runCsvParseAttempts({
      client: createPartialDoubleForTest<DuckDbClientOperations>({
        runRawQuery: reading.runRawQuery,
        getDb: async () => {
          return db;
        },
      }),
      conn: createPartialDoubleForTest<AsyncDuckDBConnection>({}),
      csvStagingFile: reading.csvPath,
      parquetStagingFile: reading.parquetPath,
      userHints: reading.userHints,
      file: reading.file,
    });
  } catch {
    return { error: "Refused" };
  }
  const table = await _describeParquet(reading);
  // The web refuses such a file after the attempts.
  return table.rowCount === 0 ? { error: "NoRows" } : table;
}

async function _hasFirstRowsOfTable(
  options: Readonly<{ reading: Reading; preview: Preview }>,
): Promise<boolean> {
  const { reading, preview } = options;
  const { data } = await reading.runRawQuery(
    `FROM read_parquet('${reading.parquetPath}') LIMIT ${MAX_PREVIEW_ROWS}`,
  );
  return isDeepStrictEqual(data, preview.rows);
}

/** Imports a sample with the web's own functions. */
async function _importWithWeb(
  options: Readonly<{ connection: DuckDBConnection; sample: CsvSample }>,
): Promise<ImportOutcome> {
  const { connection, sample } = options;
  await connection.run(`SET TimeZone = '${BROWSER_TIME_ZONE}'`);
  const csvPath = path.join(REPO_ROOT, sample.file);
  const reading: Reading = {
    connection,
    csvPath,
    file: new File([readFileSync(csvPath)], path.basename(csvPath)),
    parquetPath: path.join(stagingFolder, `${sample.name}.parquet`),
    runRawQuery: _makeRunRawQuery(connection),
    userHints: _getUserHints(sample.options),
  };
  const preview = await _readPreview(reading);
  const table = await _loadTable(reading);
  if ("error" in preview) {
    return { table, preview };
  }
  if (
    !("error" in table) &&
    isDeepStrictEqual(preview.columns, table.columns) &&
    (await _hasFirstRowsOfTable({ reading, preview }))
  ) {
    return { table };
  }
  return {
    table,
    preview: { columns: preview.columns, rowCount: preview.rows.length },
  };
}

describe("what expected.json says about the web", () => {
  it.each(csvSamples)("is what the web makes of $name", async (sample) => {
    const outcome = await withDuckDb((connection) => {
      return _importWithWeb({ connection, sample });
    });

    expect(outcome).toEqual(sample.web);
  });
});

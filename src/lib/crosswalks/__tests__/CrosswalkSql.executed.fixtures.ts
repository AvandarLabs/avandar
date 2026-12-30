import { CrosswalkLayout } from "$/models/crosswalks/CrosswalkLayout/CrosswalkLayout";
import { withDuckDb } from "../../../../tests/integration/queries/executedDuckDb";
import type { Crosswalk } from "$/models/crosswalks/Crosswalk/Crosswalk";
import type { CrosswalkColumn } from "$/models/crosswalks/CrosswalkColumn/CrosswalkColumn";
import type { CrosswalkMapping } from "$/models/crosswalks/CrosswalkMapping/CrosswalkMapping";
import type { CrosswalkSql } from "$/models/crosswalks/CrosswalkSql/CrosswalkSql";
import type { DataDictionaryCodeList } from "$/models/dataDictionaries/DataDictionaryCodeList/DataDictionaryCodeList";
import type { DataDictionaryEntry } from "$/models/dataDictionaries/DataDictionaryEntry/DataDictionaryEntry";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { CrosswalkDraftT } from "@/lib/crosswalks/CrosswalkDraft/CrosswalkDraft.types";

/** Kings march available to crosswalks tests. */
export const KINGS_MARCH = "11111111-1111-4111-8111-111111111111" as Dataset.Id;
/** Kings hostile available to crosswalks tests. */
export const KINGS_HOSTILE =
  "22222222-2222-4222-8222-222222222222" as Dataset.Id;
/** Queens available to crosswalks tests. */
export const QUEENS = "33333333-3333-4333-8333-333333333333" as Dataset.Id;
/** Bronx available to crosswalks tests. */
export const BRONX = "44444444-4444-4444-8444-444444444444" as Dataset.Id;

/** List 129 available to crosswalks tests. */
export const LIST_129 =
  "55555555-5555-4555-8555-555555555555" as DataDictionaryCodeList.Id;
/** List mfu available to crosswalks tests. */
export const LIST_MFU =
  "66666666-6666-4666-8666-666666666666" as DataDictionaryCodeList.Id;
/** Entry sex available to crosswalks tests. */
export const ENTRY_SEX =
  "77777777-7777-4777-8777-777777777777" as DataDictionaryEntry.Id;

/** Each dataset as a table named by its id, the way QETL registers it. */
export const TABLES_SQL = [
  `CREATE TABLE "${KINGS_MARCH}" AS SELECT * FROM (VALUES
    ('K1', 1, '03/02/2026', 501, 24),
    ('K2', 2, '13/45/2026', 10451, 6)
  ) AS t("CaseNo", "GENDER", onset_dt, zip, age_mo)`,
  `CREATE TABLE "${KINGS_HOSTILE}" AS SELECT * FROM (VALUES
    ('K3', 9, '04/01/2026', 1234567, 18)
  ) AS t(caseno, gender, "ONSET_DT", zip, age_mo)`,
  `CREATE TABLE "${QUEENS}" AS SELECT * FROM (VALUES
    ('Q1', 'M', DATE '2026-03-05', '11368'),
    ('Q2', 'X', DATE '2026-03-06', '11101')
  ) AS t(case_id, sex, rash_onset, zip_code)`,
  `CREATE TABLE "${BRONX}" AS SELECT * FROM (VALUES
    (7, 2026, ' female '),
    (8, 2026, 'Male')
  ) AS t("Case No", "Year", sex)`,
];

/** Builds a test dictionary code pair. */
export function makeTestPair(
  code: string,
  label: string,
): DataDictionaryCodeList.Pair {
  return { code, label, acceptedSpellings: [], isMissing: false };
}

/** Shared code lists for executed crosswalk SQL tests. */
export const CODE_LISTS: CrosswalkSql.CodeLists = {
  codeListsById: new Map([
    [
      LIST_129,
      {
        pairs: [
          makeTestPair("1", "Male"),
          makeTestPair("2", "Female"),
          makeTestPair("9", "Unknown"),
        ],
      },
    ],
    [
      LIST_MFU,
      {
        pairs: [
          makeTestPair("M", "Male"),
          makeTestPair("F", "Female"),
          makeTestPair("X", "Other"),
        ],
      },
    ],
  ]),
  primaryCodeListIdByEntryId: new Map([
    [ENTRY_SEX as string, LIST_129 as string],
  ]),
};

/** Builds a test CrosswalkSql column definition. */
export function makeTestColumn(
  name: string,
  dataType: CrosswalkSql.Column["dataType"],
  entryId?: DataDictionaryEntry.Id,
): CrosswalkSql.Column {
  return { id: `col-${name}` as CrosswalkColumn.Id, name, dataType, entryId };
}

/** Builds a test CrosswalkMapping column fill. */
export function makeTestColumnFill(
  sourceColumn: string,
  changes: Partial<Extract<CrosswalkMapping.Fill, { kind: "column" }>> = {},
): CrosswalkMapping.Fill {
  return {
    kind: "column",
    sourceColumn,
    convert: undefined,
    codeListId: undefined,
    holdsLabels: false,
    ...changes,
  };
}

/** Builds a test CrosswalkSql layout. */
export function makeTestSqlLayout(
  layoutId: string,
  datasets: CrosswalkSql.Layout["datasets"],
  fills: Record<string, CrosswalkMapping.Fill>,
): CrosswalkSql.Layout {
  return {
    layoutId: layoutId as CrosswalkLayout.Id,
    datasets,
    fillsByColumnId: new Map(
      Object.entries(fills).map(([name, fill]) => {
        return [`col-${name}`, fill] as const;
      }),
    ),
  };
}

async function _runSqlStatements({
  connection,
  statements,
}: {
  connection: { run: (sql: string) => Promise<unknown> };
  statements: readonly string[];
}): Promise<void> {
  for (const statement of statements) {
    await connection.run(statement);
  }
}

/** Runs `setupSql`, then `sql`, and reads every row as a JSON object. */
export async function readExecutedRows(
  setupSql: readonly string[],
  sql: string,
): Promise<Array<Record<string, unknown>>> {
  return await withDuckDb(async (connection) => {
    await _runSqlStatements({ connection, statements: setupSql });
    const reader = await connection.runAndReadAll(sql);
    return reader.getRowObjectsJson() as Array<Record<string, unknown>>;
  });
}

/** Reads rows and column types of a compiled combined dataset on DuckDB. */
export async function readCombinedOnDuckDb(sql: string): Promise<{
  rows: Array<Record<string, unknown>>;
  types: Record<string, string>;
}> {
  return await withDuckDb(async (connection) => {
    await _runSqlStatements({ connection, statements: TABLES_SQL });
    await connection.run(`CREATE VIEW combined AS ${sql}`);
    const rows = await connection.runAndReadAll(
      `SELECT * FROM combined ORDER BY case_id`,
    );
    const described = await connection.runAndReadAll(
      `SELECT column_name, column_type FROM (DESCRIBE combined)`,
    );
    return {
      rows: rows.getRowObjectsJson() as Array<Record<string, unknown>>,
      types: Object.fromEntries(
        described.getRowObjectsJson().map((row) => {
          return [String(row.column_name), String(row.column_type)];
        }),
      ),
    };
  });
}

/** A one-layout draft that fills `case_id` from the layout's `CaseNo`. */
export function makeSingleLayoutDraft(options: {
  columns: CrosswalkDraftT["columns"];
  fills: Record<string, CrosswalkMapping.Fill>;
  datasetIds: readonly string[];
  columnNames: readonly string[];
}): CrosswalkDraftT {
  const layoutId = "layout-1" as CrosswalkLayout.Id;
  return {
    crosswalkId: "crosswalk-1" as Crosswalk.Id,
    isSaved: true,
    name: "Executed",
    description: undefined,
    codesOutputAs: "labels",
    addsSourceColumn: false,
    outputDatasetId: undefined,
    hiddenLayoutCount: 0,
    columns: options.columns,
    layouts: [
      {
        id: layoutId,
        key: CrosswalkLayout.buildLayoutKey(options.columnNames),
        signature: CrosswalkLayout.buildSignature(options.columnNames),
        columnNames: options.columnNames,
        isReference: true,
        status: "mapped",
        datasetIds: options.datasetIds as Dataset.Id[],
      },
    ],
    mappings: {
      [layoutId]: _makeConfirmedMappings(options.fills),
    },
  };
}

/** Builds the confirmed mappings for the fixture's layout. */
function _makeConfirmedMappings(fills: Record<string, CrosswalkMapping.Fill>) {
  return Object.fromEntries(
    Object.entries(fills).map(([columnId, fill]) => {
      return [
        columnId,
        {
          id: `mapping-${columnId}` as CrosswalkMapping.Id,
          fill,
          status: "confirmed" as const,
          confidence: undefined,
          reason: undefined,
        },
      ];
    }),
  );
}

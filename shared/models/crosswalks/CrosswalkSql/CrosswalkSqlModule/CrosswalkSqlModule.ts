import { quoteSqlIdentifier, quoteSqlLiteral } from "@utils/sql/index.ts";
import { CrosswalkMapping } from "$/models/crosswalks/CrosswalkMapping/CrosswalkMapping.ts";
import {
  getCodeListFingerprint,
  getGovernedDataType,
  getTranslationOutputs,
  toTranslation,
} from "$/models/crosswalks/CrosswalkSql/CrosswalkSqlModule/crosswalkSqlTranslations.ts";
import { ColumnConversion } from "$/models/dataDictionaries/ColumnConversion/ColumnConversion.ts";
import { AvaDataType } from "$/models/datasets/AvaDataType/AvaDataType.ts";
import type { Crosswalk } from "$/models/crosswalks/Crosswalk/Crosswalk.ts";
import type {
  CrosswalkSqlCodeLists,
  CrosswalkSqlColumn,
  CrosswalkSqlInput,
  CrosswalkSqlLayout,
  CrosswalkSqlOutput,
} from "$/models/crosswalks/CrosswalkSql/CrosswalkSql.types.ts";

/** The column each stacked dataset's name is selected as, then renamed. */
const SOURCE_ALIAS = "__ava_source_dataset";

type Fill = CrosswalkMapping.Fill;
type ColumnFill = Extract<Fill, { kind: "column" }>;
type Convert = CrosswalkMapping.Convert;

/** A fill's SQL and the code lists it embedded. */
type FillSql = { sql: string; codeListIds: string[] };

/** A locale-free order, so the same ids sort the same everywhere. */
function _compareCodePoints(textA: string, textB: string): number {
  if (textA === textB) {
    return 0;
  }
  return textA < textB ? -1 : 1;
}

function _toCastSql({
  valueSql,
  typeSql,
}: {
  valueSql: string;
  typeSql: string;
}): string {
  return `TRY_CAST(${valueSql} AS ${typeSql})`;
}

function _toPadSql({
  length,
  textSql,
}: {
  length: number;
  textSql: string;
}): string {
  if (!Number.isInteger(length) || length < 1) {
    throw new Error(`A pad length must be a positive integer, not ${length}`);
  }
  const trimmedSql = `trim(${textSql})`;
  return `CASE WHEN regexp_full_match(${trimmedSql}, '[0-9]+') AND length(${trimmedSql}) < ${length} THEN lpad(${trimmedSql}, ${length}, '0') ELSE ${trimmedSql} END`;
}

function _toTrimAndFixCaseSql({
  letterCase,
  textSql,
}: {
  letterCase: "keep" | "lower" | "upper";
  textSql: string;
}): string {
  const squashedSql = `regexp_replace(trim(${textSql}), '\\s+', ' ', 'g')`;
  return letterCase === "keep" ? squashedSql : `${letterCase}(${squashedSql})`;
}

function _toConvertedSql({
  convert,
  valueSql,
}: {
  convert: Convert;
  valueSql: string;
}): string {
  const textSql = `CAST(${valueSql} AS VARCHAR)`;
  switch (convert.kind) {
    case "parse_date":
      return `TRY_STRPTIME(${textSql}, ${quoteSqlLiteral(convert.format)})`;
    case "pad_text":
      return _toPadSql({ length: convert.length, textSql });
    case "multiply":
      if (!Number.isFinite(convert.factor)) {
        throw new Error(
          `A multiply factor must be finite, not ${convert.factor}`,
        );
      }
      return `TRY_CAST(${valueSql} AS DOUBLE) * ${String(convert.factor)}`;
    case "trim_and_fix_case":
      return _toTrimAndFixCaseSql({ letterCase: convert.letterCase, textSql });
    default: {
      const unknownConvert: never = convert;
      throw new Error(`Unknown conversion: ${JSON.stringify(unknownConvert)}`);
    }
  }
}

function _getPrimaryCodeListId({
  column,
  codeListId,
  codeLists,
}: {
  column: Readonly<CrosswalkSqlColumn>;
  codeListId: string;
  codeLists: Readonly<CrosswalkSqlCodeLists>;
}): string {
  const primaryId =
    column.entryId === undefined
      ? undefined
      : codeLists.primaryCodeListIdByEntryId.get(column.entryId);
  return primaryId !== undefined && codeLists.codeListsById.has(primaryId)
    ? primaryId
    : codeListId;
}

/** A column fill with no code list: its optional conversion, then a cast. */
function _toPlainColumnFillSql({
  valueSql,
  typeSql,
  convert,
}: {
  valueSql: string;
  typeSql: string;
  convert: Convert | undefined;
}): FillSql {
  if (convert !== undefined) {
    return {
      sql: _toCastSql({
        valueSql: _toConvertedSql({ convert, valueSql }),
        typeSql,
      }),
      codeListIds: [],
    };
  }
  const sql =
    typeSql === "VARCHAR"
      ? `CAST(${valueSql} AS VARCHAR)`
      : _toCastSql({ valueSql, typeSql });
  return { sql, codeListIds: [] };
}

function _toColumnFillSql({
  fill,
  column,
  options,
}: {
  fill: ColumnFill;
  column: Readonly<CrosswalkSqlColumn>;
  options: Readonly<
    CrosswalkSqlCodeLists & { codesOutputAs: Crosswalk.CodesOutput }
  >;
}): FillSql {
  const valueSql = quoteSqlIdentifier(fill.sourceColumn);
  const typeSql = AvaDataType.toDuckDbTypeSql(column.dataType);
  const codeList =
    fill.codeListId === undefined
      ? undefined
      : options.codeListsById.get(fill.codeListId);
  if (fill.codeListId !== undefined && codeList !== undefined) {
    const primaryId = _getPrimaryCodeListId({
      column,
      codeListId: fill.codeListId,
      codeLists: options,
    });
    const primaryPairs =
      options.codeListsById.get(primaryId)?.pairs ?? codeList.pairs;
    const conversion = toTranslation({
      pairs: codeList.pairs,
      primaryPairs,
      isPrimaryList: primaryId === fill.codeListId,
      holdsLabels: fill.holdsLabels,
      codesOutputAs: options.codesOutputAs,
    });
    return {
      sql: _toCastSql({
        valueSql: ColumnConversion.toCaseSql({ valueSql, conversion }),
        typeSql,
      }),
      codeListIds: [...new Set([fill.codeListId, primaryId])],
    };
  }
  return _toPlainColumnFillSql({ valueSql, typeSql, convert: fill.convert });
}

function _toExpressionSql(sql: string): string {
  return sql.replace(
    CrosswalkMapping.COMBINE_PLACEHOLDER_PATTERN,
    (_placeholder, name: string) => {
      return quoteSqlIdentifier(name);
    },
  );
}

function _toFillSql(
  options: Readonly<
    CrosswalkSqlCodeLists & {
      fill: Fill | undefined;
      column: CrosswalkSqlColumn;
      codesOutputAs: Crosswalk.CodesOutput;
    }
  >,
): FillSql {
  const { fill, column } = options;
  const typeSql = AvaDataType.toDuckDbTypeSql(column.dataType);
  if (fill === undefined || fill.kind === "empty") {
    return { sql: `CAST(NULL AS ${typeSql})`, codeListIds: [] };
  }
  if (fill.kind === "column") {
    return _toColumnFillSql({ fill, column, options });
  }
  if (fill.kind === "constant") {
    const literalSql = quoteSqlLiteral(fill.value);
    const sql =
      typeSql === "VARCHAR"
        ? literalSql
        : _toCastSql({ valueSql: literalSql, typeSql });
    return { sql, codeListIds: [] };
  }
  return {
    sql: _toCastSql({
      valueSql: `(${_toExpressionSql(fill.sql)})`,
      typeSql,
    }),
    codeListIds: [],
  };
}

function _toPublicFillSql(
  options: Readonly<
    CrosswalkSqlCodeLists & {
      fill: Fill | undefined;
      column: CrosswalkSqlColumn;
      codesOutputAs: Crosswalk.CodesOutput;
    }
  >,
): string {
  return _toFillSql(options).sql;
}

function _toDatasetsSql({
  layout,
  hasSourceColumn,
}: {
  layout: Readonly<CrosswalkSqlLayout>;
  hasSourceColumn: boolean;
}): string {
  return layout.datasets
    .map((dataset) => {
      const sourceSql = hasSourceColumn
        ? `${quoteSqlLiteral(dataset.name)} AS ${quoteSqlIdentifier(SOURCE_ALIAS)}, `
        : "";
      return `SELECT ${sourceSql}* FROM ${quoteSqlIdentifier(dataset.id)}`;
    })
    .join("\n  UNION ALL BY NAME\n  ");
}

function _toBranch({
  layout,
  input,
}: {
  layout: Readonly<CrosswalkSqlLayout>;
  input: Readonly<CrosswalkSqlInput>;
}): FillSql {
  const fillSqls = input.columns.map((column) => {
    const fillSql = _toFillSql({
      ...input,
      fill: layout.fillsByColumnId.get(column.id),
      column,
    });
    return {
      ...fillSql,
      sql: `${fillSql.sql} AS ${quoteSqlIdentifier(column.name)}`,
    };
  });
  const sourceItems =
    input.sourceColumnName === undefined
      ? []
      : [
          `CAST(${quoteSqlIdentifier(SOURCE_ALIAS)} AS VARCHAR) AS ${quoteSqlIdentifier(input.sourceColumnName)}`,
        ];
  const selectItems = [
    ...sourceItems,
    ...fillSqls.map((fillSql) => {
      return fillSql.sql;
    }),
  ];
  const datasetsSql = _toDatasetsSql({
    layout,
    hasSourceColumn: input.sourceColumnName !== undefined,
  });
  return {
    sql: `SELECT ${selectItems.join(",\n  ")}\nFROM (\n  ${datasetsSql}\n)`,
    codeListIds: fillSqls.flatMap((fillSql) => {
      return fillSql.codeListIds;
    }),
  };
}

function _compile(input: Readonly<CrosswalkSqlInput>): CrosswalkSqlOutput {
  // One `SELECT` per layout with every output aliased, stacked with
  // `UNION ALL BY NAME`. A layout's datasets share their column names, so
  // they stack first with `SELECT *` under each dataset's name.
  const layouts = input.layouts.filter((layout) => {
    return layout.datasets.length > 0;
  });
  const columns = [
    ...(input.sourceColumnName === undefined
      ? []
      : [{ name: input.sourceColumnName, dataType: "varchar" as const }]),
    ...input.columns.map((column) => {
      return { name: column.name, dataType: column.dataType };
    }),
  ];
  if (layouts.length === 0 || columns.length === 0) {
    throw new Error("crosswalk-nothing-to-combine");
  }
  const branches = layouts.map((layout) => {
    return _toBranch({ layout, input });
  });
  const usedCodeListIds = branches.flatMap((branch) => {
    return branch.codeListIds;
  });
  return {
    sql: branches
      .map((branch) => {
        return branch.sql;
      })
      .join("\nUNION ALL BY NAME\n"),
    columns,
    usedCodeListIds: [...new Set(usedCodeListIds)].sort(_compareCodePoints),
  };
}

/**
 * Pure rules for compiling a crosswalk into its combined dataset's SQL:
 * each fill's expression, the translation that reconciles codings to the
 * primary list, a governed column's type, and a fingerprint of a code
 * list's pairs, for example to tell whether a list changed since it was
 * embedded. Builds SQL text only; it runs nothing.
 */
export const CrosswalkSqlModule = {
  /** The column each stacked dataset's name is selected as, then renamed. */
  SOURCE_ALIAS,

  /**
   * The combined dataset's SQL, stacking every layout's datasets, and the
   * columns it outputs.
   */
  compile: _compile,

  /**
   * The SQL expression that fills one column of the combined dataset from one
   * layout's datasets, cast to the column's type.
   */
  toFillSql: _toPublicFillSql,

  /**
   * A Combine expression as SQL: each `{column name}` placeholder replaced by
   * the column's quoted identifier.
   */
  toExpressionSql: _toExpressionSql,

  /**
   * The conversion that turns a source column holding codes or labels into
   * what the combined dataset outputs.
   */
  toTranslation,

  /** What each pair of a fill's code list becomes in the combined dataset. */
  getTranslationOutputs,

  /** The type a column an entry governs takes in labels or codes mode. */
  getGovernedDataType,

  /** A fingerprint of a code list's pairs to detect SQL staleness. */
  getCodeListFingerprint,
};

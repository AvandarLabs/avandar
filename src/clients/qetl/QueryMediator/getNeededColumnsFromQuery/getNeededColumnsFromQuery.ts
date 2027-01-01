import { makeObject } from "@avandar/utils";
import {
  normalizeColumns,
  unionColumnSets,
} from "$/models/relations/RelationCacheKey/RelationCacheKey";
import { collectMultiDatasetColumns } from "@/clients/qetl/QueryMediator/getNeededColumnsFromQuery/collectMultiDatasetColumns/collectMultiDatasetColumns";
import {
  getAliasNamesFromTokens,
  getAliasScopeIndexFromTokens,
  getColumnSetFromAliasReference,
  getTopLevelKeywordIndexFromTokens,
  shouldSkipIdentifier,
} from "@/clients/qetl/QueryMediator/getNeededColumnsFromQuery/neededColumnTokenHelpers";
import { DuckDbSqlAnalyzer } from "@/lib/sql/DuckDbSqlAnalyzer/DuckDbSqlAnalyzer";
import { getIdentifierParts } from "@/lib/sql/DuckDbSqlAnalyzer/duckDbSqlIdentifiers";
import {
  getKeywordIndex,
  getParenthesisDepths,
  getSqlTokens,
  isKeywordToken,
} from "@/lib/sql/DuckDbSqlAnalyzer/duckDbSqlTokens";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { ConceptAttributeColumn } from "@/clients/qetl/QueryMediator/conceptRelation/buildConceptViewSql/buildConceptViewSql";
import type { ConceptRelationPlan } from "@/clients/qetl/QueryMediator/conceptRelation/conceptRelation.types";
import type {
  ColumnSet,
  ColumnSetByDatasetId,
} from "@/clients/qetl/QueryMediator/getNeededColumnsFromQuery/getNeededColumnsFromQuery.types";
import type { SqlToken } from "@/lib/sql/DuckDbSqlAnalyzer/DuckDbSqlAnalyzer.types";

function _isDatasetColumnAttribute(
  column: ConceptAttributeColumn,
): column is Extract<ConceptAttributeColumn, { kind: "dataset_column" }> {
  return column.kind === "dataset_column";
}

function _getConceptColumnsByDatasetId(
  plans: readonly ConceptRelationPlan[],
): ColumnSetByDatasetId {
  return plans.reduce<ColumnSetByDatasetId>((columnsByDatasetId, plan) => {
    return plan.attributeColumns
      .filter(_isDatasetColumnAttribute)
      .reduce((nextColumnsByDatasetId, column) => {
        const prior = nextColumnsByDatasetId[column.datasetId] ?? [];
        nextColumnsByDatasetId[column.datasetId] = unionColumnSets(prior, [
          column.selectColumnName,
          column.primaryKeyColumnName,
          // A per-period field also reads its date column, so a projected
          // load must keep it or the view fails to bind.
          ...(column.valueShape === "bucketed_list"
            ? [column.bucketColumnName]
            : []),
        ]);
        return nextColumnsByDatasetId;
      }, columnsByDatasetId);
  }, {});
}

function _getSqlDatasetIds(rawSql: string): string[] | undefined {
  const analysis = DuckDbSqlAnalyzer.getDuckDbSqlAnalysisFromSql(rawSql);
  if (analysis.kind !== "read") {
    return undefined;
  }
  return analysis.relations.flatMap((relation) => {
    return relation.kind === "dataset" ? [relation.id] : [];
  });
}

function _selectListHasStar(tokens: readonly SqlToken[]): boolean {
  const depths = getParenthesisDepths(tokens);
  const selectIndex = getKeywordIndex({
    depth: 0,
    endIndex: tokens.length,
    keyword: "SELECT",
    startIndex: 0,
    tokens,
  });
  const fromIndex = getKeywordIndex({
    depth: 0,
    endIndex: tokens.length,
    keyword: "FROM",
    startIndex: selectIndex ?? 0,
    tokens,
  });
  if (selectIndex === undefined || fromIndex === undefined) {
    return true;
  }
  return tokens.slice(selectIndex, fromIndex).some((token, relativeIndex) => {
    return depths[selectIndex + relativeIndex] === 0 && token.value === "*";
  });
}

function _foldAsciiLower(value: string): string {
  return value.replace(/[A-Z]/g, (ch) => {
    return ch.toLowerCase();
  });
}

function _findSqlDatasetId(
  options: Readonly<{
    name: string;
    sqlDatasetIds: readonly string[];
  }>,
): string | undefined {
  const foldedName = _foldAsciiLower(options.name);
  return options.sqlDatasetIds.find((datasetId) => {
    return _foldAsciiLower(datasetId) === foldedName;
  });
}

function _getColumnRefAtIndex(
  options: Readonly<{
    index: number;
    sqlDatasetIds: readonly string[];
    tokens: readonly SqlToken[];
  }>,
): { columnName: string; datasetId: string; endIndex: number } | undefined {
  const { index, sqlDatasetIds, tokens } = options;
  const identifier = getIdentifierParts({ startIndex: index, tokens });
  const columnName = identifier?.parts.at(-1);
  if (identifier === undefined || columnName === undefined) {
    return undefined;
  }
  const tableName =
    identifier.parts.length >= 2 ? identifier.parts[0] : undefined;
  if (tableName !== undefined) {
    const datasetId = _findSqlDatasetId({ name: tableName, sqlDatasetIds });
    return datasetId !== undefined
      ? { columnName, datasetId, endIndex: identifier.endIndex }
      : undefined;
  }
  if (
    _findSqlDatasetId({ name: columnName, sqlDatasetIds }) !== undefined ||
    sqlDatasetIds.length !== 1
  ) {
    return undefined;
  }
  return {
    columnName,
    datasetId: sqlDatasetIds[0]!,
    endIndex: identifier.endIndex,
  };
}

type GetContributedColumnSetOptions = {
  aliasNames: ReturnType<typeof getAliasNamesFromTokens>;
  aliasScopeIndex: ReturnType<typeof getAliasScopeIndexFromTokens>;
  columnName: string;
  index: number;
  orderByIndex: ReturnType<typeof getTopLevelKeywordIndexFromTokens>;
  tokens: readonly SqlToken[];
};

/** The columns that the name at `index` adds to its dataset's column set. */
function _getContributedColumnSet(
  options: Readonly<GetContributedColumnSetOptions>,
): ReturnType<typeof getColumnSetFromAliasReference> | string[] {
  const {
    aliasNames,
    aliasScopeIndex,
    columnName,
    index,
    orderByIndex,
    tokens,
  } = options;
  // An alias is only ever named bare. A qualified name is a source column.
  const isBareName =
    tokens[index - 1]?.value !== "." && tokens[index + 1]?.value !== ".";
  const isAliasName = isBareName && aliasNames.has(_foldAsciiLower(columnName));
  return isAliasName
    ? getColumnSetFromAliasReference({
        aliasScopeIndex,
        columnName,
        index,
        orderByIndex,
      })
    : [columnName];
}

function _collectSingleDatasetColumns(
  options: Readonly<{
    tokens: readonly SqlToken[];
    sqlDatasetIds: readonly string[];
  }>,
): ColumnSetByDatasetId {
  const { tokens, sqlDatasetIds } = options;
  const aliasNames = getAliasNamesFromTokens(tokens);
  const aliasScopeIndex = getAliasScopeIndexFromTokens(tokens);
  const orderByIndex = getTopLevelKeywordIndexFromTokens({
    tokens,
    keyword: "ORDER",
  });
  return tokens.reduce<ColumnSetByDatasetId>(
    (columnsByDatasetId, _token, index) => {
      if (shouldSkipIdentifier({ tokens, index })) {
        return columnsByDatasetId;
      }
      const columnRef = _getColumnRefAtIndex({
        index,
        sqlDatasetIds,
        tokens,
      });
      if (columnRef === undefined) {
        return columnsByDatasetId;
      }
      const contributed = _getContributedColumnSet({
        aliasNames,
        aliasScopeIndex,
        columnName: columnRef.columnName,
        index,
        orderByIndex,
        tokens,
      });
      const prior = columnsByDatasetId[columnRef.datasetId] ?? [];
      columnsByDatasetId[columnRef.datasetId] = unionColumnSets(
        prior,
        contributed,
      );
      return columnsByDatasetId;
    },
    {},
  );
}

/** Every dataset the statement names, each needing all of its columns. */
function _buildAllColumnsByDatasetId(
  sqlDatasetIds: readonly string[],
): ColumnSetByDatasetId {
  return makeObject(sqlDatasetIds, { defaultValue: "all" as const });
}

function _getSqlColumnsByDatasetId(
  rawSql: string,
): ColumnSetByDatasetId | "all" {
  const sqlDatasetIds = _getSqlDatasetIds(rawSql);
  if (sqlDatasetIds === undefined) {
    return "all";
  }
  const tokens = getSqlTokens(rawSql);
  // A `NATURAL` join matches on every column its two sides share, and the
  // SQL names none of them, so like `*` it reads columns no name reveals.
  if (
    _selectListHasStar(tokens) ||
    tokens.some((token) => {
      return isKeywordToken({ token, keywords: "NATURAL" });
    })
  ) {
    return _buildAllColumnsByDatasetId(sqlDatasetIds);
  }
  if (sqlDatasetIds.length < 2) {
    return _collectSingleDatasetColumns({ tokens, sqlDatasetIds });
  }
  const multiDatasetColumns = collectMultiDatasetColumns({
    tokens,
    sqlDatasetIds,
  });
  return multiDatasetColumns === "ambiguous"
    ? _buildAllColumnsByDatasetId(sqlDatasetIds)
    : multiDatasetColumns;
}

function _getCombinedColumnSet(
  options: Readonly<{
    sqlColumns: ColumnSetByDatasetId | "all";
    conceptColumns: ColumnSetByDatasetId;
    datasetId: Dataset.Id;
  }>,
): ColumnSet {
  const { sqlColumns, conceptColumns, datasetId } = options;
  if (sqlColumns === "all") {
    return "all";
  }
  const combined = unionColumnSets(
    sqlColumns[datasetId] ?? [],
    conceptColumns[datasetId] ?? [],
  );
  if (combined === "all" || combined.length > 0) {
    return normalizeColumns(combined);
  }
  return "all";
}

/**
 * The columns each dataset relation must hold for this query.
 *
 * Concept contributors are read from attribute mappings. SQL names are read
 * from an explicit select list. `SELECT *`, unreadable SQL, a `NATURAL` join,
 * and a dataset with no attributed names fail wide to `"all"`. So does every
 * dataset in a statement that names two or more datasets and uses any name
 * not qualified by a dataset id, such as a bare column or a table alias, a
 * dataset id with more than two parts, or a bare dataset id read as a row.
 */
export function getNeededColumnsFromQuery(
  options: Readonly<{
    conceptRelations: readonly ConceptRelationPlan[];
    datasetIds: readonly Dataset.Id[];
    rawSql: string;
  }>,
): ColumnSetByDatasetId {
  const conceptColumns = _getConceptColumnsByDatasetId(
    options.conceptRelations,
  );
  const sqlColumns = _getSqlColumnsByDatasetId(options.rawSql);
  return Object.fromEntries(
    options.datasetIds.map((datasetId) => {
      return [
        datasetId,
        _getCombinedColumnSet({ sqlColumns, conceptColumns, datasetId }),
      ];
    }),
  );
}

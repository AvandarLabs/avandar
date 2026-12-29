import { RelationRef } from "$/models/relations/RelationRef/RelationRef";
import {
  getTableNameFromRawValuesViewName,
  getTableNameFromRowNumberedViewName,
} from "@/clients/DuckDbClient/duckDbSqlText";
import { getCopyRelationSourceIndexes } from "@/lib/sql/DuckDbSqlAnalyzer/duckDbSqlCopyStatements";
import {
  getCteAliases,
  isSuppressedCteAlias,
} from "@/lib/sql/DuckDbSqlAnalyzer/duckDbSqlCteScopes";
import {
  getDatasetIdFromRelationAtIndex,
  getDatasetIdFromTableName,
  getIdentifierParts,
  isInspectableInternalTableName,
  isRelationTableName,
} from "@/lib/sql/DuckDbSqlAnalyzer/duckDbSqlIdentifiers";
import {
  getCommaSourceIndexes,
  getDirectSourceIndexes,
} from "@/lib/sql/DuckDbSqlAnalyzer/duckDbSqlSourceIndexes";
import { SUBQUERY_START_KEYWORDS } from "@/lib/sql/DuckDbSqlAnalyzer/duckDbSqlStatements";
import {
  getClosingParenthesisIndex,
  isKeywordToken,
  isSymbolToken,
} from "@/lib/sql/DuckDbSqlAnalyzer/duckDbSqlTokens";
import type {
  CteAlias,
  DuckDbSqlAnalysis,
  DuckDbUnsafeSqlReason,
  IdentifierParts,
  NestedSqlAnalyzer,
  SourceAnalysis,
  SqlToken,
} from "@/lib/sql/DuckDbSqlAnalyzer/DuckDbSqlAnalyzer.types";

type TableFunctionOptions = {
  functionNameIndex: number;
  getNestedSqlAnalysis: NestedSqlAnalyzer;
  recursionDepth: number;
  tokens: readonly SqlToken[];
};

type IdentifierSourceOptions = {
  aliases: readonly CteAlias[];
  allowCteSuppression: boolean;
  getNestedSqlAnalysis: NestedSqlAnalyzer;
  identifier: IdentifierParts;
  recursionDepth: number;
  sourceIndex: number;
  tokens: readonly SqlToken[];
};

type SourceOptions = {
  aliases: readonly CteAlias[];
  allowCteSuppression: boolean;
  getNestedSqlAnalysis: NestedSqlAnalyzer;
  recursionDepth: number;
  sourceIndex: number;
  tokens: readonly SqlToken[];
};

const INSPECTABLE_TABLE_FUNCTIONS = new Set([
  "generate_series",
  "range",
  "unnest",
  "json_each",
]);

/** Table-factor prefix modifiers that sit directly before a source relation. */
const SOURCE_PREFIX_KEYWORDS = new Set(["LATERAL", "ONLY"]);

/**
 * Builds a read-only source analysis over the given relation table names and,
 * optionally, the internal tables it reads.
 */
function _readSourceAnalysis({
  relationTableNames,
  internalTableNames = [],
}: {
  relationTableNames: readonly string[];
  internalTableNames?: readonly string[];
}): SourceAnalysis {
  return {
    relationTableNames: [...relationTableNames],
    internalTableNames: [...internalTableNames],
    isMutating: false,
    mutatedDatasetIds: [],
  };
}

/** Builds a source analysis that fails closed with the given reason. */
function _unsafeSourceAnalysis(
  unsafeReason: DuckDbUnsafeSqlReason,
): SourceAnalysis {
  return {
    relationTableNames: [],
    internalTableNames: [],
    unsafeReason,
    isMutating: false,
    mutatedDatasetIds: [],
  };
}

function _getSourceAnalysisFromDuckDbSqlAnalysis(
  analysis: Readonly<DuckDbSqlAnalysis>,
): SourceAnalysis {
  if (analysis.kind === "read") {
    return _readSourceAnalysis({
      relationTableNames: analysis.relations.map((relation) => {
        return RelationRef.toTableName(relation);
      }),
      internalTableNames: analysis.internalTableNames,
    });
  }
  if (analysis.kind === "mutating") {
    // A dataset's table name is its bare id, so the read ids of a nested
    // mutating statement are already table names.
    return {
      relationTableNames: analysis.readDatasetIds,
      internalTableNames: [],
      isMutating: true,
      mutatedDatasetIds: analysis.mutatedDatasetIds,
    };
  }
  return {
    relationTableNames: analysis.datasetIds,
    internalTableNames: [],
    unsafeReason: analysis.reason,
    isMutating: false,
    mutatedDatasetIds: [],
  };
}

function _getFunctionArgumentTokens(
  options: Readonly<{
    tokens: readonly SqlToken[];
    functionNameIndex: number;
  }>,
): SqlToken[] | undefined {
  const { functionNameIndex, tokens } = options;
  const openingIndex = functionNameIndex + 1;
  if (!isSymbolToken({ token: tokens[openingIndex], value: "(" })) {
    return undefined;
  }
  const closingIndex = getClosingParenthesisIndex({ tokens, openingIndex });
  return closingIndex === undefined
    ? undefined
    : tokens.slice(openingIndex + 1, closingIndex);
}

function _getAnalysisFromQueryFunction(
  options: Readonly<TableFunctionOptions>,
): SourceAnalysis {
  const { functionNameIndex, recursionDepth, tokens } = options;
  const argumentTokens = _getFunctionArgumentTokens({
    tokens,
    functionNameIndex,
  });
  if (argumentTokens?.length !== 1 || argumentTokens[0]?.kind !== "string") {
    return _unsafeSourceAnalysis("dynamic-query");
  }
  const nestedAnalysis = options.getNestedSqlAnalysis({
    sql: argumentTokens[0].value,
    recursionDepth: recursionDepth + 1,
  });
  return _getSourceAnalysisFromDuckDbSqlAnalysis(nestedAnalysis);
}

function _getAnalysisFromTableFunction(
  options: Readonly<TableFunctionOptions>,
): SourceAnalysis {
  const { functionNameIndex, tokens } = options;
  const functionName = tokens[functionNameIndex]?.value.toLowerCase() ?? "";
  const argumentTokens = _getFunctionArgumentTokens({
    tokens,
    functionNameIndex,
  });
  if (argumentTokens === undefined) {
    return _unsafeSourceAnalysis("invalid-sql");
  }
  if (functionName === "query") {
    return _getAnalysisFromQueryFunction(options);
  }
  if (functionName === "query_table") {
    if (argumentTokens.length !== 1 || argumentTokens[0]?.kind !== "string") {
      return _unsafeSourceAnalysis("dynamic-query");
    }
    const datasetId = getDatasetIdFromTableName(argumentTokens[0].value);
    return datasetId === undefined
      ? _unsafeSourceAnalysis("uninspectable-source")
      : _readSourceAnalysis({ relationTableNames: [datasetId] });
  }
  return INSPECTABLE_TABLE_FUNCTIONS.has(functionName)
    ? _readSourceAnalysis({ relationTableNames: [] })
    : _unsafeSourceAnalysis("uninspectable-source");
}

/**
 * The dataset table an auxiliary view (`ava_rows_` or `ava_raw_`) reads, or
 * undefined for any other name.
 */
function _getTableNameFromAuxiliaryViewName(
  viewName: string,
): string | undefined {
  return (
    getTableNameFromRowNumberedViewName(viewName) ??
    getTableNameFromRawValuesViewName(viewName)
  );
}

function _getSinglePartTableAnalysis(
  tableName: string | undefined,
): SourceAnalysis {
  if (tableName === undefined) {
    return _unsafeSourceAnalysis("uninspectable-source");
  }
  // An `ava_rows_<datasetId>` or `ava_raw_<datasetId>` view reads the
  // dataset's own registered parquet file, so report it as that dataset.
  const auxiliaryViewTableName = _getTableNameFromAuxiliaryViewName(tableName);
  if (
    auxiliaryViewTableName !== undefined &&
    isRelationTableName(auxiliaryViewTableName)
  ) {
    return _readSourceAnalysis({
      relationTableNames: [auxiliaryViewTableName],
    });
  }
  if (isInspectableInternalTableName(tableName)) {
    return _readSourceAnalysis({
      relationTableNames: [],
      internalTableNames: [tableName],
    });
  }
  return _unsafeSourceAnalysis("uninspectable-source");
}

function _getAnalysisFromIdentifierSource(
  options: Readonly<IdentifierSourceOptions>,
): SourceAnalysis {
  const { aliases, identifier, sourceIndex, tokens } = options;
  if (isSymbolToken({ token: tokens[identifier.endIndex + 1], value: "(" })) {
    return _getAnalysisFromTableFunction({
      functionNameIndex: identifier.endIndex,
      getNestedSqlAnalysis: options.getNestedSqlAnalysis,
      recursionDepth: options.recursionDepth,
      tokens,
    });
  }
  const tableName = identifier.parts.at(-1)?.toLowerCase();
  if (
    options.allowCteSuppression &&
    isSuppressedCteAlias({
      aliases,
      index: sourceIndex,
      parts: identifier.parts,
    })
  ) {
    return _readSourceAnalysis({ relationTableNames: [] });
  }
  if (tableName !== undefined && isRelationTableName(tableName)) {
    return _readSourceAnalysis({ relationTableNames: [tableName] });
  }
  if (identifier.parts.length === 1) {
    return _getSinglePartTableAnalysis(tableName);
  }
  return _unsafeSourceAnalysis("uninspectable-source");
}

/**
 * Returns whether a parenthesis opens a subquery, whose own `FROM` clauses
 * name its relations, rather than a parenthesized join.
 */
function _opensSubquery(
  options: Readonly<{ tokens: readonly SqlToken[]; openingIndex: number }>,
): boolean {
  const { openingIndex, tokens } = options;
  return isKeywordToken({
    token: tokens[openingIndex + 1],
    keywords: SUBQUERY_START_KEYWORDS,
  });
}

function _getAnalysisFromSource(
  options: Readonly<SourceOptions>,
): SourceAnalysis {
  const { sourceIndex, tokens } = options;
  const sourceToken = tokens[sourceIndex];
  if (isSymbolToken({ token: sourceToken, value: "(" })) {
    return _opensSubquery({ tokens, openingIndex: sourceIndex })
      ? _readSourceAnalysis({ relationTableNames: [] })
      : _getAnalysisFromSource({ ...options, sourceIndex: sourceIndex + 1 });
  }
  if (
    isKeywordToken({ token: sourceToken, keywords: SOURCE_PREFIX_KEYWORDS })
  ) {
    return _getAnalysisFromSource({ ...options, sourceIndex: sourceIndex + 1 });
  }
  if (isKeywordToken({ token: sourceToken, keywords: "VALUES" })) {
    return _readSourceAnalysis({ relationTableNames: [] });
  }
  const identifier = getIdentifierParts({ tokens, startIndex: sourceIndex });
  if (identifier === undefined) {
    return _unsafeSourceAnalysis("uninspectable-source");
  }
  return _getAnalysisFromIdentifierSource({ ...options, identifier });
}

function _getAnalysisFromCopyRelation(
  options: Readonly<{ tokens: readonly SqlToken[]; relationIndex: number }>,
): SourceAnalysis {
  const datasetId = getDatasetIdFromRelationAtIndex(options);
  return datasetId === undefined
    ? _unsafeSourceAnalysis("uninspectable-source")
    : _readSourceAnalysis({ relationTableNames: [datasetId] });
}

/** Analyzes every relation the SQL reads from, in token order. */
export function getSourceAnalyses(
  options: Readonly<{
    getNestedSqlAnalysis: NestedSqlAnalyzer;
    recursionDepth: number;
    tokens: readonly SqlToken[];
  }>,
): SourceAnalysis[] {
  const { recursionDepth, tokens } = options;
  const aliases = getCteAliases(tokens);
  const copyRelationSourceIndexes = new Set(
    getCopyRelationSourceIndexes(tokens),
  );
  const { introspectionSourceIndexes, sourceIndexes: directSourceIndexes } =
    getDirectSourceIndexes(tokens);
  const sourceIndexes = Array.from(
    new Set([...directSourceIndexes, ...getCommaSourceIndexes(tokens)]),
  ).sort((leftIndex, rightIndex) => {
    return leftIndex - rightIndex;
  });
  return sourceIndexes.map((sourceIndex) => {
    if (copyRelationSourceIndexes.has(sourceIndex)) {
      return _getAnalysisFromCopyRelation({
        tokens,
        relationIndex: sourceIndex,
      });
    }
    return _getAnalysisFromSource({
      aliases,
      allowCteSuppression: !introspectionSourceIndexes.has(sourceIndex),
      getNestedSqlAnalysis: options.getNestedSqlAnalysis,
      recursionDepth,
      sourceIndex,
      tokens,
    });
  });
}

import { unionColumnSets } from "$/models/relations/RelationCacheKey/RelationCacheKey";
import {
  getAliasNamesFromTokens,
  getAliasScopeIndexFromTokens,
  getColumnSetFromAliasReference,
  getTopLevelKeywordIndexFromTokens,
  shouldSkipIdentifier,
} from "@/clients/qetl/QueryMediator/getNeededColumnsFromQuery/neededColumnTokenHelpers";
import {
  getIdentifierParts,
  getRelationRefFromTableName,
} from "@/lib/sql/DuckDbSqlAnalyzer/duckDbSqlIdentifiers";
import {
  getParenthesisDepths,
  isKeywordToken,
  isSymbolToken,
} from "@/lib/sql/DuckDbSqlAnalyzer/duckDbSqlTokens";
import type {
  ColumnSetByDatasetId,
  TokenAtIndex,
} from "@/clients/qetl/QueryMediator/getNeededColumnsFromQuery/getNeededColumnsFromQuery.types";
import type { SqlToken } from "@/lib/sql/DuckDbSqlAnalyzer/DuckDbSqlAnalyzer.types";

/**
 * Where a bare name may refer to a select-list alias rather than a column.
 * `collectMultiDatasetColumns` reads it once per statement and passes it to
 * `_getChainAttribution`, which uses it to tell an `ORDER BY` alias from a
 * column.
 */
type AliasScope = {
  aliasNames: ReadonlySet<string>;
  aliasScopeIndex: number | undefined;
  orderByIndex: number | undefined;
};

/**
 * What one identifier chain contributes to a statement that names two or
 * more datasets, read by `_getChainAttribution` and folded together by
 * `collectMultiDatasetColumns`: a column pinned to one dataset, `"none"` for
 * a table name, a concept view's column, or an `ORDER BY` alias, and
 * `"ambiguous"` for a name that could belong to any dataset.
 */
type ChainAttribution =
  | { columnName: string; datasetId: string }
  | "ambiguous"
  | "none";

/** The chain start plus the statement facts `_getChainAttribution` reads. */
type ChainContext = TokenAtIndex & {
  aliasScope: AliasScope;
  sqlDatasetIds: readonly string[];
};

/** Keywords a relation name directly follows, for `_isRelationPosition`. */
const RELATION_KEYWORDS = new Set(["FROM", "JOIN"]);

/** Clause-opening keywords that `_isCommaJoinPosition` searches back for. */
const CLAUSE_KEYWORDS = new Set([
  "FROM",
  "GROUP",
  "HAVING",
  "JOIN",
  "ON",
  "ORDER",
  "SELECT",
  "USING",
  "WHERE",
]);

/**
 * True when the token at `index` continues a dotted chain rather than
 * starting one. Lets `collectMultiDatasetColumns` read only a chain's head,
 * so the `"id"` in `"A"."id"` is not read again as a bare name.
 */
function _isChainContinuation(options: Readonly<TokenAtIndex>): boolean {
  const { tokens, index } = options;
  // This is the same test `getIdentifierParts` uses to extend a chain: a `.`
  // after an identifier.
  return (
    isSymbolToken({ token: tokens[index - 1], value: "." }) &&
    tokens[index - 2]?.kind === "identifier"
  );
}

/** True when the identifier at `index` follows a comma in a `FROM` list. */
function _isCommaJoinPosition(options: Readonly<TokenAtIndex>): boolean {
  const { tokens, index } = options;
  // The comma joins relations only when the nearest clause keyword before
  // it, at the same parenthesis depth, is `FROM`.
  const parenthesisDepths = getParenthesisDepths(tokens);
  const clauseIndex = tokens
    .slice(0, index)
    .findLastIndex((token, tokenIndex) => {
      return (
        parenthesisDepths[tokenIndex] === parenthesisDepths[index] &&
        isKeywordToken({ token, keywords: CLAUSE_KEYWORDS })
      );
    });
  return isKeywordToken({ token: tokens[clauseIndex], keywords: "FROM" });
}

/** True when the identifier at `index` sits where a relation is named. */
function _isRelationPosition(options: Readonly<TokenAtIndex>): boolean {
  const { tokens, index } = options;
  // A relation is named right after `FROM` or `JOIN`, or after a comma in a
  // `FROM` list (a comma join). Anywhere else a bare dataset id is a
  // whole-row expression. Unsure cases answer false, which widens.
  const previousToken = tokens[index - 1];
  return (
    isKeywordToken({ token: previousToken, keywords: RELATION_KEYWORDS }) ||
    (isSymbolToken({ token: previousToken, value: "," }) &&
      _isCommaJoinPosition({ tokens, index }))
  );
}

/** Folds ASCII uppercase letters to lowercase. */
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

/** What a chain of two or more parts, such as `"A"."id"`, contributes. */
function _getQualifiedAttribution(
  options: Readonly<{
    parts: readonly string[];
    sqlDatasetIds: readonly string[];
  }>,
): ChainAttribution {
  const { parts, sqlDatasetIds } = options;
  const [headName, columnName] = parts;
  const matchedDatasetId =
    headName === undefined
      ? undefined
      : _findSqlDatasetId({ name: headName, sqlDatasetIds });
  // Only a two-part dataset-qualified name pins a column to one dataset. A
  // third part is a struct field or method call on that column, which makes
  // the last part no column at all. A table alias, a CTE or subquery name,
  // or a struct column could stand for any dataset.
  return parts.length === 2 &&
    matchedDatasetId !== undefined &&
    columnName !== undefined
    ? { columnName, datasetId: matchedDatasetId }
    : "ambiguous";
}

/** What a single-part chain, a bare name such as `"status"`, contributes. */
function _getBareNameAttribution(
  options: Readonly<ChainContext & { headName: string }>,
): ChainAttribution {
  const { aliasScope, headName, index, sqlDatasetIds, tokens } = options;
  if (_findSqlDatasetId({ name: headName, sqlDatasetIds }) !== undefined) {
    // A bare dataset id outside a relation position is the whole row, which
    // reads every column.
    return _isRelationPosition({ tokens, index }) ? "none" : "ambiguous";
  }
  // A bare name could be a column of any dataset. The one exception is a
  // select-list alias read from `ORDER BY` on, which names no column at all.
  const aliasColumns = aliasScope.aliasNames.has(_foldAsciiLower(headName))
    ? getColumnSetFromAliasReference({
        ...aliasScope,
        columnName: headName,
        index,
      })
    : [headName];
  return aliasColumns === "all" || aliasColumns.length > 0
    ? "ambiguous"
    : "none";
}

/** What the identifier chain that starts at `index` contributes. */
function _getChainAttribution(
  options: Readonly<ChainContext>,
): ChainAttribution {
  const { index, sqlDatasetIds, tokens } = options;
  const parts = getIdentifierParts({ startIndex: index, tokens })?.parts ?? [];
  const [headName] = parts;
  // A concept view's table name is the table, not a column, and the view's
  // columns come from its concept plan rather than from the SQL.
  return headName === undefined ||
    getRelationRefFromTableName(headName)?.kind === "concept"
    ? "none"
    : parts.length >= 2
      ? _getQualifiedAttribution({ parts, sqlDatasetIds })
      : _getBareNameAttribution({ ...options, headName });
}

/**
 * The columns a statement naming two or more datasets reads from each, or
 * `"ambiguous"` when any name in it cannot be pinned to exactly one dataset.
 * Called by `getNeededColumnsFromQuery`, which fails every dataset in the
 * statement wide to `"all"` on `"ambiguous"`.
 */
export function collectMultiDatasetColumns(
  options: Readonly<{
    tokens: readonly SqlToken[];
    sqlDatasetIds: readonly string[];
  }>,
): ColumnSetByDatasetId | "ambiguous" {
  const { tokens, sqlDatasetIds } = options;
  const aliasScope = {
    aliasNames: getAliasNamesFromTokens(tokens),
    aliasScopeIndex: getAliasScopeIndexFromTokens(tokens),
    orderByIndex: getTopLevelKeywordIndexFromTokens({
      tokens,
      keyword: "ORDER",
    }),
  };
  const attributions = tokens.flatMap((_token, index) => {
    return _isChainContinuation({ tokens, index }) ||
      shouldSkipIdentifier({ tokens, index })
      ? []
      : [_getChainAttribution({ aliasScope, index, sqlDatasetIds, tokens })];
  });
  if (attributions.includes("ambiguous")) {
    return "ambiguous";
  }
  return attributions.reduce<ColumnSetByDatasetId>(
    (columnsByDatasetId, attribution) => {
      if (typeof attribution === "string") {
        return columnsByDatasetId;
      }
      const priorColumnSet = columnsByDatasetId[attribution.datasetId] ?? [];
      columnsByDatasetId[attribution.datasetId] = unionColumnSets(
        priorColumnSet,
        [attribution.columnName],
      );
      return columnsByDatasetId;
    },
    {},
  );
}

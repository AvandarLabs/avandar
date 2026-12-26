import { Parser } from "node-sql-parser";
import { uuid } from "$/lib/uuid.ts";
import { columnRefName } from "$/models/queries/StructuredQuery/sqlToStructuredQuery/sqlAstReaders.ts";
import type { QueryFilterCombinator } from "$/models/queries/StructuredQuery/QueryFilter.types.ts";
import type {
  NestedSubquerySource,
  QueryJoin,
  QueryJoinKind,
  QueryJoinOnEquality,
} from "$/models/queries/StructuredQuery/QueryJoin.types.ts";
import type { SqlFailedMappingReason } from "$/models/queries/StructuredQuery/sqlToStructuredQuery/SqlFailedMappingReason.types.ts";
import type { DatasetWithColumns } from "$/models/queries/StructuredQuery/sqlToStructuredQuery/sqlToStructuredQuery.types.ts";

/** Public type for from resolution. */
export type FromResolution = {
  base?: DatasetWithColumns;
  baseAlias?: string;
  nestedSubquery?: NestedSubquerySource;
  joins: QueryJoin[];
};

type ParsedFromItem = {
  joinKeyword: string | undefined;
  tableName: string | undefined;
  alias: string | undefined;
  subqueryExpr: unknown;
  onNode: unknown;
};

/**
 * Finds the dataset a FROM-list table name refers to, by dataset ID or
 * case-insensitive dataset name, or `undefined` when none matches.
 */
function _getDatasetFromTableName({
  tableName,
  datasets,
}: {
  tableName: string;
  datasets: readonly DatasetWithColumns[];
}): DatasetWithColumns | undefined {
  return datasets.find((datasetEntry) => {
    return (
      datasetEntry.dataset.id === tableName ||
      datasetEntry.dataset.name === tableName ||
      datasetEntry.dataset.name.toLowerCase() === tableName.toLowerCase()
    );
  });
}

function _joinKindFromKeyword(keyword: string): QueryJoinKind {
  const lower = keyword.toLowerCase();
  if (lower.includes("left")) {
    return "left";
  }
  if (lower.includes("right")) {
    return "right";
  }
  if (lower.includes("full")) {
    return "full";
  }
  if (lower.includes("cross")) {
    return "cross";
  }
  return "inner";
}

function _parseJoinEquality({
  obj,
  unmappedReasons,
}: {
  obj: Record<string, unknown>;
  unmappedReasons: SqlFailedMappingReason[];
}):
  | { predicates: QueryJoinOnEquality[]; combinator: QueryFilterCombinator }
  | undefined {
  const leftCol = columnRefName(obj.left);
  const rightCol = columnRefName(obj.right);
  const leftTable = (obj.left as { table?: string | null } | null)?.table;
  const rightTable = (obj.right as { table?: string | null } | null)?.table;
  if (!leftCol || !rightCol) {
    unmappedReasons.push({ code: "joinNonColumnReference" });
    return undefined;
  }
  return {
    predicates: [
      {
        type: "equality",
        leftColumn: leftCol,
        rightColumn: rightCol,
        ...(leftTable ? { leftTable } : {}),
        ...(rightTable ? { rightTable } : {}),
      },
    ],
    combinator: "AND",
  };
}

function _parseJoinOn({
  onNode,
  unmappedReasons,
}: {
  onNode: unknown;
  unmappedReasons: SqlFailedMappingReason[];
}):
  | { predicates: QueryJoinOnEquality[]; combinator: QueryFilterCombinator }
  | undefined {
  if (onNode === null || typeof onNode !== "object") {
    return undefined;
  }
  const obj = onNode as Record<string, unknown>;
  if (obj.type !== "binary_expr") {
    return undefined;
  }
  const operator = String(obj.operator ?? "").toUpperCase();
  if (operator === "AND" || operator === "OR") {
    const left = _parseJoinOn({ onNode: obj.left, unmappedReasons });
    const right = _parseJoinOn({ onNode: obj.right, unmappedReasons });
    if (!left || !right) {
      return undefined;
    }
    return {
      predicates: [...left.predicates, ...right.predicates],
      combinator: operator,
    };
  }
  if (operator !== "=") {
    unmappedReasons.push({ code: "joinNonEqualityOperator", operator });
    return undefined;
  }
  return _parseJoinEquality({ obj, unmappedReasons });
}

function _stringifyNodeSqlParserSelect(node: unknown): string {
  // We embed the original SQL as-is when available. If not, fall back to
  // node-sql-parser's `sqlify`. This is best-effort; if it fails we return
  // an empty string and the caller surfaces a warning.
  try {
    const parser = new Parser();
    return parser.sqlify(node as Parameters<Parser["sqlify"]>[0]);
  } catch {
    return "";
  }
}

function _readFromItem(rawItem: unknown): ParsedFromItem {
  const item = rawItem as Record<string, unknown>;
  const joinKeyword =
    typeof item.join === "string" && item.join.length > 0
      ? item.join
      : undefined;
  const tableName = typeof item.table === "string" ? item.table : undefined;
  const alias = typeof item.as === "string" ? item.as : undefined;
  const subqueryExpr =
    item.expr &&
    typeof item.expr === "object" &&
    "ast" in (item.expr as Record<string, unknown>)
      ? (item.expr as { ast: unknown }).ast
      : undefined;
  return { joinKeyword, tableName, alias, subqueryExpr, onNode: item.on };
}

function _resolveBaseFromItem({
  item,
  datasets,
  unmappedReasons,
}: {
  item: ParsedFromItem;
  datasets: readonly DatasetWithColumns[];
  unmappedReasons: SqlFailedMappingReason[];
}): {
  base?: DatasetWithColumns;
  baseAlias?: string;
  nestedSubquery?: NestedSubquerySource;
} {
  if (item.subqueryExpr) {
    const sql = _stringifyNodeSqlParserSelect(item.subqueryExpr);
    const nestedSubquery: NestedSubquerySource = {
      type: "subquery",
      id: uuid(),
      sql,
      alias: item.alias ?? "subq",
    };
    if (!sql) {
      nestedSubquery.parseFailed = true;
      unmappedReasons.push({ code: "fromNestedSubqueryUnserializable" });
    }
    return { nestedSubquery };
  }
  if (item.tableName) {
    const base = _getDatasetFromTableName({
      tableName: item.tableName,
      datasets,
    });
    if (!base) {
      unmappedReasons.push({
        code: "fromUnknownDataset",
        tableName: item.tableName,
      });
    }
    return { base, baseAlias: item.alias };
  }
  unmappedReasons.push({ code: "fromNotPlainTable" });
  return {};
}

function _buildJoinTarget({
  item,
  index,
  unmappedReasons,
}: {
  item: ParsedFromItem;
  index: number;
  unmappedReasons: SqlFailedMappingReason[];
}): QueryJoin["target"] | undefined {
  if (item.subqueryExpr) {
    const sql = _stringifyNodeSqlParserSelect(item.subqueryExpr);
    if (!sql) {
      unmappedReasons.push({ code: "joinSubqueryUnserializable", index });
    }
    return {
      type: "subquery",
      subqueryId: sql || `/* unmapped subquery ${index} */`,
      alias: item.alias ?? `j${index}`,
    };
  }
  if (!item.tableName) {
    unmappedReasons.push({ code: "joinNotPlainTable", index });
    return undefined;
  }
  return {
    type: "table",
    tableName: item.tableName,
    ...(item.alias ? { alias: item.alias } : {}),
  };
}

function _parseJoinFromItem({
  item,
  index,
  unmappedReasons,
}: {
  item: ParsedFromItem;
  index: number;
  unmappedReasons: SqlFailedMappingReason[];
}): QueryJoin | undefined {
  if (!item.joinKeyword) {
    unmappedReasons.push({ code: "fromCommaJoin" });
    return undefined;
  }
  const onParsed = _parseJoinOn({ onNode: item.onNode, unmappedReasons });
  const kind = _joinKindFromKeyword(item.joinKeyword);
  const target = _buildJoinTarget({ item, index, unmappedReasons });
  if (!target) {
    return undefined;
  }
  return {
    id: uuid(),
    kind,
    target,
    on: onParsed ? onParsed.predicates : [],
    combinator: onParsed?.combinator ?? "AND",
  };
}

/**
 * Reads the FROM list of parsed SQL into a `FromResolution`: the base dataset
 * or nested subquery, plus any JOINs. Adds to `unmappedReasons` for each part
 * it cannot represent, and returns `undefined` when it finds no base.
 *
 * Use it when turning parsed SQL into a structured query, for example so the
 * manual query form can show SQL that was written by hand.
 */
export function parseFromClause(
  fromList: unknown,
  datasets: readonly DatasetWithColumns[],
  unmappedReasons: SqlFailedMappingReason[],
): FromResolution | undefined {
  if (!Array.isArray(fromList) || fromList.length === 0) {
    unmappedReasons.push({ code: "fromNoBaseTable" });
    return undefined;
  }

  const parsedItems = fromList.map(_readFromItem);
  const { base, baseAlias, nestedSubquery } = _resolveBaseFromItem({
    item: parsedItems[0]!,
    datasets,
    unmappedReasons,
  });
  const joins = parsedItems
    .slice(1)
    .map((item, offset) => {
      return _parseJoinFromItem({
        item,
        index: offset + 1,
        unmappedReasons,
      });
    })
    .filter((join): join is QueryJoin => {
      return join !== undefined;
    });

  if (!base && !nestedSubquery) {
    return undefined;
  }
  return { base, baseAlias, nestedSubquery, joins };
}

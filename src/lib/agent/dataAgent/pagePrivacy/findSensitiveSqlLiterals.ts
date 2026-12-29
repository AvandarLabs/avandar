import { Parser } from "node-sql-parser";
import { SqlLiterals } from "$/agent/pageContext/SqlLiterals";
import {
  COLUMN_PICKING_FUNCTIONS,
  COMPARISON_OPERATORS,
  getAstNodes,
  getColumnName,
  getDirectLiteralKeys,
  getFunctionName,
  getLiteralKeys,
  hasRoundedNumber,
  isAstNode,
  isExpressionNode,
  VALUE_KEEPING_FUNCTIONS,
} from "@/lib/agent/dataAgent/pagePrivacy/sqlAstHelpers";
import type { AstNode } from "@/lib/agent/dataAgent/pagePrivacy/sqlAstHelpers";

/** How SQL text decides what counts as personal. */
export type SqlLiteralDetectors = Readonly<{
  /** True when values compared with this column are personal. */
  isSensitiveColumn: (columnName: string) => boolean;
  /** True when a string literal's value looks personal on its own. */
  isSensitiveValue: (value: string) => boolean;
  /**
   * The page's dataset column names, lowercased. When given, a column
   * reference that is none of them (a CTE, subquery, or VALUES alias) counts
   * as personal, since it may stand for a personal column.
   */
  knownColumnNames?: ReadonlySet<string>;
}>;

/**
 * Why a literal is hidden. `compared`: a direct operand of a comparison
 * whose other side reads a personal column, or a value that looks personal
 * on its own; such a value may name a person anywhere on the page.
 * `swept`: any other literal in an expression that reads a personal column,
 * such as `'month'` in `date_trunc('month', "dob")`.
 */
export type SensitiveLiteralReason = "compared" | "swept";

/**
 * What to hide in one SQL statement. `read`: the keys
 * (`SqlLiterals.getKey`) of the literals to hide, with why. `unread`: the
 * SQL could not be parsed, so every literal is hidden, except numbers of 99
 * or less when `keepsSmallNumbers` (no identifier names a personal column).
 */
export type SensitiveSqlLiterals =
  | Readonly<{
      kind: "read";
      reasons: ReadonlyMap<string, SensitiveLiteralReason>;
    }>
  | Readonly<{ kind: "unread"; keepsSmallNumbers: boolean }>;

/** The parser dialect the app uses for DuckDB SQL. */
const SQL_PARSER_DATABASE = "postgresql";

/** True when a node reads, or may read, a personal column. */
function _isPersonalReference({
  node,
  detectors,
}: {
  node: AstNode;
  detectors: SqlLiteralDetectors;
}): boolean {
  if (node.type === "function") {
    return COLUMN_PICKING_FUNCTIONS.has(getFunctionName(node) ?? "");
  }
  if (node.type !== "column_ref") {
    return false;
  }
  const name = getColumnName(node);
  if (name === undefined || name === "*") {
    return false;
  }
  const { knownColumnNames } = detectors;
  return (
    detectors.isSensitiveColumn(name) ||
    (knownColumnNames !== undefined &&
      !knownColumnNames.has(name.toLowerCase()))
  );
}

function _readsPersonalColumn({
  subtree,
  detectors,
}: {
  subtree: unknown;
  detectors: SqlLiteralDetectors;
}): boolean {
  return getAstNodes(subtree).some((child) => {
    return _isPersonalReference({ node: child, detectors });
  });
}

/**
 * True when a comparison side is a personal column's value itself: the
 * column, or the column passed through functions that keep its value
 * (case, spacing, joining). `year("dob")` is not: a year names no one.
 */
function _isPersonalValueSide({
  side,
  detectors,
}: {
  side: unknown;
  detectors: SqlLiteralDetectors;
}): boolean {
  if (!isAstNode(side)) {
    return false;
  }
  if (side.type === "column_ref" || side.type === "function") {
    if (_isPersonalReference({ node: side, detectors })) {
      return true;
    }
  }
  const isValueKeeping =
    side.type === "cast" ||
    (side.type === "binary_expr" && side.operator === "||") ||
    (side.type === "function" &&
      VALUE_KEEPING_FUNCTIONS.has(getFunctionName(side) ?? ""));
  return (
    isValueKeeping &&
    [side.expr, side.left, side.right, side.args]
      .flatMap((child) => {
        return isAstNode(child) && child.type === "expr_list"
          ? (child.value as unknown[])
          : [child];
      })
      .some((child) => {
        return _isPersonalValueSide({ side: child, detectors });
      })
  );
}

/**
 * The literals a node tests a personal column's value against directly:
 * the other side of a comparison, or the WHEN values of a simple CASE.
 */
function _getComparedKeys({
  node,
  detectors,
}: {
  node: AstNode;
  detectors: SqlLiteralDetectors;
}): string[] {
  if (
    node.type === "binary_expr" &&
    COMPARISON_OPERATORS.has(String(node.operator).toUpperCase())
  ) {
    return [
      ...(_isPersonalValueSide({ side: node.left, detectors })
        ? getDirectLiteralKeys(node.right)
        : []),
      ...(_isPersonalValueSide({ side: node.right, detectors })
        ? getDirectLiteralKeys(node.left)
        : []),
    ];
  }
  if (
    node.type === "case" &&
    _isPersonalValueSide({ side: node.expr, detectors })
  ) {
    const whens = Array.isArray(node.args) ? node.args : [];
    return whens.flatMap((when) => {
      return isAstNode(when) ? getDirectLiteralKeys(when.cond) : [];
    });
  }
  return [];
}

/**
 * The literals that go with a personal column, and why: those tested
 * against it directly are `compared`; every other literal inside any
 * expression that reads one (directly or through a function or alias), and
 * every literal in a VALUES list (whose columns are aliases), is `swept`.
 */
function _getPersonalLiteralReasons({
  ast,
  detectors,
}: {
  ast: unknown;
  detectors: SqlLiteralDetectors;
}): Map<string, SensitiveLiteralReason> {
  const reasons = new Map<string, SensitiveLiteralReason>();
  getAstNodes(ast).forEach((node) => {
    const isSwept =
      node.type === "values" ||
      (isExpressionNode(node) &&
        _readsPersonalColumn({ subtree: node, detectors }));
    if (!isSwept) {
      return;
    }
    getLiteralKeys(node).forEach((key) => {
      reasons.set(key, reasons.get(key) ?? "swept");
    });
    _getComparedKeys({ node, detectors }).forEach((key) => {
      reasons.set(key, "compared");
    });
  });
  return reasons;
}

/** The most alias-of-alias steps followed, such as a CTE over a CTE. */
const MAX_ALIAS_DEPTH = 4;

/**
 * Detectors that also treat each alias of a personal column as personal,
 * so `"patient_name" AS "state"` makes a later `"state"` personal even
 * though a dataset has a `state` column.
 */
function _withPersonalAliases({
  ast,
  detectors,
}: {
  ast: unknown;
  detectors: SqlLiteralDetectors;
}): SqlLiteralDetectors {
  const aliasNodes = getAstNodes(ast).filter((node) => {
    return typeof node.as === "string" && node.expr !== undefined;
  });
  const aliases = new Set<string>();
  const withAliases: SqlLiteralDetectors = {
    ...detectors,
    isSensitiveColumn: (columnName) => {
      return (
        aliases.has(columnName.toLowerCase()) ||
        detectors.isSensitiveColumn(columnName)
      );
    },
  };
  Array.from({ length: MAX_ALIAS_DEPTH }).forEach(() => {
    aliasNodes.forEach((node) => {
      if (
        _readsPersonalColumn({ subtree: node.expr, detectors: withAliases })
      ) {
        aliases.add(String(node.as).toLowerCase());
      }
    });
  });
  return withAliases;
}

/** The unread result for SQL that cannot be parsed. */
function _unread({
  sql,
  detectors,
}: {
  sql: string;
  detectors: SqlLiteralDetectors;
}): SensitiveSqlLiterals {
  const hasPersonalColumn = SqlLiterals.listIdentifiers(sql).some(
    detectors.isSensitiveColumn,
  );
  return { kind: "unread", keepsSmallNumbers: !hasPersonalColumn };
}

/**
 * The literals in a SQL statement that must not reach a hosted model:
 * strings and numbers in any expression that reads a personal column (a
 * comparison, function, CASE, BETWEEN, and so on, on either side), every
 * literal in a VALUES list, and strings whose value looks personal anywhere.
 * SQL the parser cannot read, that uses `E''` or dollar-quoted strings, or
 * whose numbers the parser rounded, is `unread`, so a caller hides every
 * literal instead of guessing.
 *
 * Use it before page SQL leaves the device, for example to swap a chart's
 * `"patient_name" = 'Jane Doe'` filter for a placeholder.
 */
export function findSensitiveSqlLiterals(
  sql: string,
  detectors: SqlLiteralDetectors,
): SensitiveSqlLiterals {
  if (sql.trim() === "") {
    return { kind: "read", reasons: new Map() };
  }
  const literals = SqlLiterals.list(sql);
  if (
    literals.some((literal) => {
      return literal.kind === "escapeString" || literal.kind === "dollarString";
    })
  ) {
    return _unread({ sql, detectors });
  }
  let ast: unknown;
  try {
    ast = new Parser().astify(sql, { database: SQL_PARSER_DATABASE });
  } catch {
    return _unread({ sql, detectors });
  }
  if (hasRoundedNumber(ast)) {
    return _unread({ sql, detectors });
  }
  const reasons = _getPersonalLiteralReasons({
    ast,
    detectors: _withPersonalAliases({ ast, detectors }),
  });
  literals.forEach((literal) => {
    if (
      literal.kind === "string" &&
      detectors.isSensitiveValue(literal.value)
    ) {
      reasons.set(SqlLiterals.getKey(literal), "compared");
    }
  });
  return { kind: "read", reasons };
}

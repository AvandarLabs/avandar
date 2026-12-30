import { isDefined, makeBucketMap } from "@avandar/utils";
import {
  getColumnAliases,
  reusesChangedColumn,
} from "@/lib/agent/dataAgent/columnLabels/getCountedLabels/columnAliases";
import { evaluateLabelCondition } from "@/lib/agent/dataAgent/columnLabels/getCountedLabels/evaluateLabelCondition";
import { findCountSites } from "@/lib/agent/dataAgent/columnLabels/getCountedLabels/findCountSites";
import { parseReadableSql } from "@/lib/agent/dataAgent/columnLabels/getCountedLabels/parseReadableSql";
import {
  getAstNodes,
  getColumnName,
  isAstNode,
} from "@/lib/agent/dataAgent/pagePrivacy/sqlAstHelpers";
import type {
  ColumnLabelList,
  SharedLabelList,
} from "@/lib/agent/dataAgent/columnLabels/ColumnLabelList";
import type { AstNode } from "@/lib/agent/dataAgent/pagePrivacy/sqlAstHelpers";

/** A set of labels that some rows of a query are narrowed to. */
type LabelGroup = readonly string[];

/** A shared column a query narrows, and the labels it counts. */
export type CountedColumn = {
  columnName: string;
  /**
   * The labels of each group the query counts. Most queries have one. A
   * query that counts pending and closed rows side by side has two.
   */
  groups: readonly LabelGroup[];
};

/**
 * Which shared labels a query counts. `unclear`: the query uses a shared
 * column in a way the app cannot read, so its columns are named instead.
 */
export type CountedLabels =
  | { kind: "read"; columns: readonly CountedColumn[] }
  | { kind: "unclear"; columnNames: readonly string[] };

/** A named subquery, and the ones written before it, which it may read. */
type NamedQuery = { query: AstNode; earlier: NamedQueries };
type NamedQueries = ReadonlyMap<string, NamedQuery>;

/** What reading a query needs to know about one shared column. */
type UsedList = ColumnLabelList & { tableNames: readonly string[] };

type ColumnScope = {
  labels: readonly string[];
  columnNames: ReadonlySet<string>;
  namedQueries: NamedQueries;
};

function _toArray(value: unknown): readonly unknown[] {
  return Array.isArray(value) ? value : value ? [value] : [];
}

/** The query a node holds, such as a subquery in FROM. */
function _getHeldQuery(node: unknown): AstNode | undefined {
  if (!isAstNode(node)) {
    return undefined;
  }
  return node.type === "select" ? node : _getHeldQuery(node.ast ?? node.expr);
}

/** The outermost queries nested in an expression. */
function _findNestedQueries(value: unknown): AstNode[] {
  if (Array.isArray(value)) {
    return value.flatMap(_findNestedQueries);
  }
  if (!isAstNode(value)) {
    return [];
  }
  return value.type === "select"
    ? [value]
    : Object.values(value).flatMap(_findNestedQueries);
}

function _addNamedQueries({
  statement,
  outer,
}: {
  statement: AstNode;
  outer: NamedQueries;
}): NamedQueries {
  return _toArray(statement.with)
    .filter(isAstNode)
    .reduce<NamedQueries>((earlier, entry) => {
      const name = isAstNode(entry.name) ? entry.name.value : entry.name;
      const query = _getHeldQuery(entry.stmt);
      if (query === undefined || entry.columns) {
        throw new Error("A named subquery could not be read.");
      }
      return new Map(earlier).set(String(name).toLowerCase(), {
        query,
        earlier,
      });
    }, outer);
}

/** The rows one FROM entry brings: a subquery's, or a table's, unnarrowed. */
function _getSourceGroups({
  source,
  scope,
}: {
  source: AstNode;
  scope: ColumnScope;
}): LabelGroup[] {
  const subquery = source.expr ? _getHeldQuery(source.expr) : undefined;
  if (subquery) {
    return _getQueryGroups({ query: subquery, scope });
  }
  const named = scope.namedQueries.get(String(source.table).toLowerCase());
  return named
    ? _getQueryGroups({
        query: named.query,
        scope: { ...scope, namedQueries: named.earlier },
      })
    : [scope.labels];
}

/** The parts of a condition joined by AND. */
function _splitConditions(condition: unknown): unknown[] {
  return isAstNode(condition) && condition.operator === "AND"
    ? [condition.left, condition.right].flatMap(_splitConditions)
    : [condition].filter(isDefined);
}

function _hasAggregate(value: unknown): boolean {
  return getAstNodes(value).some((node) => {
    return node.type === "aggr_func" || node.type === "window_func";
  });
}

/** The HAVING parts that compare a count, or the ones that filter rows. */
function _getHavingParts({
  select,
  hasAggregate,
}: {
  select: AstNode;
  hasAggregate: boolean;
}): unknown[] {
  return _splitConditions(select.having).filter((part) => {
    return _hasAggregate(part) === hasAggregate;
  });
}

/** The labels each source brings that pass the SELECT's conditions. */
function _getRowGroups({
  select,
  scope,
}: {
  select: AstNode;
  scope: ColumnScope;
}): LabelGroup[] {
  const { columnNames } = scope;
  const sources = _toArray(select.from).filter(isAstNode);
  const conditions = [
    select.where,
    ...sources.map((source) => {
      return source.on;
    }),
    ..._getHavingParts({ select, hasAggregate: false }),
  ].filter(isDefined);
  const sourceGroups =
    sources.length === 0
      ? [scope.labels]
      : sources.flatMap((source) => {
          return _getSourceGroups({ source, scope });
        });
  return sourceGroups.map((labels) => {
    return labels.filter((label) => {
      return conditions.every((condition) => {
        const verdict = evaluateLabelCondition(condition, {
          columnNames,
          label,
        });
        return verdict !== "dropped";
      });
    });
  });
}

/** The parts of a SELECT where a CASE or a FILTER may count some rows. */
function _getCountingParts(select: AstNode): unknown[] {
  return [
    select.columns,
    select.groupby,
    // A HAVING on an aggregate compares counts, so only its sides count.
    ..._getHavingParts({ select, hasAggregate: true }).flatMap((part) => {
      return isAstNode(part) ? [part.left, part.right] : [];
    }),
    // An ORDER BY outside an aggregate only sorts what is shown.
    ...getAstNodes(select.orderby).filter((node) => {
      return node.type === "aggr_func" || node.type === "function";
    }),
  ];
}

/** The groups one SELECT counts, from the rows its sources bring. */
function _getSelectGroups({
  select,
  scope,
}: {
  select: AstNode;
  scope: ColumnScope;
}): LabelGroup[] {
  const rowGroups = _getRowGroups({ select, scope });
  const siteGroups = findCountSites(
    _getCountingParts(select),
    scope.columnNames,
  ).flatMap((mayCount) => {
    return rowGroups.map((labels) => {
      return labels.filter(mayCount);
    });
  });
  const nestedGroups = _findNestedQueries([
    select.columns,
    select.where,
    select.having,
    select.orderby,
  ]).flatMap((query) => {
    return _getQueryGroups({ query, scope });
  });
  return [...rowGroups, ...siteGroups, ...nestedGroups];
}

/** The groups a query counts, over every SELECT its UNIONs join. */
function _getQueryGroups({
  query,
  scope,
}: {
  query: AstNode;
  scope: ColumnScope;
}): LabelGroup[] {
  const namedQueries = _addNamedQueries({
    statement: query,
    outer: scope.namedQueries,
  });
  const ownGroups = _getSelectGroups({
    select: query,
    scope: { ...scope, namedQueries },
  });
  const unionedQuery = isAstNode(query._next) ? query._next : undefined;
  return unionedQuery
    ? [
        ...ownGroups,
        ..._getQueryGroups({
          query: unionedQuery,
          scope: { ...scope, namedQueries },
        }),
      ]
    : ownGroups;
}

function _dedupeGroups(groups: readonly LabelGroup[]): LabelGroup[] {
  return [
    ...new Map(
      groups.map((labels) => {
        return [JSON.stringify(labels), labels] as const;
      }),
    ).values(),
  ];
}

/** Nodes in a SELECT expression, excluding separately scoped queries. */
function _getLocalNodes(value: unknown): AstNode[] {
  if (Array.isArray(value)) {
    return value.flatMap(_getLocalNodes);
  }
  if (!isAstNode(value) || value.type === "select") {
    return [];
  }
  return [value, ...Object.values(value).flatMap(_getLocalNodes)];
}

/** Protects label matching from references to unrelated or ambiguous sources. */
function _resolveSourceReferences(statement: AstNode, list: UsedList): void {
  const names = getColumnAliases({
    statement,
    names: new Set([list.columnName.toLowerCase()]),
  });
  const selects = getAstNodes(statement).filter((node) => {
    return node.type === "select";
  });
  const namedQueries = new Set(
    selects.flatMap((select) => {
      return _toArray(select.with).filter(isAstNode).flatMap((entry) => {
        const name = isAstNode(entry.name) ? entry.name.value : entry.name;
        return typeof name === "string" ? [name.toLowerCase()] : [];
      });
    }),
  );
  selects.forEach((select) => {
    const sources = _toArray(select.from).filter(isAstNode);
    if (sources.length === 0) {
      return;
    }
    const localNodes = _getLocalNodes(
      Object.entries(select)
        .filter(([key]) => key !== "with" && key !== "_next")
        .map(([, value]) => value),
    );
    const references = localNodes.filter((node) => {
      return (
        node.type === "column_ref" &&
        names.has((getColumnName(node) ?? "").toLowerCase())
      );
    });
    if (references.length === 0) {
      return;
    }
    if (sources.length === 1) {
      const source = sources[0]!;
      if (typeof source.table !== "string") {
        return;
      }
      const tableName = source.table.toLowerCase();
      if (list.tableNames.includes(tableName) || namedQueries.has(tableName)) {
        return;
      }
      const sourceName = String(source.as ?? source.table).toLowerCase();
      references.forEach((reference) => {
        const qualifier =
          typeof reference.table === "string" ? reference.table.toLowerCase() : "";
        if (qualifier !== sourceName) {
          throw new Error("The nested column's source is unclear.");
        }
        reference.column = null;
      });
      return;
    }
    const sharedSources = sources.filter((source) => {
      return list.tableNames.includes(String(source.table).toLowerCase());
    });
    if (
      sharedSources.length !== 1 ||
      sources.some((source) => typeof source.table !== "string")
    ) {
      throw new Error("The joined column's source is unclear.");
    }
    const sourceNames = sources.map((source) => {
      return String(source.as ?? source.table).toLowerCase();
    });
    if (new Set(sourceNames).size !== sources.length) {
      throw new Error("The joined column's source is unclear.");
    }
    const sharedSource = sharedSources[0]!;
    const sharedName = String(sharedSource.as ?? sharedSource.table).toLowerCase();
    const hasOuterCondition = sources.some((source) => {
      const join = String(source.join ?? "").toUpperCase();
      return (
        /LEFT|RIGHT|FULL/.test(join) &&
        _getLocalNodes(source.on).some((node) => references.includes(node))
      );
    });
    if (hasOuterCondition) {
      throw new Error("An outer join condition may preserve rows.");
    }
    references.forEach((reference) => {
      const qualifier =
        typeof reference.table === "string" ? reference.table.toLowerCase() : "";
      if (!sourceNames.includes(qualifier)) {
        throw new Error("The joined column's source is unclear.");
      }
      if (qualifier !== sharedName) {
        // This copy is only read. Hide the other table's column from
        // label matching while leaving the condition unknown.
        reference.column = null;
      }
    });
  });
}

/** The groups of one column's labels that a parsed query counts. */
function _getColumnGroups({
  statement,
  list,
}: {
  statement: AstNode;
  list: UsedList;
}): LabelGroup[] {
  const scopedStatement = structuredClone(statement);
  _resolveSourceReferences(scopedStatement, list);
  const columnNames = getColumnAliases({
    statement: scopedStatement,
    names: new Set([list.columnName.toLowerCase()]),
  });
  if (reusesChangedColumn({ statement: scopedStatement, columnNames })) {
    throw new Error("A changed form of the column is used again.");
  }
  const groups = _getQueryGroups({
    query: scopedStatement,
    scope: {
      labels: list.labels,
      columnNames,
      namedQueries: new Map(),
    },
  });
  return _dedupeGroups(groups).filter((labels) => {
    return labels.length > 0 && labels.length < list.labels.length;
  });
}

/** The shared lists SQL may use, grouped by column, for label analysis. */
export function getUsedLabelLists({
  sql,
  lists,
}: {
  sql: string;
  lists: readonly SharedLabelList[];
}): UsedList[] {
  const lowerSql = sql.toLowerCase();
  const usedLists = lists.filter((list) => {
    return (
      sql.includes(list.tableName) &&
      lowerSql.includes(list.columnName.toLowerCase())
    );
  });
  const listsByName = makeBucketMap(usedLists, {
    keyFn: (list) => {
      return list.columnName.toLowerCase();
    },
  });
  return [...listsByName.values()].map((sameName) => {
    return {
      columnName: sameName[0]!.columnName,
      tableNames: sameName.map((list) => {
        return list.tableName.toLowerCase();
      }),
      labels: [
        ...new Set(
          sameName.flatMap((list) => {
            return list.labels;
          }),
        ),
      ],
    };
  });
}

/**
 * Works out which shared labels a query counts, so the answer can say so
 * even when the model does not. For each label it reads the conditions in
 * WHERE, HAVING, joins, CASE, FILTER, and nested queries, taking conditions
 * on other columns as possibly true. A label is counted unless the query
 * certainly leaves it out. Columns the query does not narrow are left out.
 *
 * Give it the SQL that is about to run, for example from `run_query` or a
 * dashboard chart, and the labels the model was sent in this conversation.
 */
export function getCountedLabels(
  options: Readonly<{ sql: string; lists: readonly SharedLabelList[] }>,
): CountedLabels {
  const usedLists = getUsedLabelLists({ sql: options.sql, lists: options.lists });
  if (usedLists.length === 0) {
    return { kind: "read", columns: [] };
  }
  try {
    const statement = parseReadableSql(options.sql);
    const columns = usedLists.flatMap((list) => {
      const groups = _getColumnGroups({ statement, list });
      return groups.length === 0
        ? []
        : [{ columnName: list.columnName, groups }];
    });
    return { kind: "read", columns };
  } catch {
    return {
      kind: "unclear",
      columnNames: usedLists.map((list) => {
        return list.columnName;
      }),
    };
  }
}

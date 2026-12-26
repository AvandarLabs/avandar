import { isPlainObject, isString, traverse } from "@avandar/utils";
import { foldSqlIdentifier } from "$/models/DataPage/publishing/foldSqlIdentifier/foldSqlIdentifier.ts";

type SourceScope = {
  ctes: ReadonlyMap<string, readonly string[]>;
  derivedTables: ReadonlyMap<string, readonly string[]>;
  aliases: ReadonlySet<string>;
  hasBaseTable: boolean;
};

type AliasPrecedence = "none" | "source" | "result";

type SourceColumnCollector = {
  columns: Set<string>;
  sourcePreferredColumns: Set<string>;
};

/** Extracts an identifier string from a parser node or string token. */
export function getIdentifierName(value: unknown): string | undefined {
  if (isString(value)) {
    return value;
  }
  return isPlainObject(value) && isString(value["value"])
    ? value["value"]
    : undefined;
}

/** Extracts the column name from a `column_ref` AST node. */
export function getColumnRefName(node: unknown): string | undefined {
  if (!isPlainObject(node) || node["type"] !== "column_ref") {
    return undefined;
  }
  const column = node["column"];
  return isPlainObject(column)
    ? getIdentifierName(column["expr"])
    : getIdentifierName(column);
}

/** The names in a list of columns the parser made. */
export function getColumnRefNames(columnRefs: unknown): string[] {
  const names: string[] = [];
  traverse(columnRefs, (node) => {
    const name = getColumnRefName(node);
    if (name !== undefined) {
      names.push(name);
    }
  });
  return names;
}

function _getResultNames(node: unknown): string[] {
  if (!isPlainObject(node) || !Array.isArray(node["columns"])) {
    return [];
  }
  return node["columns"].flatMap((column) => {
    if (!isPlainObject(column)) {
      return [];
    }
    const name =
      getIdentifierName(column["as"]) ?? getColumnRefName(column["expr"]);
    return name === undefined ? [] : [name];
  });
}

function _collectFromRelations({
  from,
  ctes,
}: Readonly<{
  from: unknown;
  ctes: ReadonlyMap<string, readonly string[]>;
}>): { derivedTables: Map<string, readonly string[]>; hasBaseTable: boolean } {
  const derivedTables = new Map<string, readonly string[]>();
  let hasBaseTable = false;
  if (!Array.isArray(from)) {
    return { derivedTables, hasBaseTable };
  }
  from.forEach((relation) => {
    if (!isPlainObject(relation)) {
      return;
    }
    const table = getIdentifierName(relation["table"]);
    const name = getIdentifierName(relation["as"]) ?? table;
    const expression = relation["expr"];
    const derivedColumns =
      isPlainObject(expression) && expression["ast"]
        ? _getResultNames(expression["ast"])
        : table === undefined
          ? undefined
          : ctes.get(foldSqlIdentifier(table));
    if (derivedColumns !== undefined && name !== undefined) {
      derivedTables.set(foldSqlIdentifier(name), derivedColumns);
    } else if (table !== undefined) {
      hasBaseTable = true;
    }
  });
  return { derivedTables, hasBaseTable };
}

function _collectSelectAliases(columns: unknown): Set<string> {
  const aliases = new Set<string>();
  if (!Array.isArray(columns)) {
    return aliases;
  }
  columns.forEach((column) => {
    if (isPlainObject(column) && isString(column["as"])) {
      aliases.add(foldSqlIdentifier(column["as"]));
    }
  });
  return aliases;
}

type RecordColumnRefOptions = {
  node: Record<string, unknown>;
  name: string;
  scope: Readonly<SourceScope>;
  aliasPrecedence: AliasPrecedence;
  collector: SourceColumnCollector;
};

function _recordColumnRef({
  node,
  name,
  scope,
  aliasPrecedence,
  collector,
}: Readonly<RecordColumnRefOptions>): void {
  const table = getIdentifierName(node["table"]);
  const foldedName = foldSqlIdentifier(name);
  const isDerived =
    table !== undefined
      ? scope.derivedTables.has(foldSqlIdentifier(table))
      : Array.from(scope.derivedTables.values()).some((names) => {
          return names.some((derivedName) => {
            return foldSqlIdentifier(derivedName) === foldedName;
          });
        });
  if (isDerived) {
    return;
  }
  const isAlias =
    table === undefined &&
    aliasPrecedence !== "none" &&
    scope.aliases.has(foldedName);
  const mayBeOuterColumn =
    table === undefined && !scope.hasBaseTable && scope.derivedTables.size > 0;
  if (isAlias ? aliasPrecedence === "source" : mayBeOuterColumn) {
    collector.sourcePreferredColumns.add(name);
  } else if (!isAlias) {
    collector.columns.add(name);
  }
}

function _collectSelectCtes({
  withClause,
  scope,
  collector,
}: Readonly<{
  withClause: unknown;
  scope: Readonly<SourceScope>;
  collector: SourceColumnCollector;
}>): Map<string, readonly string[]> {
  const ctes = new Map(scope.ctes);
  if (!Array.isArray(withClause)) {
    return ctes;
  }
  withClause.forEach((cte) => {
    if (!isPlainObject(cte)) {
      return;
    }
    _visitSourceNode({
      node: cte["stmt"],
      scope: { ...scope, ctes },
      collector,
    });
    const name = getIdentifierName(cte["name"]);
    if (name !== undefined) {
      ctes.set(
        foldSqlIdentifier(name),
        Array.isArray(cte["columns"])
          ? getColumnRefNames(cte["columns"])
          : _getResultNames(cte["stmt"]),
      );
    }
  });
  return ctes;
}

function _visitOrderByClause({
  orders,
  selectScope,
  collector,
}: Readonly<{
  orders: readonly unknown[];
  selectScope: Readonly<SourceScope>;
  collector: SourceColumnCollector;
}>): void {
  orders.forEach((order) => {
    if (isPlainObject(order)) {
      const expression = order["expr"];
      _visitSourceNode({
        node: expression,
        scope: selectScope,
        aliasPrecedence:
          getColumnRefName(expression) === undefined ? "source" : "result",
        collector,
      });
    }
  });
}

function _visitSelectClause({
  key,
  value,
  selectScope,
  collector,
}: Readonly<{
  key: string;
  value: unknown;
  selectScope: Readonly<SourceScope>;
  collector: SourceColumnCollector;
}>): void {
  if (key === "orderby" && Array.isArray(value)) {
    _visitOrderByClause({ orders: value, selectScope, collector });
  } else if (key === "columns" && Array.isArray(value)) {
    value.forEach((column, index) => {
      _visitSourceNode({
        node: column,
        scope: {
          ...selectScope,
          aliases: _collectSelectAliases(value.slice(0, index)),
        },
        aliasPrecedence: "source",
        collector,
      });
    });
  } else if (key !== "with") {
    _visitSourceNode({
      node: value,
      scope: selectScope,
      aliasPrecedence: ["groupby", "having", "where"].includes(key)
        ? "source"
        : "none",
      collector,
    });
  }
}

function _visitSelectNode({
  node,
  scope,
  collector,
}: Readonly<{
  node: Record<string, unknown>;
  scope: Readonly<SourceScope>;
  collector: SourceColumnCollector;
}>): void {
  const ctes = _collectSelectCtes({
    withClause: node["with"],
    scope,
    collector,
  });
  const { derivedTables, hasBaseTable } = _collectFromRelations({
    from: node["from"],
    ctes,
  });
  const selectScope: SourceScope = {
    ctes,
    derivedTables,
    aliases: _collectSelectAliases(node["columns"]),
    hasBaseTable,
  };
  Object.entries(node).forEach(([key, value]) => {
    _visitSelectClause({ key, value, selectScope, collector });
  });
}

function _visitSourceNode({
  node,
  scope,
  aliasPrecedence = "none",
  collector,
}: Readonly<{
  node: unknown;
  scope: Readonly<SourceScope>;
  aliasPrecedence?: AliasPrecedence;
  collector: SourceColumnCollector;
}>): void {
  if (Array.isArray(node)) {
    node.forEach((item) => {
      _visitSourceNode({ node: item, scope, aliasPrecedence, collector });
    });
    return;
  }
  if (!isPlainObject(node)) {
    return;
  }
  if (node["type"] === "select") {
    _visitSelectNode({ node, scope, collector });
    return;
  }
  const name = getColumnRefName(node);
  if (name !== undefined) {
    _recordColumnRef({ node, name, scope, aliasPrecedence, collector });
    return;
  }
  Object.values(node).forEach((value) => {
    _visitSourceNode({ node: value, scope, aliasPrecedence, collector });
  });
}

/** Source references in each SELECT, with CTE and result names kept apart. */
export function getQuerySourceColumns({
  ast,
  usingColumns,
}: Readonly<{
  ast: unknown;
  usingColumns: readonly string[];
}>): { sourceColumns: string[]; sourcePreferredColumns?: string[] } {
  const collector: SourceColumnCollector = {
    columns: new Set<string>(),
    sourcePreferredColumns: new Set<string>(),
  };
  _visitSourceNode({
    node: ast,
    scope: {
      ctes: new Map(),
      derivedTables: new Map(),
      aliases: new Set(),
      hasBaseTable: false,
    },
    collector,
  });
  return {
    sourceColumns: Array.from(new Set([...collector.columns, ...usingColumns])),
    ...(collector.sourcePreferredColumns.size > 0
      ? { sourcePreferredColumns: Array.from(collector.sourcePreferredColumns) }
      : {}),
  };
}

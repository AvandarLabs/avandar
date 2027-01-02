import { propEq } from "@avandar/utils";
import { ColumnAliasAnalysis } from "@/lib/agent/dataAgent/columnLabels/ColumnLabelCounts/ColumnAliasAnalysis";
import {
  getAstNodes,
  getColumnName,
  isAstNode,
} from "@/lib/agent/dataAgent/pagePrivacy/sqlAstHelpers";
import type { AstNode } from "@/lib/agent/dataAgent/pagePrivacy/sqlAstHelpers";

function _getDirectNodes(value: unknown): AstNode[] {
  return (Array.isArray(value) ? value : [value]).filter(isAstNode);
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

function _getNamedQueries(selects: readonly AstNode[]): ReadonlySet<string> {
  return new Set(
    selects.flatMap((select) => {
      return _getDirectNodes(select.with).flatMap((entry) => {
        const name = isAstNode(entry.name) ? entry.name.value : entry.name;
        return typeof name === "string" ? [name.toLowerCase()] : [];
      });
    }),
  );
}

function _getColumnReferences({
  select,
  names,
}: {
  select: AstNode;
  names: ReadonlySet<string>;
}): AstNode[] {
  const localNodes = _getLocalNodes(
    Object.entries(select)
      .filter(([key]) => {
        return key !== "with" && key !== "_next";
      })
      .map(([, value]) => {
        return value;
      }),
  );
  return localNodes.filter((node) => {
    return (
      node.type === "column_ref" &&
      names.has((getColumnName(node) ?? "").toLowerCase())
    );
  });
}

function _getQualifier(reference: AstNode): string {
  return typeof reference.table === "string"
    ? reference.table.toLowerCase()
    : "";
}

function _getSourceName(source: AstNode): string {
  return String(source.as ?? source.table).toLowerCase();
}

function _restrictSingleSourceReferences({
  source,
  references,
  tableNames,
  namedQueries,
}: {
  source: AstNode;
  references: readonly AstNode[];
  tableNames: readonly string[];
  namedQueries: ReadonlySet<string>;
}): void {
  if (typeof source.table !== "string") {
    return;
  }
  const tableName = source.table.toLowerCase();
  if (tableNames.includes(tableName) || namedQueries.has(tableName)) {
    return;
  }
  const sourceName = _getSourceName(source);
  references.forEach((reference) => {
    if (_getQualifier(reference) !== sourceName) {
      throw new Error("The nested column's source is unclear.");
    }
    reference.column = null;
  });
}

function _hasOuterJoinCondition({
  sources,
  references,
}: {
  sources: readonly AstNode[];
  references: readonly AstNode[];
}): boolean {
  return sources.some((source) => {
    const join = String(source.join ?? "").toUpperCase();
    return (
      /LEFT|RIGHT|FULL/.test(join) &&
      _getLocalNodes(source.on).some((node) => {
        return references.includes(node);
      })
    );
  });
}

function _restrictJoinedReferences({
  sources,
  references,
  tableNames,
}: {
  sources: readonly AstNode[];
  references: readonly AstNode[];
  tableNames: readonly string[];
}): void {
  const sharedSources = sources.filter((source) => {
    return tableNames.includes(String(source.table).toLowerCase());
  });
  if (
    sharedSources.length !== 1 ||
    sources.some((source) => {
      return typeof source.table !== "string";
    })
  ) {
    throw new Error("The joined column's source is unclear.");
  }
  const sourceNames = sources.map(_getSourceName);
  if (new Set(sourceNames).size !== sources.length) {
    throw new Error("The joined column's source is unclear.");
  }
  const sharedName = _getSourceName(sharedSources[0]!);
  if (_hasOuterJoinCondition({ sources, references })) {
    throw new Error("An outer join condition may preserve rows.");
  }
  references.forEach((reference) => {
    const qualifier = _getQualifier(reference);
    if (!sourceNames.includes(qualifier)) {
      throw new Error("The joined column's source is unclear.");
    }
    if (qualifier !== sharedName) {
      // This copy is only read. Hide the other table's column from
      // label matching while leaving the condition unknown.
      reference.column = null;
    }
  });
}

/**
 * Restricts matching to the shared column in the parsed SQL copy that
 * `ColumnLabelCounts` reads. Throws when the column's source is ambiguous.
 */
export function restrictLabelColumnReferences({
  statement,
  columnName,
  tableNames,
}: {
  statement: AstNode;
  columnName: string;
  tableNames: readonly string[];
}): void {
  const names = ColumnAliasAnalysis.getColumnAliasesFromStatement({
    statement,
    names: new Set([columnName.toLowerCase()]),
  });
  const selects = getAstNodes(statement).filter(propEq("type", "select"));
  const namedQueries = _getNamedQueries(selects);
  selects.forEach((select) => {
    const sources = _getDirectNodes(select.from);
    if (sources.length === 0) {
      return;
    }
    const references = _getColumnReferences({ select, names });
    if (references.length === 0) {
      return;
    }
    if (sources.length === 1) {
      _restrictSingleSourceReferences({
        source: sources[0]!,
        references,
        tableNames,
        namedQueries,
      });
      return;
    }
    _restrictJoinedReferences({ sources, references, tableNames });
  });
}

import { propEq } from "@avandar/utils";
import type {
  CatalogScope,
  ClientSpec,
  SchemaFacts,
  SchemaForeignKey,
  SchemaRelation,
} from "@sync/src/register/register.types.ts";

/** What is known about one registered table. */
export type TableContext = {
  spec: ClientSpec;
  relation: SchemaRelation;
  facts: Readonly<SchemaFacts>;
  view: boolean;
};
function _hasWorkspace({
  relation,
  isOptional = false,
}: Readonly<{ relation: SchemaRelation; isOptional?: boolean }>): boolean {
  return relation.columns.some((column) => {
    return (
      column.name === "workspace_id" &&
      column.type === "uuid" &&
      column.nullable === isOptional
    );
  });
}
function _scopeParents({
  relation,
  facts,
  view,
}: TableContext): SchemaForeignKey[] {
  return view
    ? []
    : relation.foreignKeys.filter((fk) => {
        return (
          fk.schema === "public" &&
          fk.onDelete === "cascade" &&
          fk.columns.every((name) => {
            return relation.columns.some((column) => {
              return column.name === name && !column.nullable;
            });
          }) &&
          facts.tables.some((parent) => {
            return (
              parent.name === fk.table && _hasWorkspace({ relation: parent })
            );
          })
        );
      });
}

/** Says how the rows of one table are placed in a workspace or account. */
export function getTableScope(context: TableContext): CatalogScope {
  const { spec, relation } = context;
  if (
    spec.syncScope === "workspace" &&
    _hasWorkspace({ relation, isOptional: true })
  ) {
    return { column: "workspace_id" };
  }
  const direct = _hasWorkspace({ relation });
  if (relation.columns.some(propEq("name", "workspace_id")) && !direct) {
    throw new Error(
      `Invalid scope for ${relation.name}. workspace_id must be a required UUID.`,
    );
  }
  if (direct) {
    if (spec.syncScope) {
      throw new Error(
        `Ambiguous scope for ${relation.name}. Remove syncScope from a table whose workspace_id is required.`,
      );
    }
    return { column: "workspace_id" };
  }
  const parents = _scopeParents(context);
  if (parents.length > 1 || (parents.length && spec.syncScope)) {
    throw new Error(
      `Ambiguous scope for ${relation.name}. Provide one required cascading parent path.`,
    );
  }
  if (parents.length === 1) {
    return { through: [...parents[0]!.columns], column: "workspace_id" };
  }
  if (spec.syncScope === "account") {
    return { account: true };
  }
  throw new Error(
    `Unplaceable scope for ${relation.name}. Add a required workspace path or declare syncScope: account.`,
  );
}

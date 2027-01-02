import { propEq, propNotEq } from "@avandar/utils";
import { getColumnDefaultFromSql } from "@sync/src/getColumnDefaultFromSql.ts";
import type {
  Catalog,
  CatalogColumn,
  CatalogScope,
  CatalogTable,
  ClientSpec,
  ColumnWritePolicy,
  SchemaColumn,
  SchemaFacts,
  SchemaForeignKey,
  SchemaRelation,
} from "@sync/src/register/register.types.ts";

const registrations = new Map<string, ClientSpec>();
const SQL_TYPES: Partial<Record<string, CatalogColumn["columnType"]>> = {
  uuid: "uuid",
  text: "text",
  tsvector: "text",
  boolean: "boolean",
  smallint: "integer",
  integer: "integer",
  bigint: "integer",
  numeric: "real",
  "double precision": "real",
  timestamptz: "timestamp",
  "timestamp with time zone": "timestamp",
  jsonb: "json",
  json: "json",
};
type TableContext = {
  spec: ClientSpec;
  relation: SchemaRelation;
  facts: Readonly<SchemaFacts>;
  view: boolean;
};
type ColumnContext = {
  column: SchemaColumn;
  relation: SchemaRelation;
  scope: CatalogScope;
  facts: Readonly<SchemaFacts>;
};
function _requireReason({
  name,
  reason,
}: {
  name: string;
  reason: string;
}): void {
  if (typeof reason !== "string" || reason.trim().length === 0) {
    throw new Error(`serverOnly ${name} requires a nonempty reason.`);
  }
}
function _hasWorkspace(
  relation: SchemaRelation,
  { isOptional = false }: { isOptional?: boolean } = {},
): boolean {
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
            return parent.name === fk.table && _hasWorkspace(parent);
          })
        );
      });
}

function _scope(context: TableContext): CatalogScope {
  const { spec, relation } = context;
  if (
    spec.syncScope === "workspace" &&
    _hasWorkspace(relation, { isOptional: true })
  ) {
    return { column: "workspace_id" };
  }
  const direct = _hasWorkspace(relation);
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

function _writePolicy({
  column,
  relation,
  scope,
}: ColumnContext): ColumnWritePolicy {
  const insert =
    relation.grants.insert.includes(column.name) && !column.generatedSql;
  const update =
    relation.grants.update.includes(column.name) &&
    !column.generatedSql &&
    !relation.primaryKey.includes(column.name) &&
    !(
      "column" in scope &&
      (scope.through ?? [scope.column]).includes(column.name)
    );
  if (update && !insert) {
    return "update_only";
  }
  if (!insert) {
    return "read_only";
  }
  const required = !column.nullable && column.defaultSql === undefined;
  return required
    ? update
      ? "insert_required_updatable"
      : "insert_required"
    : update
      ? "insert_optional_updatable"
      : "insert_optional";
}

function _column(context: ColumnContext): CatalogColumn {
  const { column, relation, facts } = context;
  const type = column.type.replace(/^public\./, "");
  const enumValues = Object.hasOwn(facts.enums, type)
    ? facts.enums[type]
    : undefined;
  const scalarType = Object.hasOwn(SQL_TYPES, type)
    ? SQL_TYPES[type]
    : undefined;
  const columnType = type.endsWith("[]")
    ? "json"
    : enumValues
      ? "text"
      : scalarType;
  if (!columnType) {
    throw new Error(
      `Unsupported catalog type ${relation.name}.${column.name}: ${column.type}. Classify this SQL type before syncing it.`,
    );
  }
  const defaultValue =
    column.defaultSql === undefined
      ? undefined
      : getColumnDefaultFromSql({ sql: column.defaultSql, type: column.type });
  return {
    ...column,
    columnType,
    writePolicy: _writePolicy(context),
    ...(enumValues ? { enumValues: [...enumValues] } : {}),
    ...(defaultValue ? { defaultValue } : {}),
  };
}

function _checkExclusions({ spec, relation }: TableContext): void {
  const excluded =
    spec.serverOnly && "columns" in spec.serverOnly
      ? spec.serverOnly.columns
      : {};
  Object.entries(excluded).forEach(([name, reason]) => {
    _requireReason({ name: `${spec.tableName}.${name}`, reason });
    if (!relation.columns.some(propEq("name", name))) {
      throw new Error(
        `Unknown serverOnly column ${spec.tableName}.${name}. Remove the stale mark.`,
      );
    }
    if (spec.parsers.dbKeys.includes(name)) {
      throw new Error(
        `Column ${spec.tableName}.${name} is both in the parser and serverOnly. Remove it from the read parser.`,
      );
    }
  });
  relation.columns.forEach(({ name }) => {
    if (!spec.parsers.dbKeys.includes(name) && !Object.hasOwn(excluded, name)) {
      throw new Error(
        `Unclassified column ${spec.tableName}.${name}. Add it to the parser or mark it serverOnly with a reason.`,
      );
    }
  });
}

function _checkKeys({ spec, relation }: TableContext): void {
  const keys = spec.parsers.dbKeys;
  if (!keys || new Set(keys).size !== keys.length) {
    throw new Error(
      `Invalid parser keys for ${spec.tableName}. Expose unique dbKeys from makeParserRegistry.`,
    );
  }
  keys.forEach((name) => {
    if (!relation.columns.some(propEq("name", name))) {
      throw new Error(
        `Unknown parser key ${spec.tableName}.${name}. Align the parser with the SQL schema.`,
      );
    }
    if (!relation.grants.select.includes(name)) {
      throw new Error(
        `Unreadable parser column ${spec.tableName}.${name}. Check its authenticated SELECT grant.`,
      );
    }
  });
  const primary = relation.columns.find((column) => {
    return column.name === spec.dbTablePrimaryKey;
  });
  if (
    relation.primaryKey.length !== 1 ||
    relation.primaryKey[0] !== spec.dbTablePrimaryKey ||
    !keys.includes(spec.dbTablePrimaryKey) ||
    primary?.type !== "uuid" ||
    primary.nullable
  ) {
    throw new Error(
      `Invalid primary key for ${spec.tableName}. Match the client key to its readable, non-null UUID SQL primary key.`,
    );
  }
}

function _makeTable(context: TableContext): CatalogTable {
  const { spec, relation, facts } = context;
  _checkKeys(context);
  _checkExclusions(context);
  const scope = _scope(context);
  if (
    "column" in scope &&
    !(scope.through ?? [scope.column]).every((name) => {
      return spec.parsers.dbKeys.includes(name);
    })
  ) {
    throw new Error(
      `Unreadable scope for ${relation.name}. Keep every scope column in the parser.`,
    );
  }
  const columns = _tableColumns({ spec, relation, scope, facts });
  const { changeTimeColumn } = relation;
  return {
    name: relation.name,
    modelName: spec.modelName,
    primaryKey: spec.dbTablePrimaryKey,
    uniqueKeys: relation.uniqueKeys.map((key) => {
      return [...key];
    }),
    foreignKeys: relation.foreignKeys.map((key) => {
      return {
        ...key,
        columns: [...key.columns],
        references: [...key.references],
      };
    }),
    columns,
    scope,
    writable: columns.some(propNotEq("writePolicy", "read_only")),
    deletable: relation.grants.delete,
    changeTimeColumn:
      changeTimeColumn !== null &&
      spec.parsers.dbKeys.includes(changeTimeColumn)
        ? changeTimeColumn
        : null,
    standard: spec.queries === undefined && spec.mutations === undefined,
  };
}

function _tableColumns({
  spec,
  relation,
  scope,
  facts,
}: {
  spec: ClientSpec;
  relation: SchemaRelation;
  scope: CatalogScope;
  facts: SchemaFacts;
}): CatalogColumn[] {
  return relation.columns
    .filter((column) => {
      return spec.parsers.dbKeys.includes(column.name);
    })
    .map((column) => {
      return _column({ column, relation, scope, facts });
    })
    .sort((a, b) => {
      return a.name.localeCompare(b.name);
    });
}

function _register(spec: ClientSpec): void {
  if (registrations.has(spec.tableName)) {
    throw new Error(
      `Duplicate sync client for ${spec.tableName}. Keep one factory registration per relation.`,
    );
  }
  registrations.set(spec.tableName, spec);
}

function _getRegistrationCount(): number {
  return registrations.size;
}

function _resetRegistrations(): void {
  registrations.clear();
}

function _collect(facts: Readonly<SchemaFacts>): Catalog {
  const catalog: Catalog = {
    contract: 1,
    tables: [],
    views: [],
    commands: [],
    live: [],
  };
  [...registrations.values()]
    .sort((a, b) => {
      return a.tableName.localeCompare(b.tableName);
    })
    .forEach((spec) => {
      const table = facts.tables.find((entry) => {
        return entry.name === spec.tableName;
      });
      const view = facts.views.find((entry) => {
        return entry.name === spec.tableName;
      });
      const relation = table ?? view;
      if (!relation) {
        throw new Error(
          `Unknown table ${spec.tableName}. Declare it in the checked-in SQL schema.`,
        );
      }
      if (spec.serverOnly && "table" in spec.serverOnly) {
        _requireReason({ name: spec.tableName, reason: spec.serverOnly.table });
        return;
      }
      (table ? catalog.tables : catalog.views).push(
        _makeTable({ spec, relation, facts, view: Boolean(view) }),
      );
    });
  return catalog;
}

/** Owns one build's client registrations and the catalog they produce. */
const ClientRegistration = {
  /** Records a factory's schema for a build, such as catalog generation. */
  register: _register,
  /**
   * Counts unique registered relations so discovery can compare them with
   * the factory calls it found.
   */
  getRegistrationCount: _getRegistrationCount,
  /** Clears the registry between independent discovery builds and tests. */
  resetRegistrations: _resetRegistrations,
  /**
   * Joins registered clients with SQL facts to produce a catalog for local
   * schema consumers.
   */
  collect: _collect,
};

/** Records a factory's schema for a build, such as catalog generation. */
export const register = ClientRegistration.register;
/**
 * Counts unique registered relations so discovery can compare them with
 * the factory calls it found.
 */
export const getRegistrationCount = ClientRegistration.getRegistrationCount;
/** Clears the registry between independent discovery builds and tests. */
export const resetRegistrations = ClientRegistration.resetRegistrations;
/**
 * Joins registered clients with SQL facts to produce a catalog for local
 * schema consumers.
 */
export const collect = ClientRegistration.collect;

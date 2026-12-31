import { quoteSqlIdentifier } from "@avandar/utils/sql";
import type {
  Catalog,
  CatalogColumn,
  CatalogTable,
} from "@sync/src/register/register.types.ts";

const SQLITE_TYPES: Record<CatalogColumn["columnType"], string> = {
  uuid: "TEXT",
  text: "TEXT",
  integer: "INTEGER",
  real: "REAL",
  boolean: "INTEGER",
  timestamp: "TEXT",
  json: "TEXT",
};
function _identifier(name: string): string {
  if (!/^[a-z][a-z0-9_]{0,62}$/.test(name) || name.startsWith("sqlite_")) {
    throw new Error(
      `Invalid local catalog identifier: ${name}. Use a SQL identifier.`,
    );
  }
  return quoteSqlIdentifier(name);
}
function _tableSql(table: CatalogTable): string {
  const name = _identifier(table.name);
  const columns = [...table.columns].sort((a, b) => {
    return a.name.localeCompare(b.name);
  });
  if (
    !columns.some((column) => {
      return column.name === table.primaryKey;
    })
  ) {
    throw new Error(
      `Missing primary key in ${table.name}. Regenerate the catalog.`,
    );
  }
  const definitions = columns.map((column) => {
    // Server-managed values can be absent while a local insert is waiting.
    const primaryKey =
      column.name === table.primaryKey ? " PRIMARY KEY NOT NULL" : "";
    return `${_identifier(column.name)} ${SQLITE_TYPES[column.columnType]}${primaryKey}`;
  });
  const create = `CREATE TABLE IF NOT EXISTS ${name} (${definitions.join(", ")}) STRICT;`;
  const scope = table.scope;
  if (!("column" in scope) || scope.through) {
    return create;
  }
  const scopeColumn = _identifier(scope.column);
  // SQLite index names combine validated source names and may exceed their
  // 63-character limit. Keep the full name shared with the Rust core.
  const indexName = quoteSqlIdentifier(`idx_${table.name}__${scope.column}`);
  return `${create}\nCREATE INDEX IF NOT EXISTS ${indexName} ON ${name} (${scopeColumn});`;
}

/**
 * Builds deterministic local SQLite DDL from a discovered catalog, for example
 * for a fresh isolated core store. Identity and time defaults are applied by
 * the core on submission, so no runtime values enter these bytes.
 */
export function generateTables(catalog: Readonly<Catalog>): string {
  return `${[...catalog.tables]
    .sort((a, b) => {
      return a.name.localeCompare(b.name);
    })
    .map(_tableSql)
    .join("\n\n")}\n`;
}

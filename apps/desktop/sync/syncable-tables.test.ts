import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  EXCLUDED_TABLES,
  isExcluded,
  isSyncable,
  SYNCABLE_TABLES,
} from "./syncable-tables";

const SCHEMAS_DIRECTORY = fileURLToPath(
  new URL("../../../supabase/schemas", import.meta.url),
);

/** Names of the `public` tables the declarative schema creates. */
function _readDeclaredPublicTables(): string[] {
  const createTable =
    /^\s*create\s+table\s+(?:if\s+not\s+exists\s+)?(?:public\.)?([a-z0-9_]+)\s*\(/gim;
  return readdirSync(SCHEMAS_DIRECTORY).flatMap((name) => {
    const sql = readFileSync(join(SCHEMAS_DIRECTORY, name), "utf8");
    return [...sql.matchAll(createTable)].map((match) => {
      return match[1]!;
    });
  });
}

describe("syncable-tables manifest", () => {
  it("lists exactly the public tables the schema declares", () => {
    expect([...SYNCABLE_TABLES, ...EXCLUDED_TABLES].sort()).toEqual(
      _readDeclaredPublicTables().sort(),
    );
  });

  it("SYNCABLE_TABLES contains no duplicates", () => {
    expect(new Set(SYNCABLE_TABLES).size).toBe(SYNCABLE_TABLES.length);
  });

  it("EXCLUDED_TABLES contains no duplicates", () => {
    expect(new Set(EXCLUDED_TABLES).size).toBe(EXCLUDED_TABLES.length);
  });

  it("no table appears in both SYNCABLE_TABLES and EXCLUDED_TABLES", () => {
    const overlap = SYNCABLE_TABLES.filter((t) => {
      return (EXCLUDED_TABLES as readonly string[]).includes(t);
    });
    expect(overlap).toEqual([]);
  });

  it("table names use snake_case (no spaces, no mixed case)", () => {
    const namePattern = /^[a-z][a-z0-9_]*$/;
    [...SYNCABLE_TABLES, ...EXCLUDED_TABLES].forEach((tableName) => {
      expect(tableName).toMatch(namePattern);
    });
  });

  it("isSyncable reflects membership in SYNCABLE_TABLES", () => {
    expect(isSyncable(SYNCABLE_TABLES[0]!)).toBe(true);
    expect(isSyncable("definitely_not_a_real_table_xyz")).toBe(false);
  });

  it("isExcluded reflects membership in EXCLUDED_TABLES", () => {
    expect(isExcluded(EXCLUDED_TABLES[0]!)).toBe(true);
    expect(isExcluded("definitely_not_a_real_table_xyz")).toBe(false);
  });

  it("excludes usage analytics events from the desktop mirror", () => {
    expect(isExcluded("usage_analytics_events")).toBe(true);
    expect(isSyncable("usage_analytics_events")).toBe(false);
  });

  it("keeps plugin data slot bindings and content imports out of the desktop mirror", () => {
    expect(isExcluded("plugin_data_slot_bindings")).toBe(true);
    expect(isExcluded("plugin_content_imports")).toBe(true);
  });

  it("mirrors location settings and found locations, but not lookup usage", () => {
    expect(isSyncable("datasets__geocoding_bindings")).toBe(true);
    expect(isSyncable("datasets__geocoded_addresses")).toBe(true);
    expect(isExcluded("workspaces__geocoding_usage")).toBe(true);
  });

  it("isSyncable returns false for excluded tables", () => {
    EXCLUDED_TABLES.forEach((tableName) => {
      expect(isSyncable(tableName)).toBe(false);
    });
  });
});

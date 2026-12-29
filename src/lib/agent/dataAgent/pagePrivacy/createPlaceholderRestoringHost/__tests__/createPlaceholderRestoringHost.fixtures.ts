import { vi } from "vitest";
import { createSqlPlaceholderVault } from "@/lib/agent/dataAgent/pagePrivacy/SqlPlaceholderVault";
import type { DataAgentHost } from "@/lib/agent/dataAgent/DataAgentHost";

/** Raw page SQL containing the sensitive `"patient_name"` literal `'Kings'`. */
export const PAGE_SQL = `SELECT COUNT(*) FROM t WHERE "patient_name" = 'Kings'`;

/** Model-generated SQL using the redacted `<value 1>` placeholder token. */
export const MODEL_SQL = `SELECT week, COUNT(*) FROM t WHERE "patient_name" = '<value 1>' GROUP BY 1`;

/** Expected DuckDB SQL after restoring `<value 1>` back to `'Kings'`. */
export const RESTORED_SQL = `SELECT week, COUNT(*) FROM t WHERE "patient_name" = 'Kings' GROUP BY 1`;

/**
 * Builds a placeholder vault pre-seeded by redacting `PAGE_SQL` so `<value 1>`
 * maps to `'Kings'` for the split restoring-host unit tests.
 */
export function createVault(): ReturnType<typeof createSqlPlaceholderVault> {
  const vault = createSqlPlaceholderVault();
  vault.redact(PAGE_SQL, {
    isSensitiveColumn: (columnName) => {
      return columnName === "patient_name";
    },
    isSensitiveValue: () => {
      return false;
    },
  });
  return vault;
}

/**
 * Creates a spy-backed `DataAgentHost` whose `showQuery`, `readColumnValues`,
 * `askUser`, and `approveValuesForModel` mocks record calls from the restoring
 * host wrapper.
 */
export function createInnerHost(
  overrides: Partial<DataAgentHost>,
): DataAgentHost {
  return {
    showQuery: vi.fn().mockResolvedValue({
      kind: "rows",
      columns: [{ name: "week", type: "date" }],
      rowCount: 52,
    }),
    readColumnValues: vi.fn().mockResolvedValue([]),
    askUser: vi.fn(),
    approveValuesForModel: vi.fn().mockResolvedValue(true),
    ...overrides,
  };
}

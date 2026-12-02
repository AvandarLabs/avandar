import { vi } from "vitest";
import { createSqlPlaceholderVault } from "@/lib/agent/dataAgent/pagePrivacy/SqlPlaceholderVault";
import type { DataAgentHost } from "@/lib/agent/dataAgent/DataAgentHost";

export const PAGE_SQL = `SELECT COUNT(*) FROM t WHERE "patient_name" = 'Kings'`;
export const MODEL_SQL = `SELECT week, COUNT(*) FROM t WHERE "patient_name" = '<value 1>' GROUP BY 1`;
export const RESTORED_SQL = `SELECT week, COUNT(*) FROM t WHERE "patient_name" = 'Kings' GROUP BY 1`;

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

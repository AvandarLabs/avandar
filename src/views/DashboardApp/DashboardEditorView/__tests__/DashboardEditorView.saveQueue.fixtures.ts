import { vi } from "vitest";
import type { Dashboard } from "$/models/Dashboard/Dashboard";

type PendingSave = {
  args: { id: string; data: { name: string; config: unknown } };
  resolve: () => void;
  reject: (err: Error) => void;
};

/** Persisted-row doubles used only by the adjacent editor regression test. */
const doubles = vi.hoisted(() => {
  return {
    pendingSaves: [] as PendingSave[],
    saveDashboard: vi.fn(),
    storedRows: new Map<string, Dashboard.T>(),
  };
});

/** Test doubles shared by the adjacent regression suite. */
export const { pendingSaves, saveDashboard, storedRows } = doubles;

function _queueMockSave(args: PendingSave["args"]): Promise<Dashboard.T> {
  saveDashboard(args);
  return new Promise<Dashboard.T>((resolve, reject) => {
    pendingSaves.push({
      args,
      reject,
      resolve: () => {
        const current = storedRows.get(args.id)!;
        const savedRow = {
          ...current,
          ...args.data,
          config: args.data.config as Dashboard.T["config"],
          updatedAt: new Date(
            Date.parse(current.updatedAt) + 1,
          ).toISOString(),
        };
        storedRows.set(args.id, savedRow);
        resolve(savedRow);
      },
    });
  });
}

vi.mock("@/clients/dashboards/DashboardClient/DashboardClient", () => {
  return {
    DashboardClient: {
      getById: async ({ id }: { id: string }) => {
        return storedRows.get(id);
      },
      QueryKeys: {
        getAll: () => {
          return ["dashboards", "all"];
        },
        getById: ({ id }: { id: string }) => {
          return ["dashboards", id];
        },
      },
      useFullDelete: () => {
        return [vi.fn(), false];
      },
      useUpdate: () => {
        return [
          {
            async: _queueMockSave,
          },
          false,
        ];
      },
    },
  };
});


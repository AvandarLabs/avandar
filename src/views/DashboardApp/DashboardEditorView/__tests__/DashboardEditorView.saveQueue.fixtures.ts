import { vi } from "vitest";
import type { Dashboard } from "$/models/Dashboard/Dashboard";
import type { saveDashboardIfUnchanged } from "@/clients/dashboards/saveDashboardIfUnchanged/saveDashboardIfUnchanged";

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

function _queueMockSave(
  options: Parameters<typeof saveDashboardIfUnchanged>[0],
): Promise<Dashboard.T | undefined> {
  const args = {
    id: options.dashboardId,
    data: { name: options.name, config: options.config },
  };
  saveDashboard(args);
  return new Promise<Dashboard.T | undefined>((resolve, reject) => {
    pendingSaves.push({
      args,
      reject,
      resolve: () => {
        const current = storedRows.get(args.id)!;
        const expected = options.expectedVersion;
        if (
          expected.updatedAt !== current.updatedAt ||
          expected.snapshotRevision !== current.snapshotRevision ||
          expected.snapshotTransitionKind !== current.snapshotTransitionKind ||
          expected.snapshotTransitionRevision !==
            current.snapshotTransitionRevision
        ) {
          resolve(undefined);
          return;
        }
        const savedRow = {
          ...current,
          ...args.data,
          config: args.data.config as Dashboard.T["config"],
          updatedAt: new Date(Date.parse(current.updatedAt) + 1).toISOString(),
        };
        storedRows.set(args.id, savedRow);
        resolve(savedRow);
      },
    });
  });
}

vi.mock(
  "@/clients/dashboards/saveDashboardIfUnchanged/saveDashboardIfUnchanged",
  () => {
    return { saveDashboardIfUnchanged: _queueMockSave };
  },
);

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
    },
  };
});

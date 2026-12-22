import { vi } from "vitest";
import { DashboardEditorTestFixtures } from "./DashboardEditorTestFixtures";
import type { Dashboard } from "$/models/Dashboard/Dashboard";

type SaveArgs = {
  id: Dashboard.Id;
  data: Pick<Dashboard.T, "name" | "config">;
};

/** Persisted-row doubles used only by the adjacent editor regression test. */
const doubles = vi.hoisted<{
  saveDashboard: ReturnType<typeof vi.fn>;
  deferredSave: { resolve?: () => void; pending: boolean };
  storedRows: Map<string, Dashboard.T>;
}>(() => {
  return {
    saveDashboard: vi.fn(),
    deferredSave: { resolve: undefined, pending: false },
    storedRows: new Map(),
  };
});

/** Test doubles shared by the adjacent regression suite. */
export const { saveDashboard, deferredSave, storedRows } = doubles;
function _makeSaveFn(onSuccess?: () => void) {
  const saveAsync = (args: SaveArgs): Promise<Dashboard.T> => {
    saveDashboard(args);
    const commit = (): Dashboard.T => {
      const current = storedRows.get(args.id)!;
      const savedRow = {
        ...current,
        ...args.data,
        updatedAt: new Date(Date.parse(current.updatedAt) + 1).toISOString(),
      };
      storedRows.set(args.id, structuredClone(savedRow));
      onSuccess?.();
      return savedRow;
    };
    if (deferredSave.pending) {
      return new Promise<Dashboard.T>((resolve) => {
        deferredSave.resolve = () => {
          resolve(commit());
        };
      });
    }
    return Promise.resolve(commit());
  };
  return Object.assign(
    (args: SaveArgs) => {
      void saveAsync(args);
    },
    { async: saveAsync },
  );
}

vi.mock("@/clients/dashboards/DashboardClient/DashboardClient", () => {
  return {
    DashboardClient: {
      getById: async ({ id }: { id: string }) => {
        return structuredClone(storedRows.get(id));
      },
      useUpdate: (config: { onSuccess?: () => void }) => {
        return [_makeSaveFn(config.onSuccess), false];
      },
      useFullDelete: () => {
        return [vi.fn(), false];
      },
      QueryKeys: {
        getAll: () => {
          return ["dashboards"];
        },
        getById: () => {
          return ["dashboards", "id"];
        },
      },
    },
  };
});

/** Builds a loader row and matching storage for `DashboardEditorView.test`. */
export function makePersistedEditorDashboard(): Dashboard.T {
  const dashboard = {
    ...DashboardEditorTestFixtures._makeDashboard(),
    updatedAt: "2026-12-21T00:00:00.000Z",
  };
  storedRows.set(dashboard.id, structuredClone(dashboard));
  return dashboard;
}


import { vi } from "vitest";
import { DashboardEditorTestFixtures } from "./DashboardEditorTestFixtures";
import type { Dashboard } from "$/models/Dashboard/Dashboard";
import type { saveDashboardIfUnchanged } from "@/clients/dashboards/saveDashboardIfUnchanged/saveDashboardIfUnchanged";

type SaveArgs = {
  id: Dashboard.Id;
  data: Pick<Dashboard.T, "name" | "config">;
  expectedVersion: Parameters<
    typeof saveDashboardIfUnchanged
  >[0]["expectedVersion"];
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
  const saveAsync = (args: SaveArgs): Promise<Dashboard.T | undefined> => {
    saveDashboard({ id: args.id, data: args.data });
    const commit = (): Dashboard.T | undefined => {
      const current = storedRows.get(args.id)!;
      const expected = args.expectedVersion;
      if (
        expected.updatedAt !== current.updatedAt ||
        expected.snapshotRevision !== current.snapshotRevision ||
        expected.snapshotTransitionKind !== current.snapshotTransitionKind ||
        expected.snapshotTransitionRevision !==
          current.snapshotTransitionRevision
      ) {
        return undefined;
      }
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
      return new Promise<Dashboard.T | undefined>((resolve) => {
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

vi.mock(
  "@/clients/dashboards/saveDashboardIfUnchanged/saveDashboardIfUnchanged",
  () => {
    return {
      saveDashboardIfUnchanged: (
        options: Parameters<typeof saveDashboardIfUnchanged>[0],
      ) => {
        return _makeSaveFn().async({
          id: options.dashboardId,
          data: { name: options.name, config: options.config },
          expectedVersion: options.expectedVersion,
        });
      },
    };
  },
);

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

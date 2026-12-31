import { vi } from "vitest";
import { DashboardEditorTestFixtures } from "../DashboardEditorView/__tests__/DashboardEditorTestFixtures";
import type { Dashboard } from "$/models/Dashboard/Dashboard";
import type { AvaPageData } from "@/views/DashboardApp/AvaPage/AvaPage.types";
import type { QueuedDashboardSave } from "@/views/DashboardApp/DashboardEditorView/DashboardSaveQueue/DashboardSaveQueue";

const doubles = vi.hoisted(() => {
  return {
    getById: vi.fn(),
    saveIfUnchangedAsync: vi.fn(),
    notifyError: vi.fn(),
    notifySuccess: vi.fn(),
  };
});

/** Dependency doubles shared with the edit-route regression suite. */
export const { getById, saveIfUnchangedAsync, notifyError, notifySuccess } =
  doubles;

vi.mock(
  "@/clients/dashboards/saveDashboardIfUnchanged/saveDashboardIfUnchanged",
  () => {
    return { saveDashboardIfUnchanged: doubles.saveIfUnchangedAsync };
  },
);

vi.mock("@/clients/dashboards/DashboardClient/DashboardClient", () => {
  return {
    DashboardClient: {
      getById: doubles.getById,
      QueryKeys: {
        getAll: () => {
          return ["dashboards"];
        },
        getById: ({ id }: { id: string }) => {
          return ["dashboards", id];
        },
      },
    },
  };
});
vi.mock("@/clients/UserClient", () => {
  return {
    UserClient: {
      canAccessResource: async () => {
        return true;
      },
    },
  };
});
vi.mock("@/hooks/permissions/useUserAppRoles/useUserAppRoles", () => {
  return {
    useUserAppRoles: () => {
      return [{ dashboards: "editor" }, false];
    },
  };
});
vi.mock("@/utils/notifications/notify", () => {
  return {
    notifyError: doubles.notifyError,
    notifySuccess: doubles.notifySuccess,
  };
});
vi.mock("@puckeditor/core/puck.css", () => {
  return {};
});
vi.mock(
  "@/views/DashboardApp/AvaPage/utils/DashboardColumnBindingPreparation/DashboardColumnBindingPreparation",
  () => {
    return {
      DashboardColumnBindingPreparation: {
        prepareDocument: async ({ data }: { data: AvaPageData }) => {
          return data;
        },
      },
    };
  },
);
vi.mock(
  "@/views/DashboardApp/DashboardEditorView/useDashboardPuckConfig/useDashboardPuckConfig",
  () => {
    return {
      useDashboardPuckConfig: () => {
        return {};
      },
      getDashboardTitleFromPuckData: (data: AvaPageData) => {
        return data.root.props?.title;
      },
    };
  },
);
vi.mock(
  "@/views/DashboardApp/AvaPage/utils/getAvaPageMetadataFromDashboard/getAvaPageMetadataFromDashboard",
  () => {
    return {
      getAvaPageMetadataFromDashboard: () => {
        return {};
      },
    };
  },
);
vi.mock("@/views/DashboardApp/AvaPage/utils/upgradeAvaPageData", () => {
  return {
    upgradeAvaPageData: <T>(data: T) => {
      return data;
    },
  };
});
vi.mock(
  "@/views/DashboardApp/AvaPage/migrations/getVersionFromAvaPageData",
  () => {
    return {
      getVersionFromAvaPageData: () => {
        return 1;
      },
    };
  },
);
vi.mock(
  "@/views/DashboardApp/DashboardEditorView/DashboardEditorContent",
  async () => {
    const { DashboardEditorReentryContent } =
      await import("./DashboardEditorReentryContent");
    return { DashboardEditorContent: DashboardEditorReentryContent };
  },
);

/** Dashboard owned by the edit-route regression store. */
export const DASHBOARD_ID =
  "22222222-2222-4222-8222-222222222222" as Dashboard.Id;
/** Route used when leaving and reopening the regression editor. */
export const EDIT_PATH = `/test-workspace/dashboards/edit/${DASHBOARD_ID}`;

type ReentryDeferred<T> = {
  promise: Promise<T>;
  resolve: (value: T) => void;
  reject: (error: Error) => void;
};

/** A controllable row or write promise for the edit-route regressions. */
export function createReentryDeferred<T>(): ReentryDeferred<T> {
  let resolve!: (value: T) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<T>((settle, fail) => {
    resolve = settle;
    reject = fail;
  });
  return { promise, resolve, reject };
}

type DashboardRowWrite = {
  name?: string;
  config?: Dashboard.T["config"];
};

type ReentryStore = {
  read: () => Dashboard.T;
  pending: Array<ReentryDeferred<Dashboard.T>>;
  addExternalBlock: () => Dashboard.T;
  replace: (dashboard: Dashboard.T) => void;
  attempts: Array<Parameters<QueuedDashboardSave["saveIfUnchangedAsync"]>[0]>;
};

function _appendExternalBlock(options: {
  read: () => Dashboard.T;
  write: (data: DashboardRowWrite) => Dashboard.T;
}): Dashboard.T {
  const data = options.read().config as AvaPageData;
  return options.write({
    config: {
      ...data,
      content: [
        {
          type: "HeadingBlock",
          props: { id: "block-A", text: "A", level: 2, align: "left" },
        },
      ],
    } as Dashboard.T["config"],
  });
}

function _matchesReentryVersion(options: {
  row: Dashboard.T;
  expected: Parameters<
    QueuedDashboardSave["saveIfUnchangedAsync"]
  >[0]["expectedVersion"];
}): boolean {
  const { row, expected } = options;
  return (
    expected.updatedAt === row.updatedAt &&
    expected.snapshotRevision === row.snapshotRevision &&
    expected.snapshotTransitionKind === row.snapshotTransitionKind &&
    expected.snapshotTransitionRevision === row.snapshotTransitionRevision
  );
}

type InstallReentryPersistenceOptions = {
  read: ReentryStore["read"];
  write: (data: DashboardRowWrite) => Dashboard.T;
  pending: ReentryStore["pending"];
  attempts: ReentryStore["attempts"];
  settlesImmediately: boolean;
};

function _installReentryPersistence(
  options: InstallReentryPersistenceOptions,
): void {
  const { read, write, pending, attempts, settlesImmediately } = options;
  getById.mockImplementation(async () => {
    return read();
  });
  saveIfUnchangedAsync.mockImplementation(
    (args: Parameters<QueuedDashboardSave["saveIfUnchangedAsync"]>[0]) => {
      attempts.push(structuredClone(args));
      const deferred = createReentryDeferred<Dashboard.T>();
      pending.push(deferred);
      if (settlesImmediately) {
        deferred.resolve(read());
      }
      return deferred.promise.then(() => {
        const row = read();
        if (!_matchesReentryVersion({ row, expected: args.expectedVersion })) {
          return undefined;
        }
        return write({ name: args.name, config: args.config });
      });
    },
  );
}

/**
 * Creates versioned rows and controlled saves for edit-route regressions.
 * With `settlesImmediately`, each save commits or is refused on its own, for
 * tests that do not control when a save lands.
 */
export function createReentryStore(
  options: Readonly<{ settlesImmediately?: boolean }> = {},
): ReentryStore {
  let row = {
    ...DashboardEditorTestFixtures._makeDashboard(),
    id: DASHBOARD_ID,
    name: "Initial",
    config: { root: { props: { title: "Initial" } }, content: [] },
    updatedAt: "2026-12-21T00:00:00.000001Z",
  } as Dashboard.T;
  const pending: Array<ReentryDeferred<Dashboard.T>> = [];
  const attempts: ReentryStore["attempts"] = [];
  const read = () => {
    return structuredClone(row);
  };
  const write = (data: DashboardRowWrite) => {
    row = {
      ...row,
      ...data,
      updatedAt: new Date(Date.parse(row.updatedAt) + 1).toISOString(),
    };
    return read();
  };
  _installReentryPersistence({
    read,
    write,
    pending,
    attempts,
    settlesImmediately: options.settlesImmediately ?? false,
  });
  const addExternalBlock = () => {
    return _appendExternalBlock({ read, write });
  };
  return {
    read,
    pending,
    attempts,
    addExternalBlock,
    replace: (dashboard) => {
      row = structuredClone(dashboard);
    },
  };
}

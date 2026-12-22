import { camelCaseKeysDeep } from "@avandar/utils";
import { QueryClient } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { saveDashboardEdit } from "@/clients/dashboards/agentDashboards/agentDashboards";
import { upgradeAvaPageData } from "@/views/DashboardApp/AvaPage/utils/upgradeAvaPageData";
import {
  enqueueDashboardSave,
  resetDashboardSaveQueuesForTest,
  waitForPendingDashboardSaves,
} from "@/views/DashboardApp/DashboardEditorView/dashboardSaveQueue";
import type { Dashboard } from "$/models/Dashboard/Dashboard";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { AvaPageData } from "@/views/DashboardApp/AvaPage/AvaPage.types";
import type { QueuedDashboardSave } from "@/views/DashboardApp/DashboardEditorView/dashboardSaveQueue";

const { getById, updateIfUnchanged, prepareDocument } = vi.hoisted(() => {
  return {
    getById: vi.fn(),
    updateIfUnchanged: vi.fn(),
    prepareDocument: vi.fn(),
  };
});

vi.mock("@/clients/dashboards/DashboardClient/DashboardClient", () => {
  return {
    DashboardClient: {
      getById,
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
vi.mock("@/clients/dashboards/updateDashboardRowIfUnchanged", () => {
  return { updateDashboardRowIfUnchanged: updateIfUnchanged };
});
vi.mock("$/db/supabase/AvaSupabase", () => {
  return {
    AvaSupabase: {
      db: () => {
        return {};
      },
    },
  };
});
vi.mock("@/config/AvaQueryClient", () => {
  return { AvaQueryClient: { invalidateQueries: async () => {} } };
});
vi.mock("@/utils/notifications/notify", () => {
  return { notifySuccess: () => {} };
});
vi.mock(
  "@/views/DashboardApp/AvaPage/utils/DashboardColumnBindingPreparation/DashboardColumnBindingPreparation",
  () => {
    return { DashboardColumnBindingPreparation: { prepareDocument } };
  },
);
vi.mock(
  "@/views/DashboardApp/DashboardEditorView/useDashboardPuckConfig/useDashboardPuckConfig",
  () => {
    return {
      getDashboardTitleFromPuckData: (data: AvaPageData) => {
        return data.root.props?.title;
      },
    };
  },
);

const DASHBOARD_ID = "22222222-2222-4222-8222-222222222222" as Dashboard.Id;
const WORKSPACE_ID = "11111111-1111-4111-8111-111111111111" as Workspace.Id;

function _deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((settle) => {
    resolve = settle;
  });
  return { promise, resolve };
}

function _page(options: {
  title: string;
  ids?: readonly string[];
}): AvaPageData {
  return upgradeAvaPageData({
    root: { props: { title: options.title } },
    content: (options.ids ?? []).map((id) => {
      return {
        type: "HeadingBlock" as const,
        props: { id, text: id, level: 2 as const, align: "left" as const },
      };
    }),
  });
}

function _store() {
  let revision = 0;
  let row = createPartialDoubleForTest<Dashboard.T>({
    id: DASHBOARD_ID,
    workspaceId: WORKSPACE_ID,
    name: "Initial",
    config: _page({ title: "Initial" }),
    updatedAt: "2026-12-21T00:00:00.000Z",
  });
  const read = () => {
    return structuredClone(row);
  };
  const write = (data: { name?: string; config?: Dashboard.T["config"] }) => {
    revision += 1;
    row = {
      ...row,
      ...data,
      updatedAt: `2026-12-21T00:00:${String(revision).padStart(2, "0")}.000Z`,
    };
    return read();
  };
  const conditional = async (options: {
    dashboard: Dashboard.T;
    dbUpdate: Dashboard.T<"DBUpdate">;
  }) => {
    if (options.dashboard.updatedAt !== row.updatedAt) {
      return undefined;
    }
    return write(camelCaseKeysDeep(options.dbUpdate) as Dashboard.T<"Update">);
  };
  getById.mockImplementation(async () => {
    return read();
  });
  updateIfUnchanged.mockImplementation(conditional);
  const saveAsync: QueuedDashboardSave["saveAsync"] = async ({ data }) => {
    return write(data);
  };
  return { read, write, conditional, saveAsync };
}

type EnqueueEditorSaveOptions = {
  store: ReturnType<typeof _store>;
  seed: Dashboard.T;
  data: AvaPageData;
  saveAsync?: QueuedDashboardSave["saveAsync"];
  onError?: (error: unknown) => void;
};

function _enqueueEditorSave(options: EnqueueEditorSaveOptions): void {
  const entry = {
    workspaceId: WORKSPACE_ID,
    dashboardId: DASHBOARD_ID,
    dashboardTitle: options.seed.name,
    conflictMessage: "The dashboard changed",
    seedVersion: {
      updatedAt: options.seed.updatedAt,
      snapshotRevision: options.seed.snapshotRevision,
      snapshotTransitionKind: options.seed.snapshotTransitionKind,
      snapshotTransitionRevision: options.seed.snapshotTransitionRevision,
    },
    savedData: options.data,
    epoch: 1,
    savedMessage: "Saved",
    queryClient: new QueryClient(),
    saveAsync: options.saveAsync ?? options.store.saveAsync,
    dispatch: createPartialDoubleForTest<QueuedDashboardSave["dispatch"]>({
      markSaved: vi.fn(),
      markSaveFailed: vi.fn(),
    }),
    onError: options.onError ?? vi.fn(),
    isCurrentVisit: () => {
      return false;
    },
  };
  enqueueDashboardSave(entry);
}

function _saveCard() {
  return saveDashboardEdit({
    workspaceId: WORKSPACE_ID,
    dashboardId: DASHBOARD_ID,
    edit: {
      kind: "insert",
      item: _page({ title: "Initial", ids: ["card-block"] }).content[0]!,
      placement: { edge: "bottom", fallback: false },
    },
    isCurrent: () => {
      return true;
    },
    isEditing: () => {
      return false;
    },
  });
}

beforeEach(() => {
  resetDashboardSaveQueuesForTest();
  prepareDocument.mockImplementation(async ({ data }) => {
    return data;
  });
});

afterEach(() => {
  resetDashboardSaveQueuesForTest();
  vi.resetAllMocks();
});

describe("card and editor saves against the same persisted dashboard", () => {
  it("keeps a committed card block when a cached editor saves its older seed", async () => {
    const store = _store();
    const cardReachedWrite = _deferred<void>();
    const releaseCard = _deferred<void>();
    updateIfUnchanged.mockImplementationOnce(async (options) => {
      cardReachedWrite.resolve();
      await releaseCard.promise;
      return store.conditional(options);
    });
    const card = _saveCard();
    await cardReachedWrite.promise;
    const staleSeed = await getById({ id: DASHBOARD_ID });
    releaseCard.resolve();
    expect(await card).toEqual({ kind: "saved" });

    const onError = vi.fn();
    _enqueueEditorSave({
      store,
      seed: staleSeed,
      data: _page({ title: "Editor title" }),
      onError,
    });
    await waitForPendingDashboardSaves(DASHBOARD_ID);

    expect((store.read().config as AvaPageData).content).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          props: expect.objectContaining({ id: "card-block" }),
        }),
      ]),
    );
    expect(onError).toHaveBeenCalledWith(expect.any(Error));
  });

  it("re-waits for an editor save queued during the first card conflict", async () => {
    const store = _store();
    const firstSeed = store.read();
    const firstEditorWrite = _deferred<void>();
    const releaseFirstEditor = _deferred<void>();
    _enqueueEditorSave({
      store,
      seed: firstSeed,
      data: _page({ title: "First editor", ids: ["editor-first"] }),
      saveAsync: async (args) => {
        firstEditorWrite.resolve();
        await releaseFirstEditor.promise;
        return store.saveAsync(args);
      },
    });
    await firstEditorWrite.promise;
    const conflict = _deferred<void>();
    const releaseConflict = _deferred<void>();
    const secondEditorWrite = _deferred<void>();
    const releaseSecondEditor = _deferred<void>();
    updateIfUnchanged.mockImplementationOnce(async () => {
      conflict.resolve();
      await releaseConflict.promise;
      return undefined;
    });
    const card = _saveCard();
    await Promise.resolve();
    expect(updateIfUnchanged).not.toHaveBeenCalled();
    releaseFirstEditor.resolve();
    await conflict.promise;

    const secondSeed = store.read();
    _enqueueEditorSave({
      store,
      seed: secondSeed,
      data: _page({
        title: "Second editor",
        ids: ["editor-first", "editor-second"],
      }),
      saveAsync: async (args) => {
        secondEditorWrite.resolve();
        await releaseSecondEditor.promise;
        return store.saveAsync(args);
      },
    });
    releaseConflict.resolve();
    await secondEditorWrite.promise;
    let cardSettled = false;
    void card.then(() => {
      cardSettled = true;
    });
    await new Promise((resolve) => {
      return setTimeout(resolve, 0);
    });
    expect(cardSettled).toBe(false);
    expect(updateIfUnchanged).toHaveBeenCalledTimes(1);

    releaseSecondEditor.resolve();
    expect(await card).toEqual({ kind: "saved" });
    await waitForPendingDashboardSaves(DASHBOARD_ID);
    expect(store.read().name).toBe("Second editor");
    expect(
      (store.read().config as AvaPageData).content.map((item) => {
        return item.props.id;
      }),
    ).toEqual(["editor-first", "editor-second", "card-block"]);
  });

  it("keeps loader waits pending while only a card write is in flight", async () => {
    const store = _store();
    const cardReachedWrite = _deferred<void>();
    const releaseCard = _deferred<void>();
    updateIfUnchanged.mockImplementationOnce(async (options) => {
      cardReachedWrite.resolve();
      await releaseCard.promise;
      return store.conditional(options);
    });
    const card = _saveCard();
    await cardReachedWrite.promise;
    let loaderSettled = false;
    const loader = waitForPendingDashboardSaves(DASHBOARD_ID).then(() => {
      loaderSettled = true;
      return getById({ id: DASHBOARD_ID });
    });
    await new Promise((resolve) => {
      return setTimeout(resolve, 0);
    });
    expect(loaderSettled).toBe(false);
    releaseCard.resolve();
    expect(await card).toEqual({ kind: "saved" });
    const loadedRow = await loader;
    expect((loadedRow.config as AvaPageData).content[0]?.props.id).toBe(
      "card-block",
    );
    expect(loaderSettled).toBe(true);
  });

  it("returns editor without a persisted write when the target editor is open", async () => {
    const store = _store();
    expect(
      await saveDashboardEdit({
        workspaceId: WORKSPACE_ID,
        dashboardId: DASHBOARD_ID,
        edit: { kind: "rename", title: "Editor title" },
        isCurrent: () => {
          return true;
        },
        isEditing: () => {
          return true;
        },
      }),
    ).toEqual({ kind: "editor" });
    expect(updateIfUnchanged).not.toHaveBeenCalled();
    expect(store.read().name).toBe("Initial");
    await waitForPendingDashboardSaves(DASHBOARD_ID);
  });
});

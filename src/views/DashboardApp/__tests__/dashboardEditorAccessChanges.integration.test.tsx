import "./DashboardEditorReentry.setup";
import { prop } from "@avandar/utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, screen, waitFor } from "@/test-utils";
import { DashboardSaveQueue } from "@/views/DashboardApp/DashboardEditorView/DashboardSaveQueue/DashboardSaveQueue";
import {
  createReentryStore,
  DASHBOARD_ID,
  getById,
  notifyError,
  saveIfUnchangedAsync,
} from "./DashboardEditorReentry.fixtures";
import {
  clickReentryAction as _click,
  leaveReentryRoute as _leave,
  reenterReentryRoute as _reenter,
  renderReentryRoute as _render,
} from "./DashboardEditorReentryRouter.fixtures";
import type { Dashboard } from "$/models/Dashboard/Dashboard";
import type { AvaPageData } from "@/views/DashboardApp/AvaPage/AvaPage.types";

type Store = ReturnType<typeof createReentryStore>;

const PUBLISHED = {
  visibility: "workspace",
  snapshotRevision: "55555555-5555-4555-8555-555555555555",
} as const;
const DRAFT = { visibility: "draft", snapshotRevision: undefined } as const;

beforeEach(() => {
  DashboardSaveQueue.resetDashboardSaveQueuesForTest();
});
afterEach(() => {
  DashboardSaveQueue.resetDashboardSaveQueuesForTest();
  vi.resetAllMocks();
});

/** Commits a sharing change, which advances the row version like any write. */
function _changeAccess(options: {
  store: Store;
  access: Partial<Dashboard.T>;
}): void {
  const { store, access } = options;
  const row = store.read();
  store.replace({
    ...row,
    ...access,
    updatedAt: new Date(Date.parse(row.updatedAt) + 1).toISOString(),
  });
}

async function _save(): Promise<void> {
  _click("Save");
  await act(async () => {
    await DashboardSaveQueue.waitForPendingDashboardSaves(DASHBOARD_ID);
  });
}

function _getBlockIds(store: Store): unknown[] {
  return (store.read().config as AvaPageData).content.map(prop("props.id"));
}

function _expectConflict(): void {
  expect(notifyError).toHaveBeenLastCalledWith(
    expect.stringContaining("Copy your changes"),
  );
  expect(screen.getByTestId("unsaved")).toHaveTextContent("true");
}

describe("dashboard editor saves after a sharing change", () => {
  it.each([
    { change: "publishing", before: DRAFT, after: PUBLISHED },
    { change: "unpublishing", before: PUBLISHED, after: DRAFT },
    {
      change: "restricting general access",
      before: { isRestricted: false },
      after: { isRestricted: true },
    },
  ])(
    "saves later edits after $change and keeps the new access",
    async ({ before, after }) => {
      const store = createReentryStore({ settlesImmediately: true });
      store.replace({ ...store.read(), ...before });
      await _render();
      _click("Rename");
      await _save();
      _changeAccess({ store, access: after });
      _click("Add block");
      await _save();
      expect(notifyError).not.toHaveBeenCalled();
      expect(_getBlockIds(store)).toEqual(["block-A"]);
      expect(store.read()).toMatchObject(after);
      expect(screen.getByTestId("unsaved")).toHaveTextContent("false");
      _click("Add block");
      await _save();
      expect(_getBlockIds(store)).toEqual(["block-A", "block-B"]);
      expect(store.read()).toMatchObject(after);
    },
  );

  it("saves edits made before general access changed and keeps the new access", async () => {
    const store = createReentryStore({ settlesImmediately: true });
    await _render();
    _click("Add block");
    _changeAccess({ store, access: { isRestricted: true } });
    await _save();
    expect(notifyError).not.toHaveBeenCalled();
    expect(_getBlockIds(store)).toEqual(["block-A"]);
    expect(store.read().isRestricted).toBe(true);
  });

  it("saves when access changes again while the save is retried", async () => {
    const store = createReentryStore({ settlesImmediately: true });
    await _render();
    _click("Add block");
    _changeAccess({ store, access: { isRestricted: true } });
    getById.mockImplementationOnce(async () => {
      const row = store.read();
      _changeAccess({ store, access: { isRestricted: false } });
      return row;
    });
    await _save();
    expect(notifyError).not.toHaveBeenCalled();
    expect(_getBlockIds(store)).toEqual(["block-A"]);
    expect(store.read().isRestricted).toBe(false);
  });

  it("refuses to overwrite a teammate's block saved before this editor published", async () => {
    const store = createReentryStore({ settlesImmediately: true });
    await _render();
    store.addExternalBlock();
    _changeAccess({ store, access: PUBLISHED });
    _click("Rename");
    await _save();
    _expectConflict();
    expect(_getBlockIds(store)).toEqual(["block-A"]);
    expect(store.read()).toMatchObject({ name: "Initial", ...PUBLISHED });
  });

  it("refuses to overwrite a title saved by a second tab before a sharing change", async () => {
    const store = createReentryStore({ settlesImmediately: true });
    await _render();
    store.replace({ ...store.read(), name: "Second tab title" });
    _changeAccess({ store, access: { isRestricted: true } });
    _click("Add block");
    await _save();
    _expectConflict();
    expect(store.read().name).toBe("Second tab title");
    expect(_getBlockIds(store)).toEqual([]);
  });

  it("keeps a failed save retryable after a sharing change and reopening", async () => {
    const store = createReentryStore({ settlesImmediately: true });
    const router = await _render();
    _click("Add block");
    saveIfUnchangedAsync.mockRejectedValueOnce(new Error("Offline"));
    await _save();
    _changeAccess({ store, access: { isRestricted: true } });
    await _leave(router);
    await _reenter(router);
    await waitFor(() => {
      expect(router.state.status).toBe("idle");
    });
    expect(screen.getByTestId("content-count")).toHaveTextContent("1");
    await _save();
    expect(_getBlockIds(store)).toEqual(["block-A"]);
    expect(store.read().isRestricted).toBe(true);
  });

  it("does not remount the editor when a reload only brings a sharing change", async () => {
    const store = createReentryStore({ settlesImmediately: true });
    const router = await _render();
    _click("Add block");
    await _save();
    const revision = screen.getByTestId("editor-revision").textContent;
    _changeAccess({ store, access: PUBLISHED });
    await act(async () => {
      await router.invalidate();
    });
    expect(screen.getByTestId("editor-revision").textContent).toBe(revision);
  });
});

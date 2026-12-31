import "./DashboardEditorReentry.setup";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, screen } from "@/test-utils";
import { DashboardSaveQueue } from "@/views/DashboardApp/DashboardEditorView/DashboardSaveQueue/DashboardSaveQueue";
import { createReentryStore } from "./DashboardEditorReentry.fixtures";
import {
  clickReentryAction as _click,
  renderReentryRoute as _render,
  settleReentrySave as _settle,
  waitForReentrySave as _wait,
} from "./DashboardEditorReentryRouter.fixtures";

afterEach(() => {
  DashboardSaveQueue.resetDashboardSaveQueuesForTest();
  vi.resetAllMocks();
});
beforeEach(() => {
  DashboardSaveQueue.resetDashboardSaveQueuesForTest();
});

async function _reload(
  router: Awaited<ReturnType<typeof _render>>,
): Promise<void> {
  await act(async () => {
    await router.invalidate();
  });
}

function _seed(): Record<string, unknown> {
  return JSON.parse(screen.getByTestId("seed-version").textContent ?? "{}");
}

describe("monotonic dashboard row seeds through the edit route", () => {
  it.each([
    {
      initial: "2026-12-21T00:00:00Z",
      incoming: "2026-12-21T00:00:00.123456Z",
      newer: true,
    },
    {
      initial: "2026-12-21T00:00:00.123456Z",
      incoming: "2026-12-21T00:00:00Z",
      newer: false,
    },
    {
      initial: "2026-12-21T00:00:00.123455Z",
      incoming: "2026-12-21T00:00:00.123456Z",
      newer: true,
    },
    {
      initial: "2026-12-21T00:00:00.9Z",
      incoming: "2026-12-21T00:00:00.10Z",
      newer: false,
    },
    {
      initial: "2026-12-21T00:00:00Z",
      incoming: "2026-12-20T19:00:00.000001-05:00",
      newer: true,
    },
  ])(
    "keeps the newer microsecond instant for $initial then $incoming",
    async ({ initial, incoming, newer }) => {
      const store = createReentryStore();
      store.replace({ ...store.read(), updatedAt: initial });
      const router = await _render();
      const revision = screen.getByTestId("editor-revision").textContent;
      store.replace({
        ...store.read(),
        updatedAt: incoming,
        name: "Loaded title",
      });
      await _reload(router);
      expect(screen.getByTestId("title")).toHaveTextContent(
        newer ? "Loaded title" : "Initial",
      );
      expect(_seed().updatedAt).toBe(newer ? incoming : initial);
      expect(screen.getByTestId("unsaved")).toHaveTextContent("false");
      if (!newer) {
        expect(screen.getByTestId("editor-revision").textContent).toBe(
          revision,
        );
      } else {
        _click("Rename");
        _click("Save");
        await _wait({ store, count: 1 });
        await _settle({ store, index: 0 });
        expect(store.attempts[0]?.expectedVersion.updatedAt).toBe(incoming);
        expect(store.read().name).toBe("Editor title");
      }
    },
  );

  it.each([
    { snapshotRevision: "55555555-5555-4555-8555-555555555555" },
    { snapshotTransitionKind: "publish" as const },
    { snapshotTransitionRevision: "66666666-6666-4666-8666-666666666666" },
  ])(
    "reseeds an equal-instant snapshot transition: %j",
    async (snapshotFields) => {
      const store = createReentryStore();
      store.replace({ ...store.read(), updatedAt: "2026-12-21T00:00:00Z" });
      const router = await _render();
      store.replace({
        ...store.read(),
        ...snapshotFields,
        name: "Snapshot title",
        updatedAt: "2026-12-21T00:00:00.000000Z",
      });
      await _reload(router);
      expect(screen.getByTestId("title")).toHaveTextContent("Snapshot title");
      expect(_seed()).toMatchObject(snapshotFields);
      const revision = screen.getByTestId("editor-revision").textContent;
      // Equivalent instant and identical snapshot fields never reseed again.
      store.replace({
        ...store.read(),
        name: "Must stay ignored",
        updatedAt: "2026-12-21T00:00:00Z",
      });
      await _reload(router);
      expect(screen.getByTestId("title")).toHaveTextContent("Snapshot title");
      expect(screen.getByTestId("editor-revision").textContent).toBe(revision);
      expect(screen.getByTestId("unsaved")).toHaveTextContent("false");
      // Restore the actual stored spelling for the exact save-time predicate.
      store.replace({
        ...store.read(),
        updatedAt: "2026-12-21T00:00:00.000000Z",
      });
      _click("Rename");
      _click("Save");
      await _wait({ store, count: 1 });
      await _settle({ store, index: 0 });
      expect(store.attempts[0]?.expectedVersion).toMatchObject({
        ...snapshotFields,
        updatedAt: "2026-12-21T00:00:00.000000Z",
      });
      expect(store.read().name).toBe("Editor title");
    },
  );
});

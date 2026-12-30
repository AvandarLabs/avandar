import { afterEach, describe, expect, it, vi } from "vitest";
import { saveDashboardIfUnchanged } from "@/clients/dashboards/saveDashboardIfUnchanged/saveDashboardIfUnchanged";
import {
  makeConditionalSaveBoundary,
  makeConditionalSaveRow,
} from "./saveDashboardIfUnchanged.fixtures";
import type { Dashboard } from "$/models/Dashboard/Dashboard";

const doubles = vi.hoisted(() => {
  return { db: vi.fn(), query: vi.fn(), isDesktop: vi.fn() };
});
vi.mock("$/db/supabase/AvaSupabase", () => {
  return { AvaSupabase: { db: doubles.db } };
});
vi.mock("$/platform/isDesktop", () => {
  return { isDesktop: doubles.isDesktop };
});
vi.mock("$/RdbCrudClient/ipcSqliteTransport", () => {
  return { ipcSqliteTransport: { query: doubles.query } };
});

afterEach(() => {
  vi.resetAllMocks();
});

function _options(): Parameters<typeof saveDashboardIfUnchanged>[0] {
  return {
    dashboardId: "22222222-2222-4222-8222-222222222222" as Dashboard.Id,
    expectedVersion: {
      updatedAt: "2026-12-21T00:00:00.000001Z",
      snapshotRevision: undefined,
      snapshotTransitionKind: undefined,
      snapshotTransitionRevision: undefined,
    },
    name: "Editor title",
    config: { root: { props: { title: "Editor title" } }, content: [] },
  };
}

describe.each([false, true])(
  "conditional editor persistence, desktop=%s",
  (desktop) => {
    const _boundary = () => {
      const boundary = makeConditionalSaveBoundary();
      doubles.db.mockReturnValue(boundary.dbClient);
      doubles.isDesktop.mockReturnValue(desktop);
      doubles.query.mockImplementation(boundary.sqliteQuery);
      return boundary;
    };

    it.each([
      { updated_at: "2026-12-21T00:00:00.000002Z" },
      { snapshot_revision: "55555555-5555-4555-8555-555555555555" },
      { snapshot_transition_kind: "publish" },
      { snapshot_transition_revision: "66666666-6666-4666-8666-666666666666" },
    ])(
      "preserves an independent block when commit-time version changes: %j",
      async (changedVersion) => {
        const boundary = _boundary();
        const saving = saveDashboardIfUnchanged(_options());
        await boundary.started;
        const config = {
          root: { props: { title: "Initial" } },
          content: [{ type: "HeadingBlock", props: { id: "external-block" } }],
        };
        boundary.replace({
          ...makeConditionalSaveRow(),
          ...changedVersion,
          config,
        });
        boundary.release();
        expect(await saving).toBeUndefined();
        expect(boundary.read()?.config).toEqual(config);
        expect(boundary.read()?.name).toBe("Initial");
        if (desktop) {
          expect(boundary.fetch).not.toHaveBeenCalled();
          expect(doubles.db).not.toHaveBeenCalled();
        } else {
          expect(boundary.sqliteQuery).not.toHaveBeenCalled();
        }
      },
    );

    it("returns the parsed saved document and advanced version while preserving snapshot columns", async () => {
      const boundary = _boundary();
      const snapshot = "55555555-5555-4555-8555-555555555555";
      boundary.replace({
        ...makeConditionalSaveRow(),
        snapshot_revision: snapshot,
      });
      boundary.release();
      const options = _options();
      options.expectedVersion.snapshotRevision = snapshot;
      const saved = await saveDashboardIfUnchanged(options);
      expect(saved).toMatchObject({
        name: "Editor title",
        config: options.config,
        snapshotRevision: snapshot,
        isPublic: false,
      });
      expect(saved?.updatedAt).not.toBe(options.expectedVersion.updatedAt);
      expect(await saveDashboardIfUnchanged(options)).toBeUndefined();
    });

    it("returns no row when the dashboard was deleted before commit", async () => {
      const boundary = _boundary();
      const saving = saveDashboardIfUnchanged(_options());
      await boundary.started;
      boundary.replace(undefined);
      boundary.release();
      expect(await saving).toBeUndefined();
      expect(boundary.read()).toBeUndefined();
    });
  },
);

import { describe, expect, it } from "vitest";
import { waitFor } from "@/test-utils";
import { DashboardEditorTestFixtures } from "./DashboardEditorTestFixtures";
import {
  addBlock,
  clickSave,
  saveControl,
} from "./DashboardEditorView.save.fixtures";
import type { Dashboard } from "$/models/Dashboard/Dashboard";

const { DashboardEditorView } =
  await import("@/views/DashboardApp/DashboardEditorView/DashboardEditorView");

const { renderWithProviders, _makeDashboard } = DashboardEditorTestFixtures;

describe("dashboard save ordering", () => {
  it("saves an edit from the dashboard it began with when the route refreshes", async () => {
    const opened = _makeDashboard();
    const view = renderWithProviders(
      <DashboardEditorView dashboard={opened} workspaceSlug="test" />,
    );
    addBlock();
    view.rerender(
      <DashboardEditorView
        dashboard={{
          ...opened,
          name: "Renamed by a colleague",
          updatedAt: "2026-11-02T10:00:00.000Z",
        }}
        workspaceSlug="test"
      />,
    );
    clickSave();
    await waitFor(() => {
      return expect(saveControl.sent).toEqual([1]);
    });
    expect(saveControl.from).toEqual([opened]);
  });

  it("saves another dashboard from the one that was opened last", async () => {
    const view = renderWithProviders(
      <DashboardEditorView dashboard={_makeDashboard()} workspaceSlug="test" />,
    );
    const other = {
      ..._makeDashboard(),
      id: "22222222-2222-4222-8222-222222222222" as Dashboard.Id,
    };
    view.rerender(
      <DashboardEditorView dashboard={other} workspaceSlug="test" />,
    );
    addBlock();
    clickSave();
    await waitFor(() => {
      return expect(saveControl.sent).toEqual([1]);
    });
    expect(saveControl.from).toEqual([other]);
  });
});

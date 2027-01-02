import { describe, expect, it } from "vitest";
import { act, screen, waitFor } from "@/test-utils";
import { DashboardEditorTestFixtures } from "./DashboardEditorTestFixtures";
import {
  addBlock,
  clickSave,
  saveControl,
} from "./DashboardEditorView.save.fixtures";

const { DashboardEditorView } =
  await import("@/views/DashboardApp/DashboardEditorView/DashboardEditorView");

const { renderWithProviders, _makeDashboard } = DashboardEditorTestFixtures;

function savedConfig() {
  return JSON.parse(
    screen.getByTestId("dashboard-share-button").getAttribute("data-config") ??
      "{}",
  );
}

function _share() {
  return screen.getByTestId("dashboard-share-button");
}

describe("dashboard save ordering", () => {
  it("sends only the newest completed preparation", async () => {
    saveControl.deferPreparation = true;
    renderWithProviders(
      <DashboardEditorView dashboard={_makeDashboard()} workspaceSlug="test" />,
    );
    addBlock();
    clickSave();
    await waitFor(() => {
      return expect(saveControl.preparations).toHaveLength(1);
    });
    addBlock();
    clickSave();
    await waitFor(() => {
      return expect(saveControl.sent).toEqual([2]);
    });
    await act(async () => {
      return saveControl.preparations[0]?.();
    });
    expect(saveControl.sent).toEqual([2]);
    expect(savedConfig().content).toHaveLength(2);
    expect(_share()).toHaveAttribute("data-has-unsaved-changes", "false");
  });

  it.each([false, true])(
    "serializes saves and retains the last successful snapshot (second fails: %s)",
    async (failSecond) => {
      saveControl.deferMutation = true;
      const dashboard = _makeDashboard();
      renderWithProviders(
        <DashboardEditorView dashboard={dashboard} workspaceSlug="test" />,
      );
      addBlock();
      clickSave();
      await waitFor(() => {
        return expect(saveControl.sent).toEqual([1]);
      });
      addBlock();
      clickSave();
      await act(async () => {
        await Promise.resolve();
      });
      expect(saveControl.sent).toEqual([1]);
      expect(saveControl.from).toEqual([dashboard]);
      await act(async () => {
        return saveControl.mutations[0]?.resolve();
      });
      await waitFor(() => {
        return expect(saveControl.sent).toEqual([1, 2]);
      });
      const firstSaved = expect.objectContaining({
        updatedAt: "after save 1",
      });
      expect(saveControl.from[1]).toEqual(firstSaved);
      expect(savedConfig().content).toHaveLength(1);
      expect(_share()).toHaveAttribute("data-has-unsaved-changes", "true");
      await act(async () => {
        return failSecond
          ? saveControl.mutations[1]?.reject()
          : saveControl.mutations[1]?.resolve();
      });
      if (failSecond) {
        expect(savedConfig().content).toHaveLength(1);
        expect(_share()).toHaveAttribute("data-has-unsaved-changes", "true");
        clickSave();
        await waitFor(() => {
          return expect(saveControl.sent).toEqual([1, 2, 2]);
        });
        expect(saveControl.from[2]).toEqual(firstSaved);
        await act(async () => {
          return saveControl.mutations[2]?.resolve();
        });
      }
      await waitFor(() => {
        return expect(_share()).toHaveAttribute(
          "data-has-unsaved-changes",
          "false",
        );
      });
      expect(savedConfig().content).toHaveLength(2);
    },
  );

  it("saves the same field twice in a row from what the server stored first", async () => {
    saveControl.deferMutation = true;
    saveControl.storedConfigChange = { publishing: "removed by the server" };
    renderWithProviders(
      <DashboardEditorView dashboard={_makeDashboard()} workspaceSlug="test" />,
    );
    addBlock();
    clickSave();
    await waitFor(() => {
      return expect(saveControl.sent).toEqual([1]);
    });
    addBlock();
    clickSave();
    await act(async () => {
      return saveControl.mutations[0]?.resolve();
    });
    await waitFor(() => {
      return expect(saveControl.sent).toEqual([1, 2]);
    });
    expect(saveControl.from[1]?.config).toMatchObject({
      content: [expect.anything()],
      publishing: "removed by the server",
    });
  });
});

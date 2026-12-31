import { act } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DashboardSaveQueue } from "@/views/DashboardApp/DashboardEditorView/DashboardSaveQueue/DashboardSaveQueue";
import { createTestDashboard } from "./useDashboardPublishingControl.testFixtures";
import {
  publish,
  renderControl,
  unpublish,
} from "./useDashboardPublishingControlMocks";

const { id: DASHBOARD_ID } = createTestDashboard("draft");

afterEach(() => {
  DashboardSaveQueue.resetDashboardSaveQueuesForTest();
});

describe("useDashboardPublishingControl and editor saves", () => {
  it.each([
    {
      action: "publish",
      visibility: "draft" as const,
      access: "workspace" as const,
      mutation: publish,
    },
    {
      action: "unpublish",
      visibility: "workspace" as const,
      access: "private" as const,
      mutation: unpublish,
    },
  ])(
    "holds an editor save until a running $action has failed",
    async ({ visibility, access, mutation }) => {
      let fail = (): void => {};
      mutation.mockReturnValueOnce(
        new Promise<void>((_resolve, reject) => {
          fail = () => {
            reject(new Error("network unreachable"));
          };
        }),
      );
      const { result } = renderControl({ visibility });
      act(() => {
        result.current.onGeneralAccessChange(access);
      });
      act(() => {
        result.current.onPrimaryAction();
      });
      const saveEditorDocument = vi.fn(async (): Promise<void> => {});
      const saving = DashboardSaveQueue.runDashboardWrite({
        dashboardId: DASHBOARD_ID,
        work: saveEditorDocument,
      });
      await Promise.resolve();
      expect(mutation).toHaveBeenCalledTimes(1);
      expect(saveEditorDocument).not.toHaveBeenCalled();
      fail();
      await saving;
      expect(saveEditorDocument).toHaveBeenCalledTimes(1);
    },
  );

  it("publishes once when Publish is pressed twice during an editor save", async () => {
    let finishSave = (): void => {};
    const saving = DashboardSaveQueue.runDashboardWrite({
      dashboardId: DASHBOARD_ID,
      work: () => {
        return new Promise<void>((resolve) => {
          finishSave = resolve;
        });
      },
    });
    const { result } = renderControl({ visibility: "public" });
    act(() => {
      result.current.onPrimaryAction();
    });
    expect(result.current.isBusy).toBe(true);
    act(() => {
      result.current.onPrimaryAction();
    });
    expect(publish).not.toHaveBeenCalled();
    await act(async () => {
      finishSave();
      await saving;
    });
    expect(publish).toHaveBeenCalledTimes(1);
    expect(result.current.isBusy).toBe(false);
  });
});

await vi.hoisted(async () => {
  await import("./useDashboardPublishingControlMocks");
});

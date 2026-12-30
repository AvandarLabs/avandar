import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DashboardSaveQueue } from "@/views/DashboardApp/DashboardEditorView/DashboardSaveQueue/DashboardSaveQueue";
import { useDashboardPublishingControl } from "@/views/DashboardApp/DashboardShareModal/useDashboardPublishingControl/useDashboardPublishingControl";
import { PublishingControlTestWrapper } from "./PublishingControlTestWrapper";
import { createTestDashboard } from "./useDashboardPublishingControl.testFixtures";

const { publish, unpublish } = vi.hoisted(() => {
  return { publish: vi.fn(), unpublish: vi.fn() };
});

vi.mock("@/clients/dashboards/DashboardClient/DashboardClient", () => {
  return {
    DashboardClient: {
      usePublishDashboard: () => {
        return [Object.assign(publish, { async: publish }), false] as const;
      },
      useUnpublishDashboard: () => {
        return [Object.assign(unpublish, { async: unpublish }), false] as const;
      },
      useValidateDashboardSlug: () => {
        return [vi.fn(), false] as const;
      },
    },
  };
});
vi.mock("@/hooks/workspaces/useCurrentWorkspace", () => {
  return {
    useCurrentWorkspace: () => {
      return { id: "ws-1", slug: "acme", name: "Acme" };
    },
  };
});

afterEach(() => {
  DashboardSaveQueue.resetDashboardSaveQueuesForTest();
});

function _renderControl(visibility: "draft" | "workspace") {
  const dashboard = createTestDashboard(visibility);
  return renderHook(
    () => {
      return useDashboardPublishingControl({
        dashboard,
        onShareableLimitReached: vi.fn(),
      });
    },
    { wrapper: PublishingControlTestWrapper },
  );
}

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
      const { result } = _renderControl(visibility);
      act(() => {
        result.current.onGeneralAccessChange(access);
      });
      act(() => {
        result.current.onPrimaryAction();
      });
      const saveEditorDocument = vi.fn(async (): Promise<void> => {});
      const saving = DashboardSaveQueue.runDashboardWrite({
        dashboardId: createTestDashboard(visibility).id,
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
});

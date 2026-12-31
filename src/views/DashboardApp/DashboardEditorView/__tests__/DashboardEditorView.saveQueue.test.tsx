import "./DashboardEditorView.saveQueue.setup";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@/test-utils";
import { DashboardEditBridge } from "@/views/DashboardApp/DashboardEditorStateManager/DashboardEditBridge";
import { DashboardEditorStateManager } from "@/views/DashboardApp/DashboardEditorStateManager/DashboardEditorStateManager";
import { DashboardSaveQueue } from "@/views/DashboardApp/DashboardEditorView/DashboardSaveQueue/DashboardSaveQueue";
import { DashboardEditorTestFixtures } from "./DashboardEditorTestFixtures";
import {
  pendingSaves,
  saveDashboard,
  storedRows,
} from "./DashboardEditorView.saveQueue.fixtures";
import { resetCurrentPuckMockData } from "./PuckMock.helpers";
import type { Dashboard } from "$/models/Dashboard/Dashboard";
import type { ReactElement } from "react";

vi.mock("@/hooks/permissions/useUserAppRoles/useUserAppRoles", () => {
  return {
    useUserAppRoles: () => {
      return [
        {
          dashboards: "editor",
          data_sources: "viewer",
          data_explorer: "viewer",
          settings: "viewer",
        },
        false,
      ] as const;
    },
  };
});

vi.mock("@puckeditor/core/puck.css", () => {
  return {};
});

vi.mock("@puckeditor/core", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@puckeditor/core")>();
  const { PuckMock } = await import("./PuckMock");
  const { createUsePuckMock } = await import("./PuckMock.helpers");
  return { ...actual, Puck: PuckMock, createUsePuck: createUsePuckMock };
});

vi.mock("@/components/layouts/AppSlate/AppSlate", () => {
  return {
    AppSlate: ({ children }: { children: ReactElement }): ReactElement => {
      return children;
    },
  };
});

vi.mock(
  "@/views/DashboardApp/DashboardShareModal/DashboardShareButton",
  async () => {
    const { createElement } = await import("react");
    return {
      DashboardShareButton: ({
        hasUnsavedChanges,
      }: {
        hasUnsavedChanges: boolean;
      }): ReactElement => {
        return createElement("div", {
          "data-testid": "dashboard-share-button",
          "data-has-unsaved-changes": String(hasUnsavedChanges),
        });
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
      getDashboardTitleFromPuckData: (data: {
        root?: { props?: { title?: string } };
      }): string | undefined => {
        const title = data?.root?.props?.title;
        return typeof title === "string" && title.trim() !== ""
          ? title
          : undefined;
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
    upgradeAvaPageData: <T,>(data: T): T => {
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

vi.mock("@tanstack/react-router", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@tanstack/react-router")>();
  return {
    ...actual,
    useNavigate: () => {
      return vi.fn();
    },
  };
});

const { DashboardEditorView } =
  await import("@/views/DashboardApp/DashboardEditorView/DashboardEditorView");

function _makeDashboard(options: { id: string; name: string }): Dashboard.T {
  const dashboard = {
    ...DashboardEditorTestFixtures._makeDashboard(),
    id: options.id as Dashboard.Id,
    name: options.name,
    config: { root: { props: { title: options.name } }, content: [] },
  };
  storedRows.set(options.id, structuredClone(dashboard));
  return dashboard;
}

function _renderEditor(options: {
  dashboard: Dashboard.T;
  queryClient: QueryClient;
}) {
  return render(
    <QueryClientProvider client={options.queryClient}>
      <DashboardEditorStateManager.Provider>
        <DashboardEditBridge
          pathname={`/test-workspace/dashboards/edit/${options.dashboard.id}`}
        >
          <DashboardEditorView
            dashboard={options.dashboard}
            workspaceSlug="test-workspace"
          />
        </DashboardEditBridge>
      </DashboardEditorStateManager.Provider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  pendingSaves.length = 0;
  saveDashboard.mockClear();
  storedRows.clear();
  resetCurrentPuckMockData();
  DashboardSaveQueue.resetDashboardSaveQueuesForTest();
});

const DASHBOARD_A_ID = "11111111-1111-4111-8111-111111111111";
const DASHBOARD_B_ID = "22222222-2222-4222-8222-222222222222";

describe("DashboardEditorView per-dashboard save serialization", () => {
  it("prevents cross-dashboard writes when navigating A -> B while A's save is pending", async () => {
    const queryClient = new QueryClient();
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");
    const dashboardA = _makeDashboard({ id: DASHBOARD_A_ID, name: "Alpha" });
    const dashboardB = _makeDashboard({ id: DASHBOARD_B_ID, name: "Beta" });

    const view = _renderEditor({ dashboard: dashboardA, queryClient });
    fireEvent.click(screen.getByTestId("puck-add-component"));
    fireEvent.click(screen.getByRole("button", { name: /save/i }));
    await waitFor(() => {
      expect(pendingSaves).toHaveLength(1);
    });
    expect(pendingSaves[0]!.args.id).toBe(DASHBOARD_A_ID);

    // Reuse the same mounted editor for Dashboard B while A is still pending.
    view.rerender(
      <QueryClientProvider client={queryClient}>
        <DashboardEditorStateManager.Provider>
          <DashboardEditBridge
            pathname={`/test-workspace/dashboards/edit/${dashboardB.id}`}
          >
            <DashboardEditorView
              dashboard={dashboardB}
              workspaceSlug="test-workspace"
            />
          </DashboardEditBridge>
        </DashboardEditorStateManager.Provider>
      </QueryClientProvider>,
    );
    fireEvent.click(screen.getByTestId("puck-rename-title"));
    fireEvent.click(screen.getByRole("button", { name: /save/i }));
    await waitFor(() => {
      expect(pendingSaves).toHaveLength(2);
    });
    expect(pendingSaves[1]!.args).toMatchObject({
      id: DASHBOARD_B_ID,
      data: { name: "Solicitudes Fundacion Oli" },
    });

    // Resolve B then A: each writes to its own id and invalidates its own key.
    await act(async () => {
      pendingSaves[1]!.resolve();
      await Promise.resolve();
    });
    await waitFor(() => {
      expect(invalidateSpy).toHaveBeenCalledWith({
        queryKey: ["dashboards", DASHBOARD_B_ID],
      });
      expect(screen.getByTestId("dashboard-share-button")).toHaveAttribute(
        "data-has-unsaved-changes",
        "false",
      );
    });

    await act(async () => {
      pendingSaves[0]!.resolve();
      await Promise.resolve();
    });
    await waitFor(() => {
      expect(invalidateSpy).toHaveBeenCalledWith({
        queryKey: ["dashboards", DASHBOARD_A_ID],
      });
    });
    expect(saveDashboard).toHaveBeenCalledTimes(2);
    expect(saveDashboard.mock.calls[0]![0].id).toBe(DASHBOARD_A_ID);
    expect(saveDashboard.mock.calls[1]![0].id).toBe(DASHBOARD_B_ID);
  });

  it("serializes rapid saves, drains after rejection, and recovers", async () => {
    const queryClient = new QueryClient();
    const dashboardA = _makeDashboard({ id: DASHBOARD_A_ID, name: "Alpha" });
    _renderEditor({ dashboard: dashboardA, queryClient });

    fireEvent.click(screen.getByTestId("puck-add-component"));
    fireEvent.click(screen.getByRole("button", { name: /save/i }));
    await waitFor(() => {
      expect(pendingSaves).toHaveLength(1);
    });

    // Clear title while Save #1 is in flight -> Save #2 queues behind #1.
    fireEvent.click(screen.getByTestId("puck-clear-title"));
    fireEvent.click(screen.getByRole("button", { name: /save/i }));
    expect(pendingSaves).toHaveLength(1);

    // Reject Save #1 -> Save #2 drains.
    await act(async () => {
      pendingSaves[0]!.reject(new Error("network blip"));
      await Promise.resolve();
    });
    await waitFor(() => {
      expect(pendingSaves).toHaveLength(2);
    });

    // Reject Save #2 -> dirty stays true, slot resets so Save #3 runs.
    await act(async () => {
      pendingSaves[1]!.reject(new Error("second failure"));
      await Promise.resolve();
    });
    expect(screen.getByTestId("dashboard-share-button")).toHaveAttribute(
      "data-has-unsaved-changes",
      "true",
    );

    fireEvent.click(screen.getByRole("button", { name: /save/i }));
    await waitFor(() => {
      expect(pendingSaves).toHaveLength(3);
    });
    await act(async () => {
      pendingSaves[2]!.resolve();
      await Promise.resolve();
    });
    await waitFor(() => {
      expect(screen.getByTestId("dashboard-share-button")).toHaveAttribute(
        "data-has-unsaved-changes",
        "false",
      );
    });
  });

  it("saves the original dashboard name when the title is cleared", async () => {
    const queryClient = new QueryClient();
    const dashboardA = _makeDashboard({ id: DASHBOARD_A_ID, name: "Alpha" });
    _renderEditor({ dashboard: dashboardA, queryClient });

    fireEvent.click(screen.getByTestId("puck-clear-title"));
    fireEvent.click(screen.getByRole("button", { name: /save/i }));
    await waitFor(() => {
      expect(pendingSaves).toHaveLength(1);
    });
    expect(pendingSaves[0]!.args).toMatchObject({
      id: DASHBOARD_A_ID,
      data: { name: "Alpha" },
    });
  });

  it("saves the last saved name when a renamed title is cleared", async () => {
    const dashboardA = _makeDashboard({ id: DASHBOARD_A_ID, name: "Alpha" });
    _renderEditor({ dashboard: dashboardA, queryClient: new QueryClient() });

    fireEvent.click(screen.getByTestId("puck-rename-title"));
    fireEvent.click(screen.getByRole("button", { name: /save/i }));
    await waitFor(() => {
      expect(pendingSaves).toHaveLength(1);
    });
    await act(async () => {
      pendingSaves[0]!.resolve();
    });
    fireEvent.click(screen.getByTestId("puck-clear-title"));
    fireEvent.click(screen.getByRole("button", { name: /save/i }));
    await waitFor(() => {
      expect(pendingSaves).toHaveLength(2);
    });
    expect(pendingSaves[1]!.args.data.name).toBe("Solicitudes Fundacion Oli");
  });

  it("preserves both the added block and new title when reopening A while Save #1 is pending", async () => {
    const queryClient = new QueryClient();
    const dashboardA = _makeDashboard({ id: DASHBOARD_A_ID, name: "Alpha" });
    const firstView = _renderEditor({ dashboard: dashboardA, queryClient });

    fireEvent.click(screen.getByTestId("puck-add-component"));
    fireEvent.click(screen.getByRole("button", { name: /save/i }));
    await waitFor(() => {
      expect(pendingSaves).toHaveLength(1);
    });
    firstView.unmount();

    // Route/card waiters block until pending save commits.
    let waiterSettled = false;
    const waiter = DashboardSaveQueue.waitForPendingDashboardSaves(
      DASHBOARD_A_ID,
    ).then(() => {
      waiterSettled = true;
    });
    await Promise.resolve();
    expect(waiterSettled).toBe(false);

    // Reopen A with stale prop while Save #1 is pending -> seeds snapshot.
    _renderEditor({ dashboard: dashboardA, queryClient });
    expect(screen.getByTestId("puck-content-count")).toHaveTextContent("1");
    fireEvent.click(screen.getByTestId("puck-rename-title"));
    fireEvent.click(screen.getByRole("button", { name: /save/i }));
    expect(pendingSaves).toHaveLength(1);

    await act(async () => {
      pendingSaves[0]!.resolve();
      await Promise.resolve();
    });
    await waitFor(() => {
      expect(pendingSaves).toHaveLength(2);
    });
    // Final save must retain BOTH the added block AND the new title.
    const finalWrite = pendingSaves[1]!.args;
    expect(finalWrite.id).toBe(DASHBOARD_A_ID);
    expect(finalWrite.data.name).toBe("Solicitudes Fundacion Oli");
    const finalConfig = finalWrite.data.config as { content: unknown[] };
    expect(finalConfig.content).toHaveLength(1);

    await act(async () => {
      pendingSaves[1]!.resolve();
      await waiter;
    });
    expect(waiterSettled).toBe(true);
    await waitFor(() => {
      expect(screen.getByTestId("dashboard-share-button")).toHaveAttribute(
        "data-has-unsaved-changes",
        "false",
      );
    });
  });
});

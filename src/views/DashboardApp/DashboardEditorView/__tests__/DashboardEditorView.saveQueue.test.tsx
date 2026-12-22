import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@/test-utils";
import { DashboardEditorStateManager } from "@/views/DashboardApp/DashboardEditorStateManager/DashboardEditorStateManager";
import { DashboardEditBridge } from "@/views/DashboardApp/DashboardEditorStateManager/DashboardEditBridge";
import {
  resetDashboardSaveQueuesForTest,
  waitForPendingDashboardSaves,
} from "@/views/DashboardApp/DashboardEditorView/dashboardSaveQueue";
import { DashboardEditorTestFixtures } from "./DashboardEditorTestFixtures";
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

type PendingSave = {
  args: { id: string; data: { name: string; config: unknown } };
  resolve: () => void;
  reject: (err: Error) => void;
};

const { pendingSaves, saveDashboard, storedRows } = vi.hoisted(() => {
  return {
    pendingSaves: [] as PendingSave[],
    saveDashboard: vi.fn(),
    storedRows: new Map<string, Dashboard.T>(),
  };
});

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

vi.mock("@/clients/dashboards/DashboardClient/DashboardClient", () => {
  return {
    DashboardClient: {
      getById: async ({ id }: { id: string }) => {
        return storedRows.get(id);
      },
      QueryKeys: {
        getAll: () => {
          return ["dashboards", "all"];
        },
        getById: ({ id }: { id: string }) => {
          return ["dashboards", id];
        },
      },
      useFullDelete: () => {
        return [vi.fn(), false];
      },
      useUpdate: () => {
        return [
          {
            async: (args: PendingSave["args"]) => {
              saveDashboard(args);
              return new Promise<Dashboard.T>((resolve, reject) => {
                pendingSaves.push({
                  args,
                  reject,
                  resolve: () => {
                    const current = storedRows.get(args.id)!;
                    const savedRow = {
                      ...current,
                      ...args.data,
                      config: args.data.config as Dashboard.T["config"],
                      updatedAt: new Date(Date.parse(current.updatedAt) + 1).toISOString(),
                    };
                    storedRows.set(args.id, savedRow);
                    resolve(savedRow);
                  },
                });
              });
            },
          },
          false,
        ];
      },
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
  resetDashboardSaveQueuesForTest();
});

const DASH_A_ID = "11111111-1111-4111-8111-111111111111";
const DASH_B_ID = "22222222-2222-4222-8222-222222222222";

describe("DashboardEditorView per-dashboard save serialization", () => {
  it("prevents cross-dashboard writes when navigating A -> B while A's save is pending", async () => {
    const queryClient = new QueryClient();
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");
    const dashA = _makeDashboard({ id: DASH_A_ID, name: "Alpha" });
    const dashB = _makeDashboard({ id: DASH_B_ID, name: "Beta" });

    const view = _renderEditor({ dashboard: dashA, queryClient });
    fireEvent.click(screen.getByTestId("puck-add-component"));
    fireEvent.click(screen.getByRole("button", { name: /save/i }));
    await waitFor(() => {
      expect(pendingSaves).toHaveLength(1);
    });
    expect(pendingSaves[0]!.args.id).toBe(DASH_A_ID);

    // Reuse the same mounted editor for Dashboard B while A is still pending.
    view.rerender(
      <QueryClientProvider client={queryClient}>
        <DashboardEditorStateManager.Provider>
          <DashboardEditBridge
            pathname={`/test-workspace/dashboards/edit/${dashB.id}`}
          >
            <DashboardEditorView
              dashboard={dashB}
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
      id: DASH_B_ID,
      data: { name: "Solicitudes Fundacion Oli" },
    });

    // Resolve B then A: each writes to its own id and invalidates its own key.
    await act(async () => {
      pendingSaves[1]!.resolve();
      await Promise.resolve();
    });
    await waitFor(() => {
      expect(invalidateSpy).toHaveBeenCalledWith({
        queryKey: ["dashboards", DASH_B_ID],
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
        queryKey: ["dashboards", DASH_A_ID],
      });
    });
    expect(saveDashboard).toHaveBeenCalledTimes(2);
    expect(saveDashboard.mock.calls[0]![0].id).toBe(DASH_A_ID);
    expect(saveDashboard.mock.calls[1]![0].id).toBe(DASH_B_ID);
  });

  it("serializes rapid saves, drains after rejection, recovers, and falls back on cleared title", async () => {
    const queryClient = new QueryClient();
    const dashA = _makeDashboard({ id: DASH_A_ID, name: "Alpha" });
    _renderEditor({ dashboard: dashA, queryClient });

    fireEvent.click(screen.getByTestId("puck-add-component"));
    fireEvent.click(screen.getByRole("button", { name: /save/i }));
    await waitFor(() => {
      expect(pendingSaves).toHaveLength(1);
    });

    // Clear title while Save #1 is in flight -> Save #2 queues behind #1.
    fireEvent.click(screen.getByTestId("puck-clear-title"));
    fireEvent.click(screen.getByRole("button", { name: /save/i }));
    expect(pendingSaves).toHaveLength(1);

    // Reject Save #1 -> Save #2 drains with captured fallback title "Alpha".
    await act(async () => {
      pendingSaves[0]!.reject(new Error("network blip"));
      await Promise.resolve();
    });
    await waitFor(() => {
      expect(pendingSaves).toHaveLength(2);
    });
    expect(pendingSaves[1]!.args).toMatchObject({
      id: DASH_A_ID,
      data: { name: "Alpha" },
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

  it("preserves both the added block and new title when reopening A while Save #1 is pending", async () => {
    const queryClient = new QueryClient();
    const dashA = _makeDashboard({ id: DASH_A_ID, name: "Alpha" });
    const firstView = _renderEditor({ dashboard: dashA, queryClient });

    fireEvent.click(screen.getByTestId("puck-add-component"));
    fireEvent.click(screen.getByRole("button", { name: /save/i }));
    await waitFor(() => {
      expect(pendingSaves).toHaveLength(1);
    });
    firstView.unmount();

    // Route/card waiters block until pending save commits.
    let waiterSettled = false;
    const waiter = waitForPendingDashboardSaves(DASH_A_ID).then(() => {
      waiterSettled = true;
    });
    await Promise.resolve();
    expect(waiterSettled).toBe(false);

    // Reopen A with stale prop while Save #1 is pending -> seeds snapshot.
    _renderEditor({ dashboard: dashA, queryClient });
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
    expect(finalWrite.id).toBe(DASH_A_ID);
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

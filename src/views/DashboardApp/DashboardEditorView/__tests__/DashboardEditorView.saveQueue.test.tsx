import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@/test-utils";
import { DashboardEditorStateManager } from "@/views/DashboardApp/DashboardEditorStateManager/DashboardEditorStateManager";
import { DashboardEditBridge } from "@/views/DashboardApp/DashboardEditorStateManager/DashboardEditBridge";
import { resetDashboardSaveQueuesForTest } from "@/views/DashboardApp/DashboardEditorView/dashboardSaveQueue";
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

const { pendingSaves, saveDashboard } = vi.hoisted(() => {
  return {
    pendingSaves: [] as PendingSave[],
    saveDashboard: vi.fn(),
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
              return new Promise<void>((resolve, reject) => {
                pendingSaves.push({ args, resolve, reject });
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
  return {
    ...DashboardEditorTestFixtures._makeDashboard(),
    id: options.id as Dashboard.Id,
    name: options.name,
    config: { root: { props: { title: options.name } }, content: [] },
  };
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
  resetCurrentPuckMockData();
  resetDashboardSaveQueuesForTest();
});

describe("DashboardEditorView per-dashboard save serialization", () => {
  it("prevents cross-dashboard writes when navigating A -> B while A's save is pending", async () => {
    const queryClient = new QueryClient();
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");
    const dashA = _makeDashboard({ id: "dash-a", name: "Alpha" });
    const dashB = _makeDashboard({ id: "dash-b", name: "Beta" });

    const view = _renderEditor({ dashboard: dashA, queryClient });
    fireEvent.click(screen.getByTestId("puck-add-component"));
    fireEvent.click(screen.getByRole("button", { name: /save/i }));
    await waitFor(() => {
      expect(pendingSaves).toHaveLength(1);
    });
    expect(pendingSaves[0]!.args.id).toBe("dash-a");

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
      id: "dash-b",
      data: { name: "Solicitudes Fundacion Oli" },
    });

    // Resolve B then A: each writes to its own id and invalidates its own key.
    await act(async () => {
      pendingSaves[1]!.resolve();
      await Promise.resolve();
    });
    await waitFor(() => {
      expect(invalidateSpy).toHaveBeenCalledWith({
        queryKey: ["dashboards", "dash-b"],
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
        queryKey: ["dashboards", "dash-a"],
      });
    });
    expect(saveDashboard).toHaveBeenCalledTimes(2);
    expect(saveDashboard.mock.calls[0]![0].id).toBe("dash-a");
    expect(saveDashboard.mock.calls[1]![0].id).toBe("dash-b");
  });

  it("serializes rapid saves on the same dashboard, drains queued save after rejection, and recovers after terminal failure", async () => {
    const queryClient = new QueryClient();
    const dashA = _makeDashboard({ id: "dash-a", name: "Alpha" });
    _renderEditor({ dashboard: dashA, queryClient });

    fireEvent.click(screen.getByTestId("puck-add-component"));
    fireEvent.click(screen.getByRole("button", { name: /save/i }));
    await waitFor(() => {
      expect(pendingSaves).toHaveLength(1);
    });

    // Rename while Save #1 is in flight and click Save #2 -> queued behind #1.
    fireEvent.click(screen.getByTestId("puck-rename-title"));
    fireEvent.click(screen.getByRole("button", { name: /save/i }));
    expect(pendingSaves).toHaveLength(1);

    // Reject Save #1 -> Save #2 must still drain automatically.
    await act(async () => {
      pendingSaves[0]!.reject(new Error("network blip"));
      await Promise.resolve();
    });
    await waitFor(() => {
      expect(pendingSaves).toHaveLength(2);
    });
    expect(pendingSaves[1]!.args).toMatchObject({
      id: "dash-a",
      data: { name: "Solicitudes Fundacion Oli" },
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

  it("serializes saves to dashboard A across unmount and reopen while Save #1 is pending", async () => {
    const queryClient = new QueryClient();
    const dashA = _makeDashboard({ id: "dash-a", name: "Alpha" });
    const firstView = _renderEditor({ dashboard: dashA, queryClient });

    fireEvent.click(screen.getByTestId("puck-add-component"));
    fireEvent.click(screen.getByRole("button", { name: /save/i }));
    await waitFor(() => {
      expect(pendingSaves).toHaveLength(1);
    });
    firstView.unmount();

    // Reopen A while first save is still in flight, rename, and save again.
    _renderEditor({ dashboard: dashA, queryClient });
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
    expect(pendingSaves[1]!.args).toMatchObject({
      id: "dash-a",
      data: { name: "Solicitudes Fundacion Oli" },
    });
    await act(async () => {
      pendingSaves[1]!.resolve();
      await Promise.resolve();
    });
    await waitFor(() => {
      expect(screen.getByTestId("dashboard-share-button")).toHaveAttribute(
        "data-has-unsaved-changes",
        "false",
      );
    });
  });
});

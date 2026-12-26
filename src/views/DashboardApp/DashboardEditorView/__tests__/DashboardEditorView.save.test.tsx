import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
} from "@tanstack/react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, screen, waitFor } from "@/test-utils";
import { DashboardEditorTestFixtures } from "./DashboardEditorTestFixtures";
import { EditorRevisionProbe } from "./EditorRevisionProbe";
import type { Dashboard } from "$/models/Dashboard/Dashboard";
import type { ReactElement } from "react";

vi.mock("@/hooks/permissions/useUserAppRoles/useUserAppRoles", () => {
  return {
    useUserAppRoles: () => {
      return [
        {
          dashboards: "viewer",
          data_sources: "viewer",
          data_explorer: "viewer",
          settings: "viewer",
        },
        false,
      ] as const;
    },
  };
});

const { DashboardEditorView } =
  await import("@/views/DashboardApp/DashboardEditorView/DashboardEditorView");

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

// A probe rather than a null stub: the toolbar's only remaining job around
// publishing is handing the unsaved-changes flag to the share button, which
// forwards it to the modal's publish gate. Rendering it as an attribute lets
// the dirty-state tests below assert that hand-off without mounting the modal.
vi.mock(
  "@/views/DashboardApp/DashboardShareModal/DashboardShareButton",
  async () => {
    const { createElement } = await import("react");
    return {
      DashboardShareButton: ({
        hasUnsavedChanges,
        dashboard,
      }: {
        hasUnsavedChanges: boolean;
        dashboard: Dashboard.T;
      }): ReactElement => {
        return createElement("div", {
          "data-testid": "dashboard-share-button",
          "data-has-unsaved-changes": String(hasUnsavedChanges),
          "data-config": JSON.stringify(dashboard.config),
        });
      },
    };
  },
);

vi.mock(
  "@/views/DashboardApp/DashboardEditorView/useDashboardPuckConfig/useDashboardPuckConfig",
  () => {
    return {
      useDashboardPuckConfig: (): Record<string, unknown> => {
        return {};
      },
      getDashboardTitleFromPuckData: (): string => {
        return "Test Dashboard";
      },
    };
  },
);

vi.mock(
  "@/views/DashboardApp/AvaPage/utils/getAvaPageMetadataFromDashboard/getAvaPageMetadataFromDashboard",
  () => {
    return {
      getAvaPageMetadataFromDashboard: (): Record<string, unknown> => {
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
      getVersionFromAvaPageData: (): number => {
        return 1;
      },
    };
  },
);

const getById = vi.hoisted(() => {
  return vi.fn();
});

const { saveDashboard } = vi.hoisted<{
  saveDashboard: ReturnType<typeof vi.fn>;
}>(() => {
  return { saveDashboard: vi.fn() };
});
beforeEach(() => {
  saveDashboard.mockClear();
  getById.mockReset();
});

vi.mock("@/clients/dashboards/DashboardClient/DashboardClient", () => {
  return {
    DashboardClient: {
      getById,
      useUpdate: (config: {
        onSuccess?: (
          dashboard: Dashboard.T,
          variables: {
            id: Dashboard.Id;
            data: { name: string; config: Dashboard.T["config"] };
          },
        ) => void;
      }): [(...args: unknown[]) => void, boolean] => {
        const saveFn = (...args: unknown[]) => {
          saveDashboard(...args);
          const variables = args[0] as {
            id: Dashboard.Id;
            data: { name: string; config: Dashboard.T["config"] };
          };
          config.onSuccess?.(
            {
              ...DashboardEditorTestFixtures._makeDashboard(),
              ...variables.data,
            },
            variables,
          );
        };
        return [saveFn, false];
      },
      useFullDelete: (): [ReturnType<typeof vi.fn>, boolean] => {
        return [vi.fn(), false];
      },
      QueryKeys: {
        getAll: (): string[] => {
          return ["dashboards"];
        },
        getById: (): string[] => {
          return ["dashboards", "id"];
        },
      },
    },
  };
});

const { renderWithProviders, _makeDashboard } = DashboardEditorTestFixtures;

function renderEditorRoute() {
  const root = createRootRoute({ component: Outlet });
  const route = createRoute({
    getParentRoute: () => {
      return root;
    },
    path: "/",
    loader: () => {
      return getById();
    },
    component: function EditorRoute() {
      const dashboard = route.useLoaderData() as Dashboard.T;
      return (
        <>
          <EditorRevisionProbe />
          <DashboardEditorView dashboard={dashboard} workspaceSlug="test" />
        </>
      );
    },
    errorComponent: () => {
      return <div data-testid="route-error">Error</div>;
    },
  });
  const router = createRouter({
    routeTree: root.addChildren([route]),
    history: createMemoryHistory({ initialEntries: ["/"] }),
  });
  return renderWithProviders(<RouterProvider router={router} />);
}

function savedConfig() {
  return JSON.parse(
    screen.getByTestId("dashboard-share-button").getAttribute("data-config") ??
      "{}",
  );
}

describe("DashboardEditorView save route", () => {
  it("passes saved data to sharing without reloading a delayed route", async () => {
    const dashboard = _makeDashboard();
    getById.mockImplementation(async () => {
      if (getById.mock.calls.length > 1) {
        await new Promise((resolve) => {
          return setTimeout(resolve, 300);
        });
      }
      return dashboard;
    });
    renderEditorRoute();
    await screen.findByTestId("puck-add-component");
    const revision = screen.getByTestId("editor-revision").textContent;
    fireEvent.click(screen.getByTestId("puck-add-component"));
    fireEvent.click(screen.getByRole("button", { name: /save/i }));
    await waitFor(() => {
      return expect(
        screen.getByTestId("dashboard-share-button"),
      ).toHaveAttribute("data-has-unsaved-changes", "false");
    });
    expect(savedConfig().content).toHaveLength(1);
    expect(getById).toHaveBeenCalledOnce();
    expect(screen.getByTestId("editor-revision")).toHaveTextContent(
      revision ?? "",
    );
  });

  it("keeps the editor mounted when subsequent route loads would fail", async () => {
    getById
      .mockResolvedValueOnce(_makeDashboard())
      .mockRejectedValue(new Error("unavailable"));
    renderEditorRoute();
    await screen.findByTestId("puck-add-component");
    fireEvent.click(screen.getByTestId("puck-add-component"));
    fireEvent.click(screen.getByRole("button", { name: /save/i }));
    await waitFor(() => {
      return expect(
        screen.getByTestId("dashboard-share-button"),
      ).toHaveAttribute("data-has-unsaved-changes", "false");
    });
    expect(savedConfig().content).toHaveLength(1);
    expect(screen.queryByTestId("route-error")).not.toBeInTheDocument();
    expect(getById).toHaveBeenCalledOnce();
  });
});

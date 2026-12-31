import "./DashboardEditorView.persistence.setup";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
} from "@tanstack/react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, screen, waitFor } from "@/test-utils";
import { DashboardSaveQueue } from "@/views/DashboardApp/DashboardEditorView/DashboardSaveQueue/DashboardSaveQueue";
import { DashboardEditorTestFixtures } from "./DashboardEditorTestFixtures";
import {
  deferredSave,
  makePersistedEditorDashboard as _makeDashboard,
  saveDashboard,
  storedRows,
} from "./DashboardEditorView.persistence.fixtures";
import { EditorRevisionProbe } from "./EditorRevisionProbe";
import { resetCurrentPuckMockData } from "./PuckMock.helpers";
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
          "data-dashboard-id": dashboard.id,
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

const loadDashboard = vi.fn();

beforeEach(() => {
  loadDashboard.mockReset();
  saveDashboard.mockClear();
  deferredSave.resolve = undefined;
  deferredSave.pending = false;
  storedRows.clear();
  DashboardSaveQueue.resetDashboardSaveQueuesForTest();
  resetCurrentPuckMockData();
});

const { renderWithProviders } = DashboardEditorTestFixtures;

function renderEditorRoute() {
  const root = createRootRoute({ component: Outlet });
  const route = createRoute({
    getParentRoute: () => {
      return root;
    },
    path: "/",
    loader: () => {
      return loadDashboard();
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
    loadDashboard.mockImplementation(async () => {
      if (loadDashboard.mock.calls.length > 1) {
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
    expect(loadDashboard).toHaveBeenCalledOnce();
    expect(screen.getByTestId("editor-revision")).toHaveTextContent(
      revision ?? "",
    );
  });

  it("keeps the editor mounted when subsequent route loads would fail", async () => {
    loadDashboard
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
    expect(loadDashboard).toHaveBeenCalledOnce();
  });
});

it("keeps the open dashboard when another dashboard save completes", async () => {
  deferredSave.pending = true;
  const dashboardA = _makeDashboard();
  const dashboardB = {
    ...dashboardA,
    id: "22222222-2222-4222-8222-222222222222" as Dashboard.Id,
    name: "Dashboard B",
  };
  storedRows.set(dashboardB.id, structuredClone(dashboardB));
  const view = renderWithProviders(
    <>
      <EditorRevisionProbe />
      <DashboardEditorView dashboard={dashboardA} workspaceSlug="test" />
    </>,
  );
  fireEvent.click(screen.getByTestId("puck-add-component"));
  fireEvent.click(screen.getByRole("button", { name: /save/i }));
  await waitFor(() => {
    return expect(saveDashboard).toHaveBeenCalledTimes(1);
  });
  const finishSavingA = deferredSave.resolve;
  view.rerender(
    <>
      <EditorRevisionProbe />
      <DashboardEditorView dashboard={dashboardB} workspaceSlug="test" />
    </>,
  );
  const revision = screen.getByTestId("editor-revision").textContent;
  fireEvent.click(screen.getByTestId("puck-add-component"));
  await act(async () => {
    finishSavingA?.();
    await DashboardSaveQueue.waitForPendingDashboardSaves(dashboardA.id);
  });
  const shareButton = screen.getByTestId("dashboard-share-button");
  expect(shareButton).toHaveAttribute("data-dashboard-id", dashboardB.id);
  expect(savedConfig().content).toHaveLength(0);
  expect(screen.getByTestId("puck-content-count")).toHaveTextContent("1");
  expect(shareButton).toHaveAttribute("data-has-unsaved-changes", "true");
  expect(screen.getByTestId("editor-revision")).toHaveTextContent(
    revision ?? "",
  );
  fireEvent.click(screen.getByRole("button", { name: /save/i }));
  await waitFor(() => {
    return expect(saveDashboard).toHaveBeenCalledTimes(2);
  });
  await act(async () => {
    deferredSave.resolve?.();
    await DashboardSaveQueue.waitForPendingDashboardSaves(dashboardB.id);
  });
  expect(shareButton).toHaveAttribute("data-has-unsaved-changes", "false");
  expect(shareButton).toHaveAttribute("data-dashboard-id", dashboardB.id);
  expect(savedConfig().content).toHaveLength(1);
});

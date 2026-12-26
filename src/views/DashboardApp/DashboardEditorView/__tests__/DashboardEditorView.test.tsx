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

const invalidateRouter = vi.hoisted(() => {
  return vi.fn().mockResolvedValue(undefined);
});

const { saveDashboard } = vi.hoisted<{
  saveDashboard: ReturnType<typeof vi.fn>;
}>(() => {
  return { saveDashboard: vi.fn() };
});
beforeEach(() => {
  saveDashboard.mockClear();
  invalidateRouter.mockReset().mockResolvedValue(undefined);
});

vi.mock("@/clients/dashboards/DashboardClient/DashboardClient", () => {
  return {
    DashboardClient: {
      useUpdate: (config: {
        onSuccess?: () => void;
      }): [(...args: unknown[]) => void, boolean] => {
        const saveFn = (...args: unknown[]) => {
          saveDashboard(...args);
          config.onSuccess?.();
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

vi.mock("@tanstack/react-router", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@tanstack/react-router")>();
  return {
    ...actual,
    useRouter: () => {
      return { invalidate: invalidateRouter };
    },
    useNavigate: (): ReturnType<typeof vi.fn> => {
      return vi.fn();
    },
  };
});

const { renderWithProviders, _makeDashboard } = DashboardEditorTestFixtures;

describe("DashboardEditorView", () => {
  it("reports unsaved changes to the share button after a component is added", () => {
    renderWithProviders(
      <DashboardEditorView
        dashboard={_makeDashboard()}
        workspaceSlug="test-workspace"
      />,
    );
    expect(screen.getByTestId("puck-content-count")).toHaveTextContent("0");
    expect(screen.getByTestId("dashboard-share-button")).toHaveAttribute(
      "data-has-unsaved-changes",
      "false",
    );
    fireEvent.click(screen.getByTestId("puck-add-component"));
    expect(screen.getByTestId("puck-content-count")).toHaveTextContent("1");
    expect(screen.getByTestId("dashboard-share-button")).toHaveAttribute(
      "data-has-unsaved-changes",
      "true",
    );
  });

  it("clears the unsaved-changes flag after saving the new component", async () => {
    renderWithProviders(
      <DashboardEditorView
        dashboard={_makeDashboard()}
        workspaceSlug="test-workspace"
      />,
    );

    fireEvent.click(screen.getByTestId("puck-add-component"));
    expect(screen.getByTestId("dashboard-share-button")).toHaveAttribute(
      "data-has-unsaved-changes",
      "true",
    );

    fireEvent.click(screen.getByRole("button", { name: /save/i }));

    await waitFor(() => {
      return expect(
        screen.getByTestId("dashboard-share-button"),
      ).toHaveAttribute("data-has-unsaved-changes", "false");
    });
  });

  it("keeps unsaved changes until the edit route reloads", async () => {
    let resolveInvalidation!: () => void;
    invalidateRouter.mockReturnValue(
      new Promise<void>((resolve) => {
        resolveInvalidation = resolve;
      }),
    );
    renderWithProviders(
      <DashboardEditorView dashboard={_makeDashboard()} workspaceSlug="test" />,
    );
    fireEvent.click(screen.getByTestId("puck-add-component"));
    fireEvent.click(screen.getByRole("button", { name: /save/i }));
    await waitFor(() => {
      return expect(invalidateRouter).toHaveBeenCalledOnce();
    });
    const firstCall = invalidateRouter.mock.calls[0]?.[0] as {
      filter: (match: { routeId: string }) => boolean;
    };
    const { filter } = firstCall;
    expect(
      filter({ routeId: "/_auth/$workspaceSlug/dashboards/edit/$dashboardId" }),
    ).toBe(true);
    expect(filter({ routeId: "/other" })).toBe(false);
    expect(screen.getByTestId("dashboard-share-button")).toHaveAttribute(
      "data-has-unsaved-changes",
      "true",
    );
    resolveInvalidation();
    await waitFor(() => {
      return expect(
        screen.getByTestId("dashboard-share-button"),
      ).toHaveAttribute("data-has-unsaved-changes", "false");
    });
  });

  it("passes the saved configuration to sharing without remounting the editor", async () => {
    const dashboard = _makeDashboard();
    const view = renderWithProviders(
      <>
        <EditorRevisionProbe />
        <DashboardEditorView dashboard={dashboard} workspaceSlug="test" />
      </>,
    );
    const revision = screen.getByTestId("editor-revision").textContent;
    invalidateRouter.mockImplementation(async () => {
      const saved = saveDashboard.mock.calls[0]?.[0] as {
        data: { config: Dashboard.T["config"] };
      };
      view.rerender(
        <>
          <EditorRevisionProbe />
          <DashboardEditorView
            dashboard={{ ...dashboard, config: saved.data.config }}
            workspaceSlug="test"
          />
        </>,
      );
    });
    fireEvent.click(screen.getByTestId("puck-add-component"));
    fireEvent.click(screen.getByRole("button", { name: /save/i }));
    await waitFor(() => {
      return expect(invalidateRouter).toHaveBeenCalledOnce();
    });
    await waitFor(() => {
      return expect(
        JSON.parse(
          screen
            .getByTestId("dashboard-share-button")
            .getAttribute("data-config") ?? "{}",
        ).content,
      ).toHaveLength(1);
    });
    await waitFor(() => {
      return expect(
        screen.getByTestId("dashboard-share-button"),
      ).toHaveAttribute("data-has-unsaved-changes", "false");
    });
    const config = JSON.parse(
      screen
        .getByTestId("dashboard-share-button")
        .getAttribute("data-config") ?? "{}",
    );
    expect(config.content).toHaveLength(1);
    expect(screen.getByTestId("editor-revision")).toHaveTextContent(
      revision ?? "",
    );
  });

  it("saves the dashboard when mod+S is pressed", async () => {
    renderWithProviders(
      <DashboardEditorView
        dashboard={_makeDashboard()}
        workspaceSlug="test-workspace"
      />,
    );

    fireEvent.click(screen.getByTestId("puck-add-component"));
    expect(screen.getByTestId("dashboard-share-button")).toHaveAttribute(
      "data-has-unsaved-changes",
      "true",
    );

    fireEvent.keyDown(document.documentElement, {
      key: "s",
      code: "KeyS",
      metaKey: true,
    });

    await waitFor(() => {
      return expect(
        screen.getByTestId("dashboard-share-button"),
      ).toHaveAttribute("data-has-unsaved-changes", "false");
    });
  });
});

describe("DashboardEditorView Puck remount", () => {
  it("does not remount Puck when the dashboard record is a new object with the same id", () => {
    const dashboard = _makeDashboard();
    const { rerender } = renderWithProviders(
      <>
        <EditorRevisionProbe />
        <DashboardEditorView
          dashboard={dashboard}
          workspaceSlug="test-workspace"
        />
      </>,
    );
    const revisionAfterMount =
      screen.getByTestId("editor-revision").textContent;

    rerender(
      <>
        <EditorRevisionProbe />
        <DashboardEditorView
          dashboard={{ ...dashboard }}
          workspaceSlug="test-workspace"
        />
      </>,
    );

    expect(screen.getByTestId("editor-revision")).toHaveTextContent(
      revisionAfterMount ?? "",
    );
  });
});

it("loading the same legacy chart twice neither saves nor changes its stored names", () => {
  const dashboard = _makeDashboard();
  dashboard.config = {
    root: { props: { title: "Legacy", schemaVersion: 4 } },
    content: [
      {
        type: "DataViz",
        props: {
          id: "chart",
          nlQuery: {
            prompt: "Sales",
            rawSql: "SELECT revenue FROM sales",
            generations: [],
          },
          vizType: "line",
          vizConfig: {
            vizType: "line",
            xAxisKey: "region",
            series: [{ key: "revenue", renderAs: "line", color: "#123456" }],
            withLegend: true,
          },
          localFilters: [],
          globalFilterSubscription: { mode: "all", subscribedFilterIds: [] },
        },
      },
    ],
  } as Dashboard.T["config"];
  const original = JSON.stringify(dashboard.config);
  renderWithProviders(
    <DashboardEditorView dashboard={dashboard} workspaceSlug="test" />,
  ).unmount();
  renderWithProviders(
    <DashboardEditorView dashboard={dashboard} workspaceSlug="test" />,
  ).unmount();
  expect(saveDashboard).not.toHaveBeenCalled();
  expect(JSON.stringify(dashboard.config)).toBe(original);
});

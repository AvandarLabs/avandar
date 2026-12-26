import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, screen, waitFor } from "@/test-utils";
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

const saveControl = vi.hoisted(() => ({ deferred: false, completions: [] as Array<() => void> }));

const { saveDashboard } = vi.hoisted<{
  saveDashboard: ReturnType<typeof vi.fn>;
}>(() => {
  return { saveDashboard: vi.fn() };
});
beforeEach(() => {
  saveDashboard.mockClear();
  saveControl.deferred = false;
  saveControl.completions = [];
  invalidateRouter.mockReset().mockResolvedValue(undefined);
});

vi.mock("@/clients/dashboards/DashboardClient/DashboardClient", () => {
  return {
    DashboardClient: {
      useUpdate: (config: {
        onSuccess?: (dashboard: Dashboard.T, variables: { id: Dashboard.Id; data: { name: string; config: Dashboard.T["config"] } }) => void;
      }): [(...args: unknown[]) => void, boolean] => {
        const saveFn = (...args: unknown[]) => {
          saveDashboard(...args);
          const variables = args[0] as { id: Dashboard.Id; data: { name: string; config: Dashboard.T["config"] } };
          const complete = () => config.onSuccess?.({ ...DashboardEditorTestFixtures._makeDashboard(), ...variables.data }, variables);
          if (saveControl.deferred) saveControl.completions.push(complete);
          else complete();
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

  it("passes the saved configuration to sharing without remounting the editor", async () => {
    const dashboard = _makeDashboard();
    renderWithProviders(<><EditorRevisionProbe /><DashboardEditorView dashboard={dashboard} workspaceSlug="test" /></>);
    const revision = screen.getByTestId("editor-revision").textContent;
    fireEvent.click(screen.getByTestId("puck-add-component"));
    fireEvent.click(screen.getByRole("button", { name: /save/i }));
    await waitFor(() => expect(screen.getByTestId("dashboard-share-button")).toHaveAttribute("data-has-unsaved-changes", "false"));
    expect(JSON.parse(screen.getByTestId("dashboard-share-button").getAttribute("data-config") ?? "{}").content).toHaveLength(1);
    expect(screen.getByTestId("editor-revision")).toHaveTextContent(revision ?? "");
    expect(invalidateRouter).not.toHaveBeenCalled();
  });

  it("keeps newer edits unsaved while handing off the persisted configuration", async () => {
    saveControl.deferred = true;
    renderWithProviders(<DashboardEditorView dashboard={_makeDashboard()} workspaceSlug="test" />);
    fireEvent.click(screen.getByTestId("puck-add-component"));
    fireEvent.click(screen.getByRole("button", { name: /save/i }));
    await waitFor(() => expect(saveControl.completions).toHaveLength(1));
    fireEvent.click(screen.getByTestId("puck-add-component"));
    act(() => saveControl.completions[0]?.());
    expect(screen.getByTestId("dashboard-share-button")).toHaveAttribute("data-has-unsaved-changes", "true");
    expect(JSON.parse(screen.getByTestId("dashboard-share-button").getAttribute("data-config") ?? "{}").content).toHaveLength(1);
  });

  it("keeps the newest saved configuration when responses finish out of order", async () => {
    saveControl.deferred = true;
    renderWithProviders(<DashboardEditorView dashboard={_makeDashboard()} workspaceSlug="test" />);
    fireEvent.click(screen.getByTestId("puck-add-component"));
    fireEvent.click(screen.getByRole("button", { name: /save/i }));
    await waitFor(() => expect(saveControl.completions).toHaveLength(1));
    fireEvent.click(screen.getByTestId("puck-add-component"));
    fireEvent.click(screen.getByRole("button", { name: /save/i }));
    await waitFor(() => expect(saveControl.completions).toHaveLength(2));
    act(() => saveControl.completions[1]?.());
    expect(screen.getByTestId("dashboard-share-button")).toHaveAttribute("data-has-unsaved-changes", "false");
    act(() => saveControl.completions[0]?.());
    expect(JSON.parse(screen.getByTestId("dashboard-share-button").getAttribute("data-config") ?? "{}").content).toHaveLength(2);
  });

  it("uses a newer route dashboard after saving", async () => {
    const dashboard = _makeDashboard();
    const view = renderWithProviders(<DashboardEditorView dashboard={dashboard} workspaceSlug="test" />);
    fireEvent.click(screen.getByTestId("puck-add-component"));
    fireEvent.click(screen.getByRole("button", { name: /save/i }));
    await waitFor(() => expect(screen.getByTestId("dashboard-share-button")).toHaveAttribute("data-has-unsaved-changes", "false"));
    view.rerender(<DashboardEditorView dashboard={{ ...dashboard, config: { ...dashboard.config, content: [] } }} workspaceSlug="test" />);
    expect(JSON.parse(screen.getByTestId("dashboard-share-button").getAttribute("data-config") ?? "{}").content).toHaveLength(0);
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

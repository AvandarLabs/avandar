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

const saveControl = vi.hoisted(() => {
  return {
    deferred: false,
    completions: [] as Array<() => void>,
  };
});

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
  type Vars = {
    from: Dashboard.T;
    data: { name: string; config: Dashboard.T["config"] };
  };
  return {
    DashboardClient: {
      useUpdate: (config: {
        onSuccess?: (dashboard: Dashboard.T, variables: Vars) => void;
      }): [(...args: unknown[]) => void, boolean] => {
        const saveFn = (...args: unknown[]) => {
          saveDashboard(...args);
          const variables = args[0] as Vars;
          const complete = () => {
            const base = DashboardEditorTestFixtures._makeDashboard();
            return config.onSuccess?.(
              { ...base, ...variables.data },
              variables,
            );
          };
          if (saveControl.deferred) {
            saveControl.completions.push(complete);
          } else {
            complete();
          }
        };
        return [saveFn, false];
      },
      useFullDelete: () => {
        return [vi.fn(), false];
      },
      QueryKeys: {
        getAll: () => {
          return ["dashboards"];
        },
        getById: () => {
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

function getShareConfigContent(): unknown[] {
  return JSON.parse(
    screen.getByTestId("dashboard-share-button").getAttribute("data-config") ??
      "{}",
  ).content;
}

function expectUnsavedChanges(expected: "true" | "false"): void {
  expect(screen.getByTestId("dashboard-share-button")).toHaveAttribute(
    "data-has-unsaved-changes",
    expected,
  );
}
function renderEditor(
  options: { dashboard?: Dashboard.T; workspaceSlug?: string } = {},
) {
  return renderWithProviders(
    <DashboardEditorView
      dashboard={options.dashboard ?? _makeDashboard()}
      workspaceSlug={options.workspaceSlug ?? "test"}
    />,
  );
}
function addComponent(): void {
  fireEvent.click(screen.getByTestId("puck-add-component"));
}
function clickSave(): void {
  fireEvent.click(screen.getByRole("button", { name: /save/i }));
}
describe("DashboardEditorView", () => {
  it("reports unsaved changes to the share button after a component is added", () => {
    renderEditor({ workspaceSlug: "test-workspace" });
    expect(screen.getByTestId("puck-content-count")).toHaveTextContent("0");
    expectUnsavedChanges("false");
    addComponent();
    expect(screen.getByTestId("puck-content-count")).toHaveTextContent("1");
    expectUnsavedChanges("true");
  });
  it("clears the unsaved-changes flag after saving the new component", async () => {
    renderEditor({ workspaceSlug: "test-workspace" });
    addComponent();
    expectUnsavedChanges("true");
    clickSave();
    await waitFor(() => {
      return expectUnsavedChanges("false");
    });
  });
  it("passes the saved configuration to sharing without remounting the editor", async () => {
    const dashboard = _makeDashboard();
    renderWithProviders(
      <>
        <EditorRevisionProbe />
        <DashboardEditorView dashboard={dashboard} workspaceSlug="test" />
      </>,
    );
    const revision = screen.getByTestId("editor-revision").textContent;
    addComponent();
    clickSave();
    await waitFor(() => {
      return expectUnsavedChanges("false");
    });
    expect(getShareConfigContent()).toHaveLength(1);
    expect(screen.getByTestId("editor-revision")).toHaveTextContent(
      revision ?? "",
    );
    expect(invalidateRouter).not.toHaveBeenCalled();
  });
  it("keeps newer edits unsaved while handing off the persisted configuration", async () => {
    saveControl.deferred = true;
    renderEditor();
    addComponent();
    clickSave();
    await waitFor(() => {
      return expect(saveControl.completions).toHaveLength(1);
    });
    addComponent();
    act(() => {
      return saveControl.completions[0]?.();
    });
    expectUnsavedChanges("true");
    expect(getShareConfigContent()).toHaveLength(1);
  });
  it("keeps the newest saved configuration when responses finish out of order", async () => {
    saveControl.deferred = true;
    renderEditor();
    addComponent();
    clickSave();
    await waitFor(() => {
      return expect(saveControl.completions).toHaveLength(1);
    });
    addComponent();
    clickSave();
    await waitFor(() => {
      return expect(saveControl.completions).toHaveLength(2);
    });
    act(() => {
      return saveControl.completions[1]?.();
    });
    expectUnsavedChanges("false");
    act(() => {
      return saveControl.completions[0]?.();
    });
    expect(getShareConfigContent()).toHaveLength(2);
  });

  it("uses a newer route dashboard after saving", async () => {
    const dashboard = _makeDashboard();
    const view = renderEditor({ dashboard });
    addComponent();
    clickSave();
    await waitFor(() => {
      return expectUnsavedChanges("false");
    });
    view.rerender(
      <DashboardEditorView
        dashboard={{
          ...dashboard,
          config: {
            ...(dashboard.config as Record<string, unknown>),
            content: [],
          } as Dashboard.T["config"],
        }}
        workspaceSlug="test"
      />,
    );
    expect(getShareConfigContent()).toHaveLength(0);
  });

  it("saves the dashboard when mod+S is pressed", async () => {
    renderEditor({ workspaceSlug: "test-workspace" });
    addComponent();
    expectUnsavedChanges("true");
    fireEvent.keyDown(document.documentElement, {
      key: "s",
      code: "KeyS",
      metaKey: true,
    });
    await waitFor(() => {
      return expectUnsavedChanges("false");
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
  renderEditor({ dashboard }).unmount();
  renderEditor({ dashboard }).unmount();
  expect(saveDashboard).not.toHaveBeenCalled();
  expect(JSON.stringify(dashboard.config)).toBe(original);
});

import { act } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, screen, waitFor } from "@/test-utils";
import { resetDashboardSaveQueuesForTest } from "@/views/DashboardApp/DashboardEditorView/dashboardSaveQueue";
import { DashboardEditorTestFixtures } from "./DashboardEditorTestFixtures";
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
      useDashboardPuckConfig: (): Record<string, unknown> => {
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

type SaveArgs = {
  id: Dashboard.Id;
  data: Pick<Dashboard.T, "name" | "config">;
};

const { saveDashboard, deferredSave, storedRows } = vi.hoisted<{
  saveDashboard: ReturnType<typeof vi.fn>;
  deferredSave: { resolve?: () => void; pending: boolean };
  storedRows: Map<string, Dashboard.T>;
}>(() => {
  return {
    saveDashboard: vi.fn(),
    deferredSave: { resolve: undefined, pending: false },
    storedRows: new Map(),
  };
});
beforeEach(() => {
  saveDashboard.mockClear();
  deferredSave.resolve = undefined;
  deferredSave.pending = false;
  storedRows.clear();
  resetDashboardSaveQueuesForTest();
  resetCurrentPuckMockData();
});

vi.mock("@/clients/dashboards/DashboardClient/DashboardClient", () => {
  const makeSaveFn = (onSuccess?: () => void) => {
    const saveAsync = (args: SaveArgs): Promise<Dashboard.T> => {
      saveDashboard(args);
      const commit = (): Dashboard.T => {
        const current = storedRows.get(args.id)!;
        const savedRow = {
          ...current,
          ...args.data,
          updatedAt: new Date(Date.parse(current.updatedAt) + 1).toISOString(),
        };
        storedRows.set(args.id, structuredClone(savedRow));
        onSuccess?.();
        return savedRow;
      };
      if (deferredSave.pending) {
        return new Promise<Dashboard.T>((resolve) => {
          deferredSave.resolve = () => {
            resolve(commit());
          };
        });
      }
      return Promise.resolve(commit());
    };
    return Object.assign(
      (args: SaveArgs) => {
        void saveAsync(args);
      },
      { async: saveAsync },
    );
  };
  return {
    DashboardClient: {
      getById: async ({ id }: { id: string }) => {
        return structuredClone(storedRows.get(id));
      },
      useUpdate: (config: { onSuccess?: () => void }) => {
        return [makeSaveFn(config.onSuccess), false];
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
    useNavigate: (): ReturnType<typeof vi.fn> => {
      return vi.fn();
    },
  };
});

const { renderWithProviders } = DashboardEditorTestFixtures;

function _makeDashboard(): Dashboard.T {
  const dashboard = {
    ...DashboardEditorTestFixtures._makeDashboard(),
    updatedAt: "2026-12-21T00:00:00.000Z",
  };
  storedRows.set(dashboard.id, structuredClone(dashboard));
  return dashboard;
}

describe("DashboardEditorView", () => {
  // Publishing copies the PERSISTED config, so the share button must learn
  // about unsaved edits: it is what blocks the modal's publish action. These
  // three cases pin the flag's transitions; `PublishingActions` covers what the
  // modal does with it.
  it("reports unsaved changes to the share button after a component is added", () => {
    renderWithProviders(
      <DashboardEditorView
        dashboard={_makeDashboard()}
        workspaceSlug="test-workspace"
      />,
    );

    // Sanity check: the dashboard starts with no components and nothing to
    // save yet.
    expect(screen.getByTestId("puck-content-count")).toHaveTextContent("0");
    expect(screen.getByTestId("dashboard-share-button")).toHaveAttribute(
      "data-has-unsaved-changes",
      "false",
    );

    // Add a random component (a HeadingBlock) via the Puck editor.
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

  it("follows a live rename in document.title, saves name with config, and restores title on unmount", async () => {
    const previousTitle = "Avandar";
    document.title = previousTitle;
    const view = renderWithProviders(
      <DashboardEditorView
        dashboard={_makeDashboard()}
        workspaceSlug="test-workspace"
      />,
    );

    expect(document.title).toBe("Test Dashboard");

    fireEvent.click(screen.getByTestId("puck-rename-title"));
    expect(document.title).toBe("Solicitudes Fundacion Oli");

    fireEvent.click(screen.getByRole("button", { name: /save/i }));
    await waitFor(() => {
      expect(saveDashboard).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ name: "Solicitudes Fundacion Oli" }),
        }),
      );
    });

    view.unmount();
    expect(document.title).toBe(previousTitle);
  });

  it("keeps later edits dirty when an earlier Save finishes after a newer rename", async () => {
    deferredSave.pending = true;
    renderWithProviders(
      <DashboardEditorView
        dashboard={_makeDashboard()}
        workspaceSlug="test-workspace"
      />,
    );

    fireEvent.click(screen.getByTestId("puck-add-component"));
    fireEvent.click(screen.getByRole("button", { name: /save/i }));

    await waitFor(() => {
      expect(saveDashboard).toHaveBeenCalledTimes(1);
    });

    // User renames while the first Save is still in flight
    fireEvent.click(screen.getByTestId("puck-rename-title"));

    // First Save now completes
    await act(async () => {
      deferredSave.resolve?.();
      await Promise.resolve();
    });
    expect(screen.getByTestId("dashboard-share-button")).toHaveAttribute(
      "data-has-unsaved-changes",
      "true",
    );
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
  const first = renderWithProviders(
    <DashboardEditorView dashboard={dashboard} workspaceSlug="test" />,
  );
  first.unmount();
  const second = renderWithProviders(
    <DashboardEditorView dashboard={dashboard} workspaceSlug="test" />,
  );
  expect(saveDashboard).not.toHaveBeenCalled();
  expect(JSON.stringify(dashboard.config)).toBe(original);
  second.unmount();
});

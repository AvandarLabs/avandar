import { useRef } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, screen, waitFor } from "@/test-utils";
import { DashboardEditorTestFixtures } from "./DashboardEditorTestFixtures";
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

const getById = vi.hoisted(() => {
  return vi.fn();
});

type UpdateVariables = {
  from: Dashboard.T;
  data: { name: string; config: Dashboard.T["config"] };
};

const control = vi.hoisted(() => {
  return {
    sent: [] as number[],
    from: [] as Dashboard.T[],
    preparations: [] as Array<() => void>,
    mutations: [] as Array<{ resolve: () => void; reject: () => void }>,
    deferPreparation: false,
    deferMutation: false,
    /** Added to the config that is stored, as a database trigger can. */
    storedConfigChange: {} as Record<string, unknown>,
  };
});

vi.mock(
  "@/views/DashboardApp/AvaPage/utils/DashboardColumnBindingPreparation/DashboardColumnBindingPreparation",
  () => {
    return {
      DashboardColumnBindingPreparation: {
        prepareDocument: ({ data }: { data: unknown }) => {
          if (control.deferPreparation) {
            control.deferPreparation = false;
            return new Promise((resolve) => {
              control.preparations.push(() => {
                return resolve(data);
              });
            });
          }
          return Promise.resolve(data);
        },
      },
    };
  },
);

beforeEach(() => {
  control.sent = [];
  control.from = [];
  control.preparations = [];
  control.mutations = [];
  control.deferPreparation = false;
  control.deferMutation = false;
  control.storedConfigChange = {};
  getById.mockReset();
});

function _getSavedContentLength(variables: UpdateVariables): number {
  const updateConfig = variables.data.config;
  if (
    updateConfig &&
    typeof updateConfig === "object" &&
    "content" in updateConfig &&
    Array.isArray(updateConfig.content)
  ) {
    return updateConfig.content.length;
  }
  return 0;
}

function useMockDashboardUpdate(config: {
  onSuccess?: (dashboard: Dashboard.T, variables: UpdateVariables) => void;
}) {
  const latestConfig = useRef(config);
  latestConfig.current = config;
  const save = async (variables: UpdateVariables) => {
    control.sent.push(_getSavedContentLength(variables));
    control.from.push(variables.from);
    if (control.deferMutation) {
      await new Promise<void>((resolve, reject) => {
        control.mutations.push({
          resolve,
          reject: () => {
            return reject(new Error("network failed"));
          },
        });
      });
    }
    const updated = {
      ...variables.from,
      ...variables.data,
      config: Object.assign(
        {},
        variables.data.config,
        control.storedConfigChange,
      ) as Dashboard.T["config"],
      updatedAt: `after save ${control.from.length}`,
    };
    latestConfig.current.onSuccess?.(updated, variables);
    return updated;
  };
  return [Object.assign(save, { async: save }), false];
}

vi.mock("@/clients/dashboards/DashboardClient/DashboardClient", () => {
  return {
    DashboardClient: {
      getById,
      useUpdate: (config: {
        onSuccess?: (
          dashboard: Dashboard.T,
          variables: UpdateVariables,
        ) => void;
      }) => {
        return useMockDashboardUpdate(config);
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

const { renderWithProviders, _makeDashboard } = DashboardEditorTestFixtures;

function _save() {
  fireEvent.click(screen.getByRole("button", { name: /save/i }));
}

function _add() {
  fireEvent.click(screen.getByTestId("puck-add-component"));
}

describe("dashboard save ordering", () => {
  it("saves an edit from the dashboard it began with when the route refreshes", async () => {
    const opened = _makeDashboard();
    const view = renderWithProviders(
      <DashboardEditorView dashboard={opened} workspaceSlug="test" />,
    );
    _add();
    view.rerender(
      <DashboardEditorView
        dashboard={{
          ...opened,
          name: "Renamed by a colleague",
          updatedAt: "2026-11-02T10:00:00.000Z",
        }}
        workspaceSlug="test"
      />,
    );
    _save();
    await waitFor(() => {
      return expect(control.sent).toEqual([1]);
    });
    expect(control.from).toEqual([opened]);
  });

  it("saves another dashboard from the one that was opened last", async () => {
    const view = renderWithProviders(
      <DashboardEditorView dashboard={_makeDashboard()} workspaceSlug="test" />,
    );
    const other = {
      ..._makeDashboard(),
      id: "22222222-2222-4222-8222-222222222222" as Dashboard.Id,
    };
    view.rerender(
      <DashboardEditorView dashboard={other} workspaceSlug="test" />,
    );
    _add();
    _save();
    await waitFor(() => {
      return expect(control.sent).toEqual([1]);
    });
    expect(control.from).toEqual([other]);
  });
});

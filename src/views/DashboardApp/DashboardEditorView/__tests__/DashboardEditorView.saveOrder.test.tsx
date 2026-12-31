import "./DashboardEditorView.saveQueue.setup";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, screen, waitFor } from "@/test-utils";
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

const control = vi.hoisted(() => {
  return { preparations: [] as Array<() => void>, deferPreparation: false };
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
  control.preparations = [];
  control.deferPreparation = false;
  pendingSaves.length = 0;
  saveDashboard.mockClear();
  storedRows.clear();
  DashboardSaveQueue.resetDashboardSaveQueuesForTest();
  resetCurrentPuckMockData();
});

/** Block counts of the documents sent to storage, in order. */
function _sentBlockCounts(): number[] {
  return pendingSaves.map(({ args }) => {
    return (args.data.config as { content: unknown[] }).content.length;
  });
}

const { renderWithProviders } = DashboardEditorTestFixtures;

function _makeDashboard(): Dashboard.T {
  const dashboard = DashboardEditorTestFixtures._makeDashboard();
  storedRows.set(dashboard.id, structuredClone(dashboard));
  return dashboard;
}

function savedConfig() {
  return JSON.parse(
    screen.getByTestId("dashboard-share-button").getAttribute("data-config") ??
      "{}",
  );
}

function _share() {
  return screen.getByTestId("dashboard-share-button");
}

function _save() {
  fireEvent.click(screen.getByRole("button", { name: /save/i }));
}

function _add() {
  fireEvent.click(screen.getByTestId("puck-add-component"));
}

async function _settleSave(options: {
  index: number;
  fails?: boolean;
}): Promise<void> {
  await act(async () => {
    const save = pendingSaves[options.index];
    if (options.fails) {
      save?.reject(new Error("network failed"));
    } else {
      save?.resolve();
    }
  });
}

describe("dashboard save ordering", () => {
  it("saves the newest edits last when an earlier save is still being prepared", async () => {
    control.deferPreparation = true;
    renderWithProviders(
      <DashboardEditorView dashboard={_makeDashboard()} workspaceSlug="test" />,
    );
    _add();
    _save();
    await waitFor(() => {
      return expect(control.preparations).toHaveLength(1);
    });
    _add();
    _save();
    await act(async () => {
      return control.preparations[0]?.();
    });
    await waitFor(() => {
      return expect(_sentBlockCounts()).toEqual([1]);
    });
    await _settleSave({ index: 0 });
    await waitFor(() => {
      return expect(_sentBlockCounts()).toEqual([1, 2]);
    });
    await _settleSave({ index: 1 });
    await waitFor(() => {
      return expect(_share()).toHaveAttribute(
        "data-has-unsaved-changes",
        "false",
      );
    });
    expect(savedConfig().content).toHaveLength(2);
  });

  it.each([false, true])(
    "serializes saves and retains the last successful snapshot (second fails: %s)",
    async (failSecond) => {
      renderWithProviders(
        <DashboardEditorView
          dashboard={_makeDashboard()}
          workspaceSlug="test"
        />,
      );
      _add();
      _save();
      await waitFor(() => {
        return expect(_sentBlockCounts()).toEqual([1]);
      });
      _add();
      _save();
      await act(async () => {
        await Promise.resolve();
      });
      expect(_sentBlockCounts()).toEqual([1]);
      await _settleSave({ index: 0 });
      await waitFor(() => {
        return expect(_sentBlockCounts()).toEqual([1, 2]);
      });
      expect(savedConfig().content).toHaveLength(1);
      expect(_share()).toHaveAttribute("data-has-unsaved-changes", "true");
      await _settleSave({ index: 1, fails: failSecond });
      if (failSecond) {
        expect(savedConfig().content).toHaveLength(1);
        expect(_share()).toHaveAttribute("data-has-unsaved-changes", "true");
        _save();
        await waitFor(() => {
          return expect(_sentBlockCounts()).toEqual([1, 2, 2]);
        });
        await _settleSave({ index: 2 });
      }
      await waitFor(() => {
        return expect(_share()).toHaveAttribute(
          "data-has-unsaved-changes",
          "false",
        );
      });
      expect(savedConfig().content).toHaveLength(2);
    },
  );
});

/** Leaving the editor and coming back: its route and its saves together. */
import { prop } from "@avandar/utils";
import { useRef } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { uuid } from "$/lib/uuid";
import { DashboardSaveOrder } from "@/clients/dashboards/DashboardSaveOrder/DashboardSaveOrder";
import { act, fireEvent, screen, waitFor } from "@/test-utils";
import { DashboardEditorTestFixtures } from "./DashboardEditorTestFixtures";
import { openDashboardEditorRoute as _openRoute } from "./openDashboardEditorRoute";
import type { Dashboard } from "$/models/Dashboard/Dashboard";
import type { ReactElement } from "react";

type UpdateVariables = {
  id: Dashboard.Id;
  data: { name: string; config: Dashboard.T["config"] };
};

/** A stored row, and the update requests whose next phase a test releases. */
const server = vi.hoisted(() => {
  return {
    stored: undefined as Dashboard.T | undefined,
    getById: vi.fn(),
    heldWrites: [] as Array<() => void>,
    heldAnswers: [] as Array<() => void>,
    isHoldingWrites: false,
    isHoldingAnswers: false,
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
vi.mock("@/hooks/permissions/useUserAppRoles/useUserAppRoles", () => {
  return {
    useUserAppRoles: () => {
      return [undefined, false] as const;
    },
  };
});
vi.mock("@/components/layouts/AppSlate/AppSlate", () => {
  return {
    AppSlate: ({ children }: { children: ReactElement }): ReactElement => {
      return children;
    },
  };
});
vi.mock("@/views/DashboardApp/DashboardShareModal/DashboardShareButton", () => {
  return {
    DashboardShareButton: ({
      hasUnsavedChanges,
    }: {
      hasUnsavedChanges: boolean;
    }): ReactElement => {
      return (
        <div data-testid="share" data-unsaved={String(hasUnsavedChanges)} />
      );
    },
  };
});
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
  "@/views/DashboardApp/AvaPage/utils/DashboardColumnBindingPreparation/DashboardColumnBindingPreparation",
  () => {
    return {
      DashboardColumnBindingPreparation: {
        prepareDocument: async ({ data }: { data: unknown }) => {
          return data;
        },
      },
    };
  },
);
vi.mock("@/clients/UserClient", () => {
  return { UserClient: {} };
});

function _getStoredDashboard(): Dashboard.T {
  if (server.stored === undefined) {
    throw new Error("Expected stored dashboard");
  }
  return server.stored;
}

function useStoredDashboardUpdate(config: {
  onSuccess?: (dashboard: Dashboard.T, variables: UpdateVariables) => void;
}) {
  const latestConfig = useRef(config);
  latestConfig.current = config;
  const save = async (variables: UpdateVariables): Promise<void> => {
    if (server.isHoldingWrites) {
      await new Promise<void>((resolve) => {
        server.heldWrites.push(resolve);
      });
    }
    const saved = {
      ..._getStoredDashboard(),
      ...variables.data,
    };
    server.stored = saved;
    if (server.isHoldingAnswers) {
      await new Promise<void>((resolve) => {
        server.heldAnswers.push(resolve);
      });
    }
    latestConfig.current.onSuccess?.(saved, variables);
  };
  return [Object.assign(save, { async: save }), false];
}

vi.mock("@/clients/dashboards/DashboardClient/DashboardClient", () => {
  return {
    DashboardClient: {
      getById: server.getById,
      useUpdate: useStoredDashboardUpdate,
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

const { DashboardEditorView } =
  await import("@/views/DashboardApp/DashboardEditorView/DashboardEditorView");

function _renderEditor(dashboard: Dashboard.T): { leave: () => void } {
  const { unmount } = DashboardEditorTestFixtures.renderWithProviders(
    <DashboardEditorView dashboard={dashboard} workspaceSlug="test" />,
  );
  return { leave: unmount };
}

/** Adds one block and saves. The request may be held or still queued. */
async function _addAndSave(): Promise<void> {
  fireEvent.click(screen.getByTestId("puck-add-component"));
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: /save/i }));
  });
}

/** Lets every held request finish, and those that were queued behind them. */
async function _releaseServer(): Promise<void> {
  server.isHoldingWrites = false;
  server.isHoldingAnswers = false;
  await act(async () => {
    server.heldWrites.splice(0).forEach((release) => {
      release();
    });
    server.heldAnswers.splice(0).forEach((release) => {
      release();
    });
    await new Promise((resolve) => {
      setTimeout(resolve, 0);
    });
  });
}

function _countStoredBlocks(): number {
  const { config } = _getStoredDashboard();
  return (config as { content: unknown[] }).content.length;
}

let dashboard: Dashboard.T;

beforeEach(() => {
  // Its own id, because the save order outlives an editor and a test.
  dashboard = {
    ...DashboardEditorTestFixtures._makeDashboard(),
    id: uuid<Dashboard.Id>(),
  };
  server.stored = dashboard;
  server.heldWrites = [];
  server.heldAnswers = [];
  server.isHoldingWrites = false;
  server.isHoldingAnswers = false;
  server.getById.mockReset().mockImplementation(async () => {
    return server.stored;
  });
});

afterEach(() => {
  vi.useRealTimers();
});

describe("returning to the dashboard editor", () => {
  it.each([
    { order: "one slow save", saves: 1, held: "isHoldingWrites" },
    { order: "two saves, slow answers", saves: 2, held: "isHoldingAnswers" },
    { order: "two slow saves", saves: 2, held: "isHoldingWrites" },
  ] as const)(
    "keeps the blocks saved before leaving and after returning ($order)",
    async ({ saves, held }) => {
      server[held] = true;
      const { leave } = _renderEditor(dashboard);
      for (let count = 0; count < saves; count += 1) {
        await _addAndSave();
      }
      leave();

      const opening = _openRoute(dashboard.id);
      await _releaseServer();
      _renderEditor((await opening).dashboard);
      await _addAndSave();

      await waitFor(() => {
        expect(screen.getByTestId("share")).toHaveAttribute(
          "data-unsaved",
          "false",
        );
      });
      expect(_countStoredBlocks()).toBe(saves + 1);
    },
  );

  it.each([
    { finish: "the newer save finishes", shouldFinishSave: true },
    { finish: "the original ten-second deadline", shouldFinishSave: false },
  ])(
    "waits for a save queued while opening until $finish",
    async ({ shouldFinishSave }) => {
      server.isHoldingWrites = true;
      _renderEditor(dashboard);
      await _addAndSave();

      vi.useFakeTimers();
      try {
        const opening = _openRoute(dashboard.id);
        await vi.advanceTimersByTimeAsync(6_000);
        await _addAndSave();
        await act(async () => {
          server.heldWrites.shift()?.();
        });
        expect(server.getById).not.toHaveBeenCalled();
        expect(server.heldWrites).toHaveLength(1);

        await vi.advanceTimersByTimeAsync(3_999);
        expect(server.getById).not.toHaveBeenCalled();
        if (shouldFinishSave) {
          await act(async () => {
            server.heldWrites.shift()?.();
          });
        } else {
          await vi.advanceTimersByTimeAsync(1);
        }
        expect(server.getById).toHaveBeenCalledOnce();
        const loaded = await opening;
        const { content } = loaded.dashboard.config as { content: unknown[] };
        expect(content).toHaveLength(shouldFinishSave ? 2 : 1);
      } finally {
        vi.useRealTimers();
        await _releaseServer();
      }
    },
  );

  it("opens after ten seconds when a save never answers, and saves behind it", async () => {
    server.isHoldingWrites = true;
    const { leave } = _renderEditor(dashboard);
    await _addAndSave();
    leave();

    vi.useFakeTimers();
    const opening = _openRoute(dashboard.id);
    await vi.advanceTimersByTimeAsync(9_999);
    expect(server.getById).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    const reopened = await opening;
    vi.useRealTimers();

    _renderEditor(reopened.dashboard);
    fireEvent.click(screen.getByTestId("puck-add-component"));
    await _addAndSave();
    expect(server.heldWrites).toHaveLength(1);
    expect(screen.getByTestId("share")).toHaveAttribute("data-unsaved", "true");

    await _releaseServer();
    expect(_countStoredBlocks()).toBe(2);
    expect(screen.getByTestId("share")).toHaveAttribute(
      "data-unsaved",
      "false",
    );
  });

  it("opens at once while another dashboard's save is running", async () => {
    server.isHoldingWrites = true;
    const { leave } = _renderEditor(dashboard);
    await _addAndSave();
    leave();

    vi.useFakeTimers();
    void _openRoute(uuid<Dashboard.Id>());
    await vi.advanceTimersByTimeAsync(0);
    expect(server.getById).toHaveBeenCalledOnce();
  });

  it("opens at once when the dashboard's save has finished", async () => {
    const { leave } = _renderEditor(dashboard);
    await _addAndSave();
    leave();

    vi.useFakeTimers();
    void _openRoute(dashboard.id);
    await vi.advanceTimersByTimeAsync(0);
    expect(server.getById).toHaveBeenCalledOnce();
  });

  it("reopens without starting a wait timer after a save has settled", async () => {
    const { leave } = _renderEditor(dashboard);
    await _addAndSave();
    leave();

    const setTimeout = vi.spyOn(globalThis, "setTimeout");
    try {
      const loaded = await _openRoute(dashboard.id);
      expect(loaded.dashboard.config).toEqual(_getStoredDashboard().config);
      expect(setTimeout).not.toHaveBeenCalled();
    } finally {
      setTimeout.mockRestore();
    }
  });

  it("keeps a chart append and an editor save when returning while the append is pending", async () => {
    server.isHoldingWrites = true;
    const { leave } = _renderEditor(dashboard);
    await _addAndSave();
    leave();
    const append = DashboardSaveOrder.enqueueWrite({
      dashboardId: dashboard.id,
      write: async () => {
        const stored = _getStoredDashboard();
        const config = stored.config as {
          content: Array<Dashboard.T["config"]>;
        };
        server.stored = {
          ...stored,
          config: {
            ...config,
            content: [
              ...config.content,
              { type: "DataViz", props: { id: "chart" } },
            ],
          },
        };
        await new Promise<void>((resolve) => {
          server.heldAnswers.push(resolve);
        });
      },
    });
    const opening = _openRoute(dashboard.id);
    await _openRoute(uuid<Dashboard.Id>());
    expect(server.getById).toHaveBeenCalledOnce();
    server.getById.mockClear();
    await act(async () => {
      server.heldWrites.shift()?.();
    });
    expect(server.heldAnswers).toHaveLength(1);
    expect(server.getById).not.toHaveBeenCalled();

    await _releaseServer();
    await append;
    const loaded = await opening;
    _renderEditor(loaded.dashboard);
    expect(screen.getByTestId("puck-content-count")).toHaveTextContent("2");
    const { content } = loaded.dashboard.config as {
      content: Array<{ type: string }>;
    };
    expect(content.map(prop("type"))).toEqual(["HeadingBlock", "DataViz"]);
  });
});

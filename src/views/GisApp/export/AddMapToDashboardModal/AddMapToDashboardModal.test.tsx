/** Dashboard creation and serialized map appends. */
import { useMutation } from "@avandar/query-hooks";
import { prop } from "@avandar/utils";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { DashboardSaveOrder } from "@/clients/dashboards/DashboardSaveOrder/DashboardSaveOrder";
import { AvandarAppProvider } from "@/components/providers/AvandarAppProvider";
import { act, fireEvent, render, screen, waitFor, within } from "@/test-utils";
import { AddMapToDashboardModal } from "@/views/GisApp/export/AddMapToDashboardModal/AddMapToDashboardModal";
import type { AvaMap } from "$/models/AvaMap/AvaMap";
import type { Dashboard } from "$/models/Dashboard/Dashboard";
import type { UserId } from "$/models/User/User.types";
import type { UserProfileId } from "$/models/User/UserProfile.types";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { ReactElement } from "react";

const { insertMock, updateMock, useGetAllMock, getByIdMock, notifyError } =
  vi.hoisted(() => {
    return {
      insertMock: vi.fn(),
      updateMock:
        vi.fn<
          (args: {
            id: Dashboard.Id;
            data: Partial<Dashboard.T>;
          }) => Promise<Dashboard.T>
        >(),
      useGetAllMock: vi.fn(),
      getByIdMock: vi.fn<() => Promise<Dashboard.T | undefined>>(),
      notifyError: vi.fn(),
    };
  });

vi.mock("@/hooks/workspaces/useCurrentWorkspace", () => {
  return {
    useCurrentWorkspace: () => {
      return {
        id: "00000000-0000-4000-8000-0000000000aa" as Workspace.Id,
        slug: "test-ws",
      };
    },
  };
});

vi.mock("@/hooks/users/useCurrentUserProfile", () => {
  return {
    useCurrentUserProfile: () => {
      return [
        {
          userId: "00000000-0000-4000-8000-0000000000bb" as UserId,
          profileId: "00000000-0000-4000-8000-0000000000cc" as UserProfileId,
        },
        false,
      ];
    },
  };
});

vi.mock("@/clients/dashboards/DashboardClient/DashboardClient", () => {
  return {
    DashboardClient: {
      QueryKeys: {
        getAll: () => {
          return ["dashboards"];
        },
      },
      useGetAll: (...args: unknown[]) => {
        return useGetAllMock(...args);
      },
      getById: getByIdMock,
      useInsert: () => {
        return [insertMock, false];
      },
      useUpdate: (config: {
        onSuccess?: (dashboard: Dashboard.T) => void;
        onError?: (error: Error) => void;
      }) => {
        return useMutation({ ...config, mutationFn: updateMock });
      },
    },
  };
});

vi.mock("@/utils/notifications/notify", () => {
  return { notifyError };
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

type SavedPageItem = { type: string; props: { mapId?: string } };

const MAP_ID = "00000000-0000-4000-8000-0000000000f5" as AvaMap.Id;
const DASHBOARD = createPartialDoubleForTest<Dashboard.T>({
  __type: "Dashboard",
  id: "00000000-0000-4000-8000-000000000001",
  name: "Weekly coverage",
  config: {
    root: { props: { title: "Weekly coverage" } },
    content: [{ type: "HeadingBlock", props: { id: "h-1", text: "Week 34" } }],
  },
  updatedAt: "2026-11-02T00:00:00.000Z",
  createdAt: "2026-11-01T00:00:00.000Z",
});

function _render(): { onClose: ReturnType<typeof vi.fn> } {
  const onClose = vi.fn();
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(
    (
      <QueryClientProvider client={queryClient}>
        <AvandarAppProvider>
          <AddMapToDashboardModal
            mapId={MAP_ID}
            workspaceSlug="test-ws"
            onClose={onClose}
          />
        </AvandarAppProvider>
      </QueryClientProvider>
    ) as ReactElement,
  );
  return { onClose };
}

function _deferred(): { promise: Promise<void>; resolve: () => void } {
  let resolve = (): void => {};
  const promise = new Promise<void>((finish) => {
    resolve = finish;
  });
  return { promise, resolve };
}

describe("AddMapToDashboardModal", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getByIdMock.mockReset().mockResolvedValue(DASHBOARD);
    updateMock.mockReset().mockImplementation(async ({ data }) => {
      return { ...DASHBOARD, ...data };
    });
  });

  it("adds a Map block to the picked dashboard", async () => {
    useGetAllMock.mockReturnValue([[DASHBOARD], false]);
    _render();

    fireEvent.click(
      within(screen.getByRole("listbox")).getAllByRole("option")[0]!,
    );
    fireEvent.click(screen.getByRole("button", { name: /save to dashboard/i }));

    await waitFor(() => {
      expect(updateMock).toHaveBeenCalledOnce();
    });
    const { id, data } = updateMock.mock.calls[0]![0];
    const content = (data.config as { content: SavedPageItem[] }).content;
    expect(id).toBe(DASHBOARD.id);
    expect(
      content.map(({ type }) => {
        return type;
      }),
    ).toEqual(["HeadingBlock", "Map"]);
    expect(content.at(-1)).toMatchObject({ props: { mapId: MAP_ID } });
  });

  it("creates a dashboard holding the map when there are none yet", async () => {
    useGetAllMock.mockReturnValue([[], false]);
    _render();

    fireEvent.click(
      screen.getByRole("button", { name: /create dashboard & save/i }),
    );

    await waitFor(() => {
      expect(insertMock).toHaveBeenCalledOnce();
    });
    const { data } = insertMock.mock.calls[0]![0];
    const content = (data.config as { content: SavedPageItem[] }).content;
    expect(content).toHaveLength(1);
    expect(content[0]).toMatchObject({ type: "Map", props: { mapId: MAP_ID } });
  });

  it("waits for a pending editor save, reads the latest dashboard, and keeps both blocks", async () => {
    const editor = _deferred();
    const update = _deferred();
    let stored = DASHBOARD;
    DashboardSaveOrder.enqueueLatestSave({
      dashboardId: DASHBOARD.id,
      prepare: async () => {
        return DASHBOARD;
      },
      commit: async () => {
        await editor.promise;
        stored = {
          ...DASHBOARD,
          config: createPartialDoubleForTest<Dashboard.T["config"]>({
            ...(DASHBOARD.config as object),
            content: [
              { type: "HeadingBlock", props: { id: "h-1", text: "Week 34" } },
              { type: "HeadingBlock", props: { id: "h-2", text: "Editor" } },
            ],
          }),
        };
      },
    });
    getByIdMock.mockImplementation(async () => {
      return stored;
    });
    updateMock.mockImplementation(async ({ data }) => {
      await update.promise;
      stored = { ...stored, ...data };
      return stored;
    });
    useGetAllMock.mockReturnValue([[DASHBOARD], false]);
    try {
      const { onClose } = _render();
      fireEvent.click(
        within(screen.getByRole("listbox")).getAllByRole("option")[0]!,
      );
      const saveButton = screen.getByRole("button", {
        name: /save to dashboard/i,
      });
      await act(async () => {
        fireEvent.click(saveButton);
      });
      expect(getByIdMock).not.toHaveBeenCalled();
      expect(updateMock).not.toHaveBeenCalled();
      expect(saveButton).toBeDisabled();
      let hasOpened = false;
      const opening = DashboardSaveOrder.waitForSaves(DASHBOARD.id).then(() => {
        hasOpened = true;
      });
      await DashboardSaveOrder.waitForSaves(
        "00000000-0000-4000-8000-000000000099" as Dashboard.Id,
      );
      expect(hasOpened).toBe(false);

      await act(async () => {
        editor.resolve();
      });
      await waitFor(() => {
        expect(updateMock).toHaveBeenCalledOnce();
      });
      expect(getByIdMock).toHaveBeenCalledWith({ id: DASHBOARD.id });
      expect(hasOpened).toBe(false);
      expect(onClose).not.toHaveBeenCalled();
      await act(async () => {
        update.resolve();
        await opening;
      });
      await waitFor(() => {
        expect(onClose).toHaveBeenCalledOnce();
      });
      const { content } = stored.config as { content: SavedPageItem[] };
      expect(content.map(prop("type"))).toEqual([
        "HeadingBlock",
        "HeadingBlock",
        "Map",
      ]);
      expect(content.at(-1)).toMatchObject({ props: { mapId: MAP_ID } });
      expect(stored.config).toMatchObject({
        root: { props: { title: "Weekly coverage" } },
      });
      expect(notifyError).not.toHaveBeenCalled();
    } finally {
      editor.resolve();
      update.resolve();
      await DashboardSaveOrder.waitForSaves(DASHBOARD.id);
    }
  });

  it.each(["read", "update"] as const)(
    "reports one %s failure and allows another append without closing",
    async (failure) => {
      if (failure === "read") {
        getByIdMock.mockRejectedValueOnce("Read failed");
      } else {
        updateMock.mockRejectedValueOnce(new Error("Update failed"));
      }
      useGetAllMock.mockReturnValue([[DASHBOARD], false]);
      const { onClose } = _render();
      fireEvent.click(
        within(screen.getByRole("listbox")).getAllByRole("option")[0]!,
      );
      const saveButton = screen.getByRole("button", {
        name: /save to dashboard/i,
      });
      fireEvent.click(saveButton);
      await waitFor(() => {
        expect(notifyError).toHaveBeenCalledOnce();
      });
      expect(notifyError).toHaveBeenCalledWith(
        failure === "read"
          ? "Could not add the map: Read failed"
          : "Could not add the map: Update failed",
      );
      expect(onClose).not.toHaveBeenCalled();
      if (failure === "read") {
        expect(updateMock).not.toHaveBeenCalled();
      }
      await waitFor(() => {
        expect(saveButton).not.toBeDisabled();
      });
      fireEvent.click(saveButton);
      await waitFor(() => {
        expect(onClose).toHaveBeenCalledOnce();
      });
      await DashboardSaveOrder.waitForSaves(DASHBOARD.id);
      expect(notifyError).toHaveBeenCalledOnce();
    },
  );
});

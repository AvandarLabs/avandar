/**
 * Tests click-time dataset re-resolution, stale workspace/identity/selection
 * guards, and double-click protection in `CreateMapButton`.
 */
import { Model } from "@avandar/models";
import { i18n } from "@lingui/core";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AvaMapConfig } from "$/models/AvaMap/AvaMapConfig/AvaMapConfig";
import { messages as esMessages } from "@/i18n/locales/es/messages";
import {
  act,
  fireEvent,
  render as baseRender,
  screen,
  waitFor,
} from "@/test-utils";
import { CreateMapButton } from "@/views/GisApp/MapListView/CreateMapButton";
import type { AvaMap } from "$/models/AvaMap/AvaMap";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { User } from "$/models/User/User";
import type { UserProfile } from "$/models/User/UserProfile";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { ReactElement } from "react";

const WORKSPACE_A = "00000000-0000-4000-8000-0000000000aa" as Workspace.Id;
const WORKSPACE_B = "00000000-0000-4000-8000-0000000000ab" as Workspace.Id;
const D1 = "bbbbbbbb-2222-4222-8222-bbbbbbbbbbbb" as Dataset.Id;
const D2 = "cccccccc-3333-4333-8333-cccccccccccc" as Dataset.Id;
const USER_1 = "00000000-0000-4000-8000-0000000000bb" as User.Id;
const USER_2 = "00000000-0000-4000-8000-0000000000bd" as User.Id;
const PROFILE_1 = "00000000-0000-4000-8000-0000000000cc" as UserProfile.Id;
const PROFILE_2 = "00000000-0000-4000-8000-0000000000cd" as UserProfile.Id;

const {
  insertMock,
  navigateMock,
  useInsertOptionsMock,
  useCurrentUserProfileMock,
  useCurrentWorkspaceMock,
  datasetGetAllMock,
} = vi.hoisted(() => {
  return {
    insertMock: vi.fn(),
    navigateMock: vi.fn(),
    useInsertOptionsMock: vi.fn(),
    useCurrentUserProfileMock: vi.fn(),
    useCurrentWorkspaceMock: vi.fn(),
    datasetGetAllMock: vi.fn(),
  };
});

vi.mock("@/hooks/workspaces/useCurrentWorkspace", () => {
  return { useCurrentWorkspace: useCurrentWorkspaceMock };
});
vi.mock("@/clients/datasets/DatasetClient/DatasetClient", () => {
  return { DatasetClient: { getAll: datasetGetAllMock } };
});
vi.mock("@/hooks/users/useCurrentUserProfile", () => {
  return { useCurrentUserProfile: useCurrentUserProfileMock };
});
vi.mock("@/clients/maps/AvaMapClient/AvaMapClient", () => {
  return {
    AvaMapClient: {
      QueryKeys: {
        getAll: () => {
          return ["maps"];
        },
      },
      useInsert: (options: unknown) => {
        useInsertOptionsMock(options);
        return [insertMock, false];
      },
    },
  };
});
vi.mock("@tanstack/react-router", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@tanstack/react-router")>();
  return {
    ...actual,
    useNavigate: () => {
      return navigateMock;
    },
  };
});

function _makeDataset(overrides: Partial<Dataset.T> = {}): Dataset.T {
  return Model.make("Dataset", {
    id: D1,
    name: "Requests",
    description: undefined,
    workspaceId: WORKSPACE_A,
    sourceType: "csv_file",
    ownerId: USER_1,
    ownerProfileId: PROFILE_1,
    isRestricted: false,
    dateOfLastSync: undefined,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-02T00:00:00.000Z",
    ...overrides,
  });
}

function _deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

type ButtonProps = { workspaceSlug?: string; datasetId?: string };
type RerenderButton = (updatedProps: ButtonProps) => void;

function _renderButton(props: ButtonProps = {}) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const wrap = (buttonProps: ButtonProps): ReactElement => {
    return (
      <QueryClientProvider client={queryClient}>
        <CreateMapButton
          workspaceSlug={buttonProps.workspaceSlug ?? "acme"}
          datasetId={buttonProps.datasetId}
        />
      </QueryClientProvider>
    );
  };
  const view = baseRender(wrap(props));
  return {
    ...view,
    rerenderButton: (updatedProps: ButtonProps) => {
      view.rerender(wrap(updatedProps));
    },
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  useCurrentWorkspaceMock.mockReturnValue({ id: WORKSPACE_A });
  useCurrentUserProfileMock.mockReturnValue([
    { userId: USER_1, profileId: PROFILE_1 },
    false,
  ]);
  datasetGetAllMock.mockResolvedValue([]);
});

describe("CreateMapButton click-time re-resolution", () => {
  it("freshly re-resolves the selected dataset on click and prevents accidental empty insert when revoked", async () => {
    datasetGetAllMock
      .mockResolvedValueOnce([_makeDataset()])
      .mockResolvedValueOnce([]);
    _renderButton({ datasetId: D1 });
    const button = await screen.findByRole("button", {
      name: "New map with Requests",
    });

    await act(async () => {
      fireEvent.click(button);
    });

    await waitFor(() => {
      expect(datasetGetAllMock).toHaveBeenCalledTimes(2);
    });
    expect(insertMock).not.toHaveBeenCalled();
  });

  it("blocks duplicate clicks during click-time re-resolution and inserts one map with the fresh dataset", async () => {
    const clickFetch = _deferred<Dataset.T[]>();
    datasetGetAllMock
      .mockResolvedValueOnce([_makeDataset()])
      .mockReturnValueOnce(clickFetch.promise);
    _renderButton({ datasetId: D1 });
    const button = await screen.findByRole("button", {
      name: "New map with Requests",
    });

    fireEvent.click(button);
    fireEvent.click(button);
    expect(datasetGetAllMock).toHaveBeenCalledTimes(2);
    expect(insertMock).not.toHaveBeenCalled();

    await act(async () => {
      clickFetch.resolve([_makeDataset({ name: "Requests Renamed" })]);
      await clickFetch.promise;
    });

    expect(insertMock).toHaveBeenCalledTimes(1);
    const inserted = insertMock.mock.calls[0]?.[0]?.data as AvaMap.T;
    expect(inserted.config.layers).toHaveLength(1);
    expect(inserted.config.layers[0]?.name).toBe("Requests Renamed");
    expect(inserted.config.layers[0]?.source.dataSource?.id).toBe(D1);
  });

  it("rejects insertion when selection, workspace, or user identity changes while awaiting click-time check", async () => {
    const scenarios: Array<(rerenderButton: RerenderButton) => void> = [
      (rerenderButton) => {
        rerenderButton({ datasetId: D2 });
      },
      (rerenderButton) => {
        useCurrentWorkspaceMock.mockReturnValue({ id: WORKSPACE_B });
        rerenderButton({ workspaceSlug: "other", datasetId: D1 });
      },
      (rerenderButton) => {
        useCurrentUserProfileMock.mockReturnValue([
          { userId: USER_2, profileId: PROFILE_2 },
          false,
        ]);
        rerenderButton({ datasetId: D1 });
      },
    ];

    for (const mutate of scenarios) {
      vi.clearAllMocks();
      useCurrentWorkspaceMock.mockReturnValue({ id: WORKSPACE_A });
      useCurrentUserProfileMock.mockReturnValue([
        { userId: USER_1, profileId: PROFILE_1 },
        false,
      ]);
      const clickFetch = _deferred<Dataset.T[]>();
      datasetGetAllMock
        .mockResolvedValueOnce([_makeDataset()])
        .mockReturnValueOnce(clickFetch.promise)
        .mockResolvedValue([]);

      const { rerenderButton, unmount } = _renderButton({ datasetId: D1 });
      const button = await screen.findByRole("button", {
        name: "New map with Requests",
      });
      fireEvent.click(button);
      mutate(rerenderButton);

      await act(async () => {
        clickFetch.resolve([_makeDataset()]);
        await clickFetch.promise;
      });
      expect(insertMock).not.toHaveBeenCalled();
      unmount();
    }
  });

  it("keeps ordinary New map creation working without extra dataset lookups", () => {
    _renderButton();
    fireEvent.click(screen.getByRole("button", { name: "New map" }));

    expect(datasetGetAllMock).not.toHaveBeenCalled();
    expect(insertMock).toHaveBeenCalledWith({
      data: expect.objectContaining({
        name: "Untitled map",
        workspaceId: WORKSPACE_A,
        config: AvaMapConfig.makeEmpty(),
      }),
    });
  });

  it("renders the translated Spanish preselected action label with dataset interpolation", async () => {
    const previousLocale = i18n.locale;
    i18n.load("es", esMessages);
    i18n.activate("es");
    datasetGetAllMock.mockResolvedValueOnce([_makeDataset()]);
    try {
      _renderButton({ datasetId: D1 });
      expect(
        await screen.findByRole("button", { name: "Nuevo mapa con Requests" }),
      ).toBeEnabled();
    } finally {
      i18n.activate(previousLocale || "en");
    }
  });

  it("does not navigate when a delayed insert settles after unmount, workspace/user/selection change, or mismatched workspaceId", () => {
    const getLastInsertOptions = () => {
      return useInsertOptionsMock.mock.lastCall?.[0] as {
        onSuccess?: (createdMap: { id: string; workspaceId: string }) => void;
        onSettled?: () => void;
      };
    };

    const delayedCases: Array<{
      label: string;
      createdWorkspaceId?: Workspace.Id;
      mutateDuringInsert: (controls: {
        rerenderButton: RerenderButton;
        unmount: () => void;
      }) => void;
    }> = [
      {
        label: "unmount",
        mutateDuringInsert: ({ unmount }) => {
          unmount();
        },
      },
      {
        label: "workspace switch",
        mutateDuringInsert: ({ rerenderButton }) => {
          useCurrentWorkspaceMock.mockReturnValue({ id: WORKSPACE_B });
          rerenderButton({ workspaceSlug: "other" });
        },
      },
      {
        label: "selection change",
        mutateDuringInsert: ({ rerenderButton }) => {
          rerenderButton({ datasetId: D2 });
        },
      },
      {
        label: "user change",
        mutateDuringInsert: ({ rerenderButton }) => {
          useCurrentUserProfileMock.mockReturnValue([
            { userId: USER_2, profileId: PROFILE_2 },
            false,
          ]);
          rerenderButton({});
        },
      },
      {
        label: "createdMap workspaceId mismatch",
        createdWorkspaceId: WORKSPACE_B,
        mutateDuringInsert: () => {},
      },
    ];

    delayedCases.forEach(({ createdWorkspaceId, mutateDuringInsert }) => {
      vi.clearAllMocks();
      useCurrentWorkspaceMock.mockReturnValue({ id: WORKSPACE_A });
      useCurrentUserProfileMock.mockReturnValue([
        { userId: USER_1, profileId: PROFILE_1 },
        false,
      ]);

      const { rerenderButton, unmount } = _renderButton({
        workspaceSlug: "acme",
      });
      fireEvent.click(screen.getByRole("button", { name: "New map" }));
      expect(insertMock).toHaveBeenCalledTimes(1);

      mutateDuringInsert({ rerenderButton, unmount });
      getLastInsertOptions().onSuccess?.({
        id: "00000000-0000-4000-8000-000000000099",
        workspaceId: createdWorkspaceId ?? WORKSPACE_A,
      });
      getLastInsertOptions().onSettled?.();

      expect(navigateMock).not.toHaveBeenCalled();
      unmount();
    });
  });

  it("navigates with the captured slug when context stays current and releases the guard after settlement", () => {
    const { unmount } = _renderButton({ workspaceSlug: "acme" });
    const getLastInsertOptions = () => {
      return useInsertOptionsMock.mock.lastCall?.[0] as {
        onSuccess?: (createdMap: { id: string; workspaceId: string }) => void;
        onSettled?: () => void;
      };
    };

    fireEvent.click(screen.getByRole("button", { name: "New map" }));
    // Duplicate click while insert is still in flight is ignored.
    fireEvent.click(screen.getByRole("button", { name: "New map" }));
    expect(insertMock).toHaveBeenCalledTimes(1);

    getLastInsertOptions().onSuccess?.({
      id: "00000000-0000-4000-8000-000000000099",
      workspaceId: WORKSPACE_A,
    });
    getLastInsertOptions().onSettled?.();

    expect(navigateMock).toHaveBeenCalledWith({
      to: "/$workspaceSlug/map/$mapId",
      params: {
        workspaceSlug: "acme",
        mapId: "00000000-0000-4000-8000-000000000099",
      },
    });
    unmount();
  });
});

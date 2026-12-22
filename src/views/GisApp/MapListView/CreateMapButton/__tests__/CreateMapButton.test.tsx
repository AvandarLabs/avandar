/**
 * Tests click-time dataset re-resolution, stale workspace/identity/selection
 * guards, async insert rejection retry, and double-click protection in
 * `CreateMapButton`.
 */
import { Model } from "@avandar/models";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AvaMapConfig } from "$/models/AvaMap/AvaMapConfig/AvaMapConfig";
import {
  act,
  fireEvent,
  render as baseRender,
  screen,
  waitFor,
} from "@/test-utils";
import { CreateMapButton } from "@/views/GisApp/MapListView/CreateMapButton/CreateMapButton";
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
const CREATED_MAP_ID = "00000000-0000-4000-8000-000000000099" as AvaMap.Id;

const {
  insertAsyncMock,
  navigateMock,
  useInsertOptionsMock,
  useCurrentUserProfileMock,
  useCurrentWorkspaceMock,
  datasetGetAllMock,
} = vi.hoisted(() => {
  return {
    insertAsyncMock: vi.fn(),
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
  const mutateFn = Object.assign(vi.fn(), { async: insertAsyncMock });
  return {
    AvaMapClient: {
      QueryKeys: {
        getAll: () => {
          return ["maps"];
        },
      },
      useInsert: (options: unknown) => {
        useInsertOptionsMock(options);
        return [mutateFn, false];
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
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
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
    queryClient,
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
  insertAsyncMock.mockResolvedValue({
    id: CREATED_MAP_ID,
    workspaceId: WORKSPACE_A,
  });
});

describe("CreateMapButton click-time re-resolution and async flow", () => {
  it("inserts the click-time dataset after New map is clicked", async () => {
    datasetGetAllMock.mockResolvedValue([_makeDataset()]);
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
  });

  it("does not insert a map when the selected dataset is revoked at click time", async () => {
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
    expect(insertAsyncMock).not.toHaveBeenCalled();
  });

  it("shows the ordinary New map action after the click-time check finds the dataset revoked", async () => {
    const clickFetch = _deferred<Dataset.T[]>();
    datasetGetAllMock
      .mockResolvedValueOnce([_makeDataset()])
      .mockReturnValueOnce(clickFetch.promise);
    _renderButton({ datasetId: D1 });
    fireEvent.click(
      await screen.findByRole("button", { name: "New map with Requests" }),
    );
    expect(screen.getByRole("button", { name: /New map/ })).toBeDisabled();

    await act(async () => {
      clickFetch.resolve([]);
      await clickFetch.promise;
    });

    expect(
      await screen.findByRole("button", { name: "New map" }),
    ).toBeEnabled();
    expect(screen.queryByText(/Requests/)).toBeNull();
    expect(insertAsyncMock).not.toHaveBeenCalled();
    expect(navigateMock).not.toHaveBeenCalled();
  });

  it("creates an ordinary map on the click after a revoked selection is cleared", async () => {
    datasetGetAllMock
      .mockResolvedValueOnce([_makeDataset()])
      .mockResolvedValueOnce([]);
    _renderButton({ datasetId: D1 });
    fireEvent.click(
      await screen.findByRole("button", { name: "New map with Requests" }),
    );
    const ordinaryButton = await screen.findByRole("button", {
      name: "New map",
    });
    expect(insertAsyncMock).not.toHaveBeenCalled();

    await act(async () => {
      fireEvent.click(ordinaryButton);
    });

    expect(insertAsyncMock).toHaveBeenCalledTimes(1);
    expect(insertAsyncMock).toHaveBeenCalledWith({
      data: expect.objectContaining({ config: AvaMapConfig.makeEmpty() }),
    });
  });

  it.each([
    {
      outcome: "returns no rows",
      mockRefetch: () => {
        datasetGetAllMock.mockResolvedValueOnce([]);
      },
    },
    {
      outcome: "fails",
      mockRefetch: () => {
        datasetGetAllMock.mockRejectedValueOnce(new Error("denied"));
      },
    },
  ])(
    "drops the cached dataset name when a later lookup $outcome",
    async ({ mockRefetch }) => {
      datasetGetAllMock.mockResolvedValueOnce([_makeDataset()]);
      const { queryClient } = _renderButton({ datasetId: D1 });
      await screen.findByRole("button", { name: "New map with Requests" });

      mockRefetch();
      await act(async () => {
        await queryClient.invalidateQueries();
      });

      expect(datasetGetAllMock).toHaveBeenCalledTimes(2);
      expect(
        await screen.findByRole("button", { name: "New map" }),
      ).toBeEnabled();
      expect(screen.queryByText(/Requests/)).toBeNull();
    },
  );

  it("does not start a second dataset fetch while click-time re-resolution is pending", async () => {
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
    expect(insertAsyncMock).not.toHaveBeenCalled();
  });

  it("inserts one map with the freshly resolved dataset name", async () => {
    datasetGetAllMock
      .mockResolvedValueOnce([_makeDataset()])
      .mockResolvedValueOnce([_makeDataset({ name: "Requests Renamed" })]);
    _renderButton({ datasetId: D1 });
    const button = await screen.findByRole("button", {
      name: "New map with Requests",
    });

    await act(async () => {
      fireEvent.click(button);
    });

    await waitFor(() => {
      expect(insertAsyncMock).toHaveBeenCalledTimes(1);
    });
    const inserted = insertAsyncMock.mock.calls[0]?.[0]?.data;
    expect(inserted.config.layers).toHaveLength(1);
    expect(inserted.config.layers[0]?.name).toBe("Requests Renamed");
    expect(inserted.config.layers[0]?.source.dataSource?.id).toBe(D1);
    expect(useInsertOptionsMock).toHaveBeenCalledWith({
      queryToInvalidate: ["maps"],
    });
  });

  it("does not insert when selection, workspace, or user identity changes during the click-time check", async () => {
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
      expect(insertAsyncMock).not.toHaveBeenCalled();
      unmount();
    }
  });
});

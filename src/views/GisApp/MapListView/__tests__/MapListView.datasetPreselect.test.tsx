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
import { MapListView } from "@/views/GisApp/MapListView/MapListView";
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

const {
  insertMock,
  deleteMock,
  navigateMock,
  permissionMock,
  useInsertOptionsMock,
  useDeleteOptionsMock,
  useCurrentUserProfileMock,
  useCurrentWorkspaceMock,
  datasetGetAllMock,
} = vi.hoisted(() => {
  return {
    insertMock: vi.fn(),
    deleteMock: vi.fn(),
    navigateMock: vi.fn(),
    permissionMock: vi.fn(),
    useInsertOptionsMock: vi.fn(),
    useDeleteOptionsMock: vi.fn(),
    useCurrentUserProfileMock: vi.fn(),
    useCurrentWorkspaceMock: vi.fn(),
    datasetGetAllMock: vi.fn(),
  };
});

vi.mock("@/hooks/workspaces/useCurrentWorkspace", () => {
  return {
    useCurrentWorkspace: useCurrentWorkspaceMock,
  };
});
vi.mock("@/clients/datasets/DatasetClient/DatasetClient", () => {
  return {
    DatasetClient: { getAll: datasetGetAllMock },
  };
});
vi.mock("@/hooks/users/useCurrentUserProfile", () => {
  return {
    useCurrentUserProfile: useCurrentUserProfileMock,
  };
});
vi.mock("@/hooks/permissions/useHasPermission/useHasPermission", () => {
  return {
    useHasPermission: permissionMock,
  };
});
vi.mock("@/clients/maps/AvaMapClient/AvaMapClient", () => {
  const mutateFn = Object.assign(insertMock, { async: insertMock });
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
      useDelete: (options: unknown) => {
        useDeleteOptionsMock(options);
        return [deleteMock, false];
      },
    },
  };
});
vi.mock("@/components/layouts/AppSlate/AppSlate", () => {
  return {
    AppSlate: ({
      children,
      title,
      toolbarButtonSection,
    }: {
      children: React.ReactNode;
      title?: string;
      toolbarButtonSection?: React.ReactNode;
    }) => {
      return (
        <main>
          <h1>{title}</h1>
          {toolbarButtonSection}
          {children}
        </main>
      );
    },
  };
});
vi.mock("@avandar/ui", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@avandar/ui")>();
  return {
    ...actual,
    Link: ({
      children,
      to,
      params,
      ...props
    }: {
      children: React.ReactNode;
      to: string;
      params: Record<string, string>;
    }) => {
      return (
        <a
          href={`/${params.workspaceSlug}/map/${params.mapId}`}
          data-route={to}
          {...props}
        >
          {children}
        </a>
      );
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

const USER_ID = "00000000-0000-4000-8000-0000000000bb" as User.Id;
const PROFILE_ID = "00000000-0000-4000-8000-0000000000cc" as UserProfile.Id;

function _makeMap(overrides: Partial<AvaMap.T> = {}): AvaMap.T {
  return Model.make("AvaMap", {
    id: "00000000-0000-4000-8000-000000000001" as AvaMap.Id,
    name: "Existing map",
    slug: undefined,
    description: undefined,
    isPublic: false,
    isRestricted: false,
    ownerId: USER_ID,
    ownerProfileId: PROFILE_ID,
    workspaceId: WORKSPACE_A,
    config: AvaMapConfig.makeEmpty(),
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-02T00:00:00.000Z",
    ...overrides,
  });
}
function _makeDataset(overrides: Partial<Dataset.T> = {}): Dataset.T {
  return Model.make("Dataset", {
    id: D1,
    name: "Requests",
    description: undefined,
    workspaceId: WORKSPACE_A,
    sourceType: "csv_file",
    ownerId: USER_ID,
    ownerProfileId: PROFILE_ID,
    isRestricted: false,
    dateOfLastSync: undefined,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-02T00:00:00.000Z",
    ...overrides,
  });
}
function _createDeferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}
function _renderList(
  props: {
    avaMaps?: readonly AvaMap.T[];
    workspaceSlug?: string;
    datasetId?: string;
  } = {},
) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const wrap = (nextProps: typeof props): ReactElement => {
    return (
      <QueryClientProvider client={queryClient}>
        <MapListView
          avaMaps={nextProps.avaMaps ?? []}
          workspaceSlug={nextProps.workspaceSlug ?? "test-workspace"}
          datasetId={nextProps.datasetId}
        />
      </QueryClientProvider>
    );
  };
  const result = baseRender(wrap(props));
  return {
    ...result,
    rerenderList: (nextProps: typeof props) => {
      result.rerender(wrap(nextProps));
    },
  };
}

describe("MapListView dataset preselection", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useCurrentWorkspaceMock.mockReturnValue({ id: WORKSPACE_A });
    datasetGetAllMock.mockResolvedValue([]);
    permissionMock.mockReturnValue(true);
    useCurrentUserProfileMock.mockReturnValue([
      { userId: USER_ID, profileId: PROFILE_ID },
      false,
    ]);
  });

  it("does not insert a map merely because the list remounted", async () => {
    datasetGetAllMock.mockResolvedValue([_makeDataset()]);
    const view = _renderList({ datasetId: D1 });
    expect(
      await screen.findByRole("button", { name: "New map with Requests" }),
    ).toBeEnabled();
    expect(insertMock).not.toHaveBeenCalled();
    view.unmount();
    _renderList({ datasetId: D1 });
    expect(
      await screen.findByRole("button", { name: "New map with Requests" }),
    ).toBeEnabled();
    expect(insertMock).not.toHaveBeenCalled();
  });

  it("inserts one map when New map is double-clicked", async () => {
    const pendingInsert = _createDeferred<AvaMap.T>();
    insertMock.mockReturnValueOnce(pendingInsert.promise);
    datasetGetAllMock.mockResolvedValue([_makeDataset()]);
    _renderList({ datasetId: D1 });
    const button = await screen.findByRole("button", {
      name: "New map with Requests",
    });
    fireEvent.click(button);
    fireEvent.click(button);
    await waitFor(() => {
      expect(insertMock).toHaveBeenCalledTimes(1);
    });
    expect(navigateMock).not.toHaveBeenCalled();
    const insertedData = insertMock.mock.calls[0]?.[0]?.data;
    expect(insertedData.config.layers).toHaveLength(1);
    expect(insertedData.config.layers[0]?.source.dataSource?.id).toBe(D1);
    await act(async () => {
      pendingInsert.resolve(_makeMap({ ...insertedData }));
      await pendingInsert.promise;
    });
    expect(navigateMock).toHaveBeenCalledTimes(1);
  });

  it("does not navigate after a failed create", async () => {
    datasetGetAllMock.mockResolvedValue([_makeDataset()]);
    insertMock.mockRejectedValue(new Error("insert failed"));
    _renderList({ datasetId: D1 });
    const newMapButton = await screen.findByRole("button", {
      name: "New map with Requests",
    });
    await act(async () => {
      fireEvent.click(newMapButton);
    });
    await waitFor(() => {
      expect(insertMock).toHaveBeenCalledTimes(1);
    });
    expect(navigateMock).not.toHaveBeenCalled();
  });

  it("retries the insert after a failed create", async () => {
    datasetGetAllMock.mockResolvedValue([_makeDataset()]);
    insertMock.mockRejectedValue(new Error("insert failed"));
    _renderList({ datasetId: D1 });
    const newMapButton = await screen.findByRole("button", {
      name: "New map with Requests",
    });
    await act(async () => {
      fireEvent.click(newMapButton);
    });
    await waitFor(() => {
      expect(insertMock).toHaveBeenCalledTimes(1);
    });
    await act(async () => {
      fireEvent.click(newMapButton);
    });
    await waitFor(() => {
      expect(insertMock).toHaveBeenCalledTimes(2);
    });
  });

  it("disables New map when the current user has no profile", async () => {
    datasetGetAllMock.mockResolvedValue([_makeDataset()]);
    const { rerenderList } = _renderList({ datasetId: D1 });
    await screen.findByRole("button", { name: "New map with Requests" });
    useCurrentUserProfileMock.mockReturnValue([undefined, false]);
    rerenderList({ datasetId: D1 });
    expect(screen.getByRole("button", { name: /New map/ })).toBeDisabled();
  });

  it("hides a foreign-workspace dataset and keeps New map enabled", async () => {
    const newMapButton = () => {
      return screen.getByRole("button", { name: "New map" });
    };
    datasetGetAllMock.mockResolvedValue([
      _makeDataset({ name: "Private dataset", workspaceId: WORKSPACE_B }),
    ]);
    _renderList({ datasetId: D1 });
    await waitFor(() => {
      expect(newMapButton()).toBeEnabled();
    });
    expect(screen.queryByText(/Private dataset/)).toBeNull();
  });

  it("ignores a stale dataset lookup after the workspace changes", async () => {
    const newMapButton = () => {
      return screen.getByRole("button", { name: "New map" });
    };
    const first = _createDeferred<Dataset.T[]>();
    const second = _createDeferred<Dataset.T[]>();
    datasetGetAllMock
      .mockReturnValueOnce(first.promise)
      .mockReturnValueOnce(second.promise);
    const { rerenderList } = _renderList({ datasetId: D2 });
    expect(newMapButton()).toBeDisabled();
    useCurrentWorkspaceMock.mockReturnValue({ id: WORKSPACE_B });
    rerenderList({ workspaceSlug: "workspace-b", datasetId: D2 });
    await act(async () => {
      first.resolve([_makeDataset({ id: D2, name: "Stale Dataset" })]);
      await first.promise;
    });
    expect(screen.queryByText(/Stale Dataset/)).toBeNull();
    expect(newMapButton()).toBeDisabled();
    await act(async () => {
      second.resolve([]);
      await second.promise;
    });
    await waitFor(() => {
      expect(newMapButton()).toBeEnabled();
    });
  });

  it("keeps New map enabled when the dataset lookup fails", async () => {
    const newMapButton = () => {
      return screen.getByRole("button", { name: "New map" });
    };
    datasetGetAllMock.mockRejectedValue(new Error("permission denied"));
    _renderList({ datasetId: D1 });
    await waitFor(() => {
      expect(newMapButton()).toBeEnabled();
    });
    expect(screen.queryByText(/permission denied/)).toBeNull();
  });
});

import { Model } from "@avandar/models";
import { modals } from "@mantine/modals";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AvaMapConfig } from "$/models/AvaMap/AvaMapConfig/AvaMapConfig";
import { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import { act, fireEvent, render as baseRender, screen } from "@/test-utils";
import { MapListView } from "@/views/GisApp/MapListView/MapListView";
import type { AvaMap } from "$/models/AvaMap/AvaMap";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { User } from "$/models/User/User";
import type { UserProfile } from "$/models/User/UserProfile";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { ReactElement } from "react";

const WORKSPACE_A = "00000000-0000-4000-8000-0000000000aa" as Workspace.Id;
const D1 = "bbbbbbbb-2222-4222-8222-bbbbbbbbbbbb" as Dataset.Id;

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

describe("MapListView", () => {
  const openConfirmModalMock = vi.fn<typeof modals.openConfirmModal>();

  beforeEach(() => {
    vi.clearAllMocks();
    useCurrentWorkspaceMock.mockReturnValue({ id: WORKSPACE_A });
    datasetGetAllMock.mockResolvedValue([]);
    openConfirmModalMock.mockReturnValue("delete-map");
    vi.spyOn(modals, "openConfirmModal").mockImplementation(
      openConfirmModalMock,
    );
    permissionMock.mockReturnValue(true);
    useCurrentUserProfileMock.mockReturnValue([
      { userId: USER_ID, profileId: PROFILE_ID },
      false,
    ]);
    deleteMock.mockImplementation(() => {
      const options = useDeleteOptionsMock.mock.lastCall?.[0];
      options.onSuccess?.();
    });
    insertMock.mockImplementation(async (params: { data: AvaMap.T }) => {
      return _makeMap({
        ...params.data,
        id: "00000000-0000-4000-8000-000000000002" as AvaMap.Id,
      });
    });
  });

  it("shows the empty Maps state copy", () => {
    const { container } = _renderList();
    expect(screen.getByRole("heading", { name: "Maps" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "No maps yet" })).toBeVisible();
    expect(container).toHaveTextContent("A map plots your datasets");
  });

  it("creates an untitled map and opens its editor", async () => {
    _renderList();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "New map" }));
    });
    expect(insertMock).toHaveBeenCalledWith({
      data: expect.objectContaining({
        name: "Untitled map",
        workspaceId: WORKSPACE_A,
        config: expect.objectContaining({ layers: [] }),
      }),
    });
    expect(navigateMock).toHaveBeenCalledWith({
      to: "/$workspaceSlug/map/$mapId",
      params: {
        workspaceSlug: "test-workspace",
        mapId: "00000000-0000-4000-8000-000000000002",
      },
    });
  });

  it("renders a map link with its layer count", () => {
    const avaMap = _makeMap({
      name: "Population map",
      config: {
        ..._makeMap().config,
        layers: [MapLayer.makeEmpty("L1"), MapLayer.makeEmpty("L2")],
      },
    });
    _renderList({ avaMaps: [avaMap], datasetId: D1 });
    const link = screen.getByRole("link", {
      name: "Open the map Population map",
    });
    expect(link).toHaveAttribute(
      "href",
      "/test-workspace/map/00000000-0000-4000-8000-000000000001",
    );
    expect(link).toHaveTextContent("2 layers");
  });

  it("hides create and delete actions for a viewer", () => {
    const avaMap = _makeMap({ name: "Population map" });
    permissionMock.mockReturnValue(false);
    _renderList({ avaMaps: [avaMap], datasetId: D1 });
    expect(screen.queryByRole("button", { name: /New map/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /Delete the map/ })).toBeNull();
    expect(datasetGetAllMock).not.toHaveBeenCalled();
  });

  it("deletes a map only after the confirm dialog is accepted", () => {
    const avaMap = _makeMap({ name: "Population map" });
    permissionMock.mockReturnValue(true);
    _renderList({ avaMaps: [avaMap] });
    fireEvent.click(screen.getByRole("button", { name: /Delete the map/ }));
    const confirmOptions = openConfirmModalMock.mock.lastCall?.[0];
    expect(confirmOptions?.title).toBe("Delete map?");
    expect(deleteMock).not.toHaveBeenCalled();
    act(() => {
      confirmOptions?.onConfirm?.();
    });
    expect(deleteMock).toHaveBeenCalledWith({
      id: "00000000-0000-4000-8000-000000000001",
    });
  });

  it("disables New map while the preselected dataset is loading", async () => {
    const datasetDeferred = _createDeferred<Dataset.T[]>();
    datasetGetAllMock.mockReturnValue(datasetDeferred.promise);
    _renderList({ datasetId: D1 });
    expect(screen.getByRole("button", { name: "New map" })).toBeDisabled();
    await act(async () => {
      datasetDeferred.resolve([_makeDataset()]);
      await datasetDeferred.promise;
    });
    expect(
      await screen.findByRole("button", { name: "New map with Requests" }),
    ).toBeEnabled();
  });
});

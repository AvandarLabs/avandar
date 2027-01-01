/** Route-adapter coverage for data page preview edit access. */
import { Model } from "@avandar/models";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { isNewFormatConfig } from "@/clients/dataPages/drafts/isNewFormatConfig/isNewFormatConfig";
import { render, screen, waitFor } from "@/test-utils";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { User } from "$/models/User/User";
import type { UserProfile } from "$/models/User/UserProfile";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { ReactNode } from "react";

const {
  canAccessResourceMock,
  freshCanAccessResourceMock,
  getDraftMock,
  getSessionMock,
  getByIdMock,
  hasDraftMock,
  isDesktopMock,
  isFlagEnabledMock,
  rpcMock,
  useCurrentUserMock,
  userClientWithCacheMock,
  userClientWithFetchQueryMock,
} = vi.hoisted(() => {
  return {
    canAccessResourceMock: vi.fn(),
    freshCanAccessResourceMock: vi.fn(),
    getDraftMock: vi.fn(),
    getSessionMock: vi.fn(),
    getByIdMock: vi.fn(),
    hasDraftMock: vi.fn(),
    isDesktopMock: vi.fn(),
    isFlagEnabledMock: vi.fn(),
    rpcMock: vi.fn(),
    useCurrentUserMock: vi.fn(),
    userClientWithCacheMock: vi.fn(),
    userClientWithFetchQueryMock: vi.fn(),
  };
});

vi.mock("$/platform/isDesktop", () => ({ isDesktop: isDesktopMock }));

vi.mock("$/ServerApiClient/createServerApiClient", () => ({
  createServerApiClient: () => ({ rpc: rpcMock }),
}));

vi.mock("@/clients/AuthClient/AuthClient", () => ({
  AuthClient: { getCurrentSession: getSessionMock },
}));

vi.mock("@/clients/dataPages/drafts/DataPageDraftClient/DataPageDraftClient", () => ({
  DataPageDraftClient: { getDraft: getDraftMock, hasDraft: hasDraftMock },
}));

vi.mock("@/config/FeatureFlagConfig", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/config/FeatureFlagConfig")>()),
  isFlagEnabled: isFlagEnabledMock,
}));

vi.mock("@/hooks/users/useCurrentUser", () => ({
  useCurrentUser: useCurrentUserMock,
}));

vi.mock("@/utils/Logger", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/utils/Logger")>();
  return { ...actual, Logger: { ...actual.Logger, error: vi.fn() } };
});

vi.mock("@/views/DataPageView/gadgets/data/useLiveGadgetDataSource", async () => {
  const { makeStubDataSource } = await import("@/views/DataPageView/gadgets/data/makeStubDataSource.testUtils");
  const source = makeStubDataSource({ load: vi.fn() });
  return { useLiveGadgetDataSource: () => source };
});

vi.mock("@tanstack/react-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@tanstack/react-router")>();
  return {
    ...actual,
    getRouteApi: () => ({ useRouteContext: () => ({ user: undefined }) }),
    Link: ({ children, params }: {
      children: ReactNode;
      params: { workspaceSlug: string; dataPageId: string };
    }) => (
      <a href={`/${params.workspaceSlug}/dashboards/edit/${params.dataPageId}`}>
        {children}
      </a>
    ),
  };
});

vi.mock("@avandar/ui", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@avandar/ui")>();
  return { ...actual, Link: ({ children }: { children: ReactNode }) => <a href="/acme/dashboards">{children}</a> };
});

vi.mock("@/clients/dataPages/DataPageClient/DataPageClient", () => {
  return { DataPageClient: { getById: getByIdMock } };
});

vi.mock("@/clients/UserClient", () => {
  return {
    UserClient: {
      canAccessResource: freshCanAccessResourceMock,
      withCache: userClientWithCacheMock,
    },
  };
});

// The viewer tree pulls the whole data-explorer stack in, and none of it is
// what an access test is about. `DataPageAccessDeniedView` stays real: it is
// the thing being asserted.
vi.mock("@/views/DataPagesApp/DataPageViewerView/DataPageViewerView", () => {
  return {
    DataPageViewerView: ({
      dataPage,
      highlightedTileId,
    }: {
      dataPage: DataPage.T;
      highlightedTileId?: string;
    }): ReactNode => {
      if (isNewFormatConfig(dataPage.config)) {
        return <h2>Reload to open this page</h2>;
      }
      return (
        <div
          data-testid="data-page-viewer"
          data-highlighted-tile-id={highlightedTileId ?? ""}
        >{dataPage.name}</div>
      );
    },
  };
});

vi.mock(
  "@/views/DataExplorerApp/DataExplorerStateManager/DataExplorerStateManager",
  () => {
    return {
      DataExplorerStateManager: {
        Provider: ({ children }: { children: ReactNode }): ReactNode => {
          return children;
        },
      },
    };
  },
);

const { Route } = await import("./$dataPageId");

type LoaderArgs = {
  context: { queryClient: QueryClient };
  params: { dataPageId: string; workspaceSlug: string };
};
type Loader = (args: LoaderArgs) => Promise<ReturnType<typeof Route.useLoaderData>>;

const DATA_PAGE_ID = "11111111-1111-4111-8111-111111111111" as DataPage.Id;
const WORKSPACE_ID = "22222222-2222-4222-8222-222222222222" as Workspace.Id;
const ACCOUNT_ID = "33333333-3333-4333-8333-333333333333" as User.Id;
const DIFFERENT_ACCOUNT_ID = "55555555-5555-4555-8555-555555555555" as User.Id;
const DRAFT_TITLE = "Draft title from storage";
const DRAFT_BODY = "Draft words from storage";

function _createDataPage(): DataPage.T {
  const now = new Date().toISOString();
  return Model.make("DataPage", {
    id: DATA_PAGE_ID,
    config: { root: { props: {} }, content: [] },
    createdAt: now,
    description: undefined,
    isPublic: false,
    isRestricted: true,
    pageType: "dashboard",
    name: "Dashboard preview route",
    ownerId: "33333333-3333-4333-8333-333333333333" as User.Id,
    ownerProfileId: "44444444-4444-4444-8444-444444444444" as UserProfile.Id,
    slug: "data-page-preview-route",
    updatedAt: now,
    visibility: "draft",
    workspaceId: WORKSPACE_ID,
  });
}

function _getLoader(): Loader {
  if (Route.options.loader === undefined) {
    throw new Error("The dashboard preview route must define a loader.");
  }

  return Route.options.loader as Loader;
}

function _createLoaderArgs(): LoaderArgs {
  return {
    context: { queryClient: new QueryClient() },
    params: { dataPageId: DATA_PAGE_ID, workspaceSlug: "acme" },
  };
}

function _createStoredDraft(document: unknown): {
  dataPageId: DataPage.Id;
  document: unknown;
  revision: number;
} {
  return { dataPageId: DATA_PAGE_ID, document, revision: 1 };
}

function _createDraftDocument(): DataPageDocument.T {
  return {
    ...DataPageDocument.makeEmpty(),
    header: { title: DRAFT_TITLE },
    blocks: [{
      id: "chart-1",
      type: "paragraph",
      content: [{ type: "text", text: DRAFT_BODY }],
    }],
  };
}

function _renderLoadedRoute(
  options: Readonly<{ data: Awaited<ReturnType<Loader>>; tile?: string; queryClient?: QueryClient }>,
): ReturnType<typeof render> {
  const { data, tile, queryClient = new QueryClient() } = options;
  vi.spyOn(Route, "useParams").mockReturnValue({ workspaceSlug: "acme" });
  vi.spyOn(Route, "useSearch").mockReturnValue({ tile });
  vi.spyOn(Route, "useLoaderData").mockReturnValue(data);
  const Component = Route.options.component as () => ReactNode;
  return render(
    <QueryClientProvider client={queryClient}>
      <Component />
    </QueryClientProvider>,
  );
}

/** Renders the route's own component with a loader result it would produce. */
function _renderPreviewComponent(
  options: Readonly<{ isAccessDenied: boolean; tile?: string }>,
): void {
  vi.spyOn(Route, "useParams").mockReturnValue({ workspaceSlug: "acme" });
  vi.spyOn(Route, "useSearch").mockReturnValue({ tile: options.tile });
  vi.spyOn(Route, "useLoaderData").mockReturnValue({
    kind: "legacy",
    dataPage: _createDataPage(),
    canEdit: !options.isAccessDenied,
    isAccessDenied: options.isAccessDenied,
  });
  const Component = Route.options.component as () => ReactNode;
  render(<Component />);
}

beforeEach(() => {
  getByIdMock.mockResolvedValue(_createDataPage());
  freshCanAccessResourceMock.mockResolvedValue(true);
  getDraftMock.mockResolvedValue(_createStoredDraft(_createDraftDocument()));
  getSessionMock.mockResolvedValue({ user: { id: ACCOUNT_ID } });
  hasDraftMock.mockResolvedValue(false);
  isDesktopMock.mockReturnValue(false);
  isFlagEnabledMock.mockReturnValue(false);
  rpcMock.mockResolvedValue(true);
  useCurrentUserMock.mockReturnValue({ id: ACCOUNT_ID });
  userClientWithCacheMock.mockReturnValue({
    withFetchQuery: userClientWithFetchQueryMock,
  });
  userClientWithFetchQueryMock.mockReturnValue({
    canAccessResource: canAccessResourceMock,
  });
});

afterEach(() => {
  vi.resetAllMocks();
  vi.restoreAllMocks();
});

describe("opening a saved draft at the preview address", () => {
  beforeEach(() => {
    isFlagEnabledMock.mockReturnValue(true);
    getByIdMock.mockResolvedValue({ ..._createDataPage(), config: {} });
  });

  it.each(["a new-format page", "a page with old content"])(
    "reads the saved draft for %s",
    async (format) => {
      if (format === "a page with old content") {
        getByIdMock.mockResolvedValue(_createDataPage());
      }
      hasDraftMock.mockResolvedValue(true);

      _renderLoadedRoute({ data: await _getLoader()(_createLoaderArgs()) });

      expect(await screen.findByRole("heading", { name: DRAFT_TITLE })).toBeVisible();
      expect(screen.getByText(DRAFT_BODY)).toBeVisible();
      expect(screen.getByText("Draft. Only people who can edit this page can see it.")).toBeVisible();
      expect(screen.getByRole("link", { name: "Edit" })).toHaveAttribute(
        "href", `/acme/dashboards/edit/${DATA_PAGE_ID}`,
      );
      expect(screen.queryByTestId("data-page-viewer")).not.toBeInTheDocument();
      expect(getDraftMock).toHaveBeenCalledWith({
        dataPageId: DATA_PAGE_ID,
        expectedAccountId: ACCOUNT_ID,
      });
    },
  );

  it("shows only the unpublished message to someone who cannot read the new draft", async () => {
    freshCanAccessResourceMock.mockResolvedValue(false);
    const data = await _getLoader()(_createLoaderArgs());
    const { container } = _renderLoadedRoute({ data });

    expect(screen.getByRole("heading", { name: "This page is not published yet" })).toBeVisible();
    expect(screen.getByText("It opens here once it is published.")).toBeVisible();
    expect(container).not.toHaveTextContent(_createDataPage().name);
    expect(container).not.toHaveTextContent(DRAFT_TITLE);
    expect(container).not.toHaveTextContent(DRAFT_BODY);
    expect(document.title).not.toContain(_createDataPage().name);
    expect(document.head).not.toHaveTextContent(_createDataPage().name);
    expect(JSON.stringify(data)).not.toContain(_createDataPage().name);
    expect(screen.queryByRole("link", { name: "Edit" })).not.toBeInTheDocument();
    expect(getDraftMock).not.toHaveBeenCalled();
  });

  it("reads the web draft when the separate role check hides the edit action", async () => {
    freshCanAccessResourceMock.mockResolvedValue(false);
    hasDraftMock.mockResolvedValue(true);

    _renderLoadedRoute({ data: await _getLoader()(_createLoaderArgs()) });

    expect(await screen.findByRole("heading", { name: DRAFT_TITLE })).toBeVisible();
    expect(screen.queryByRole("link", { name: "Edit" })).not.toBeInTheDocument();
  });

  it.each([true, false])(
    "keeps the reload notice with the flag off when draft readability is %s",
    async (canReadDraft) => {
      isFlagEnabledMock.mockReturnValue(false);
      hasDraftMock.mockResolvedValue(canReadDraft);

      _renderLoadedRoute({ data: await _getLoader()(_createLoaderArgs()) });

      expect(screen.getByRole("heading", { name: "Reload to open this page" })).toBeVisible();
      expect(hasDraftMock).not.toHaveBeenCalled();
      expect(getDraftMock).not.toHaveBeenCalled();
    },
  );

  it.each([true, false])(
    "keeps the published legacy content when no draft is readable and flag is %s",
    async (flag) => {
      isFlagEnabledMock.mockReturnValue(flag);
      const dataPage = { ..._createDataPage(), visibility: "workspace" as const };
      getByIdMock.mockResolvedValue(dataPage);
      freshCanAccessResourceMock.mockResolvedValue(false);

      _renderLoadedRoute({ data: await _getLoader()(_createLoaderArgs()) });

      expect(screen.getByTestId("data-page-viewer")).toHaveTextContent(dataPage.name);
      expect(getDraftMock).not.toHaveBeenCalled();
    },
  );

  it.each([
    ["newer", { ..._createDraftDocument(), version: DataPageDocument.VERSION + 1 }, "Reload to open this page"],
    ["invalid", { broken: true }, `We can't open ${_createDataPage().name}`],
  ] as const)("shows the existing notice for a %s draft", async (_status, document, title) => {
    hasDraftMock.mockResolvedValue(true);
    getDraftMock.mockResolvedValue(_createStoredDraft(document));

    _renderLoadedRoute({ data: await _getLoader()(_createLoaderArgs()) });

    const heading = await screen.findByRole("heading", { name: title });
    expect(heading).toBeVisible();
    expect(heading.closest(".mantine-Paper-root")).toBeInTheDocument();
    expect(screen.queryByText(DRAFT_BODY)).not.toBeInTheDocument();
  });

  it.each([true, false])("returns not found before reading the draft when the flag is %s", async (flag) => {
    isFlagEnabledMock.mockReturnValue(flag);
    getByIdMock.mockResolvedValue(undefined);

    await expect(_getLoader()(_createLoaderArgs())).rejects.toMatchObject({ isNotFound: true });
    expect(hasDraftMock).not.toHaveBeenCalled();
    expect(getDraftMock).not.toHaveBeenCalled();
  });

  it("focuses the exact linked tile in the reader", async () => {
    hasDraftMock.mockResolvedValue(true);

    _renderLoadedRoute({ data: await _getLoader()(_createLoaderArgs()), tile: "chart-1" });

    const tile = await screen.findByText(DRAFT_BODY);
    expect(tile).toHaveAttribute("data-tile-id", "chart-1");
    await waitFor(() => {
      expect(tile).toHaveFocus();
    });
  });

  it("rechecks the saved draft before showing its prior contents on reopening", async () => {
    hasDraftMock.mockResolvedValue(true);
    const data = await _getLoader()(_createLoaderArgs());
    const queryClient = new QueryClient();
    const first = _renderLoadedRoute({ data, queryClient });
    expect(await screen.findByRole("heading", { name: DRAFT_TITLE })).toBeVisible();
    first.unmount();
    getDraftMock.mockResolvedValue(undefined);

    _renderLoadedRoute({ data, queryClient });

    expect(screen.queryByText(DRAFT_TITLE)).not.toBeInTheDocument();
    expect(await screen.findByRole("heading", { name: "This page is not published yet" })).toBeVisible();
    expect(getDraftMock).toHaveBeenCalledTimes(2);
  });

  it("withholds the draft after the opening account changes", async () => {
    hasDraftMock.mockResolvedValue(true);
    const data = await _getLoader()(_createLoaderArgs());
    useCurrentUserMock.mockReturnValue({ id: DIFFERENT_ACCOUNT_ID });
    getSessionMock.mockResolvedValue({ user: { id: DIFFERENT_ACCOUNT_ID } });

    _renderLoadedRoute({ data });

    expect(screen.queryByText(DRAFT_TITLE)).not.toBeInTheDocument();
    expect(screen.queryByText(DRAFT_BODY)).not.toBeInTheDocument();
    expect(screen.queryByText(_createDataPage().name)).not.toBeInTheDocument();
    expect(getDraftMock).not.toHaveBeenCalled();
  });

  it("admits a saved desktop draft after both current grants are verified", async () => {
    isDesktopMock.mockReturnValue(true);
    hasDraftMock.mockResolvedValue(true);

    _renderLoadedRoute({ data: await _getLoader()(_createLoaderArgs()) });

    expect(await screen.findByRole("heading", { name: DRAFT_TITLE })).toBeVisible();
    expect(rpcMock).toHaveBeenCalledWith("util__auth_user_may_select_data_page", { p_data_page_id: DATA_PAGE_ID });
    expect(rpcMock).toHaveBeenCalledWith("data_pages__auth_user_has_draft_grant", { p_data_page_id: DATA_PAGE_ID });
  });

  it("shows an unpublished desktop page without its name when fresh authorization fails", async () => {
    isDesktopMock.mockReturnValue(true);
    hasDraftMock.mockResolvedValue(true);
    rpcMock.mockRejectedValue(new Error("Authorization could not be checked"));

    const { container } = _renderLoadedRoute({
      data: await _getLoader()(_createLoaderArgs()),
    });

    expect(await screen.findByRole("heading", {
      name: "This page is not published yet",
    })).toBeVisible();
    expect(container).not.toHaveTextContent(_createDataPage().name);
    expect(getDraftMock).not.toHaveBeenCalled();
  });

  it.each(["page denied", "draft denied", "unavailable"])(
    "keeps published legacy content on desktop when fresh authorization is %s",
    async (state) => {
      isDesktopMock.mockReturnValue(true);
      hasDraftMock.mockResolvedValue(true);
      const dataPage = { ..._createDataPage(), visibility: "workspace" as const };
      getByIdMock.mockResolvedValue(dataPage);
      rpcMock.mockImplementation(async (name: string) => {
        if (state === "unavailable") {
          throw new Error("Authorization could not be checked");
        }
        return name !== (state === "page denied"
          ? "util__auth_user_may_select_data_page"
          : "data_pages__auth_user_has_draft_grant");
      });

      _renderLoadedRoute({ data: await _getLoader()(_createLoaderArgs()) });

      expect(await screen.findByTestId("data-page-viewer")).toHaveTextContent(dataPage.name);
      expect(screen.queryByText(DRAFT_TITLE)).not.toBeInTheDocument();
      expect(getDraftMock).not.toHaveBeenCalled();
    },
  );
});

describe("/$workspaceSlug/dashboards/preview/$dataPageId", () => {
  it("provides viewer edit access to the preview component", async () => {
    const dataPage = _createDataPage();
    getByIdMock.mockResolvedValue(dataPage);
    canAccessResourceMock.mockResolvedValue(false);
    freshCanAccessResourceMock.mockResolvedValue(false);

    await expect(_getLoader()(_createLoaderArgs())).resolves.toEqual({
      kind: "legacy",
      canEdit: false,
      dataPage,
      isAccessDenied: true,
    });
    expect(freshCanAccessResourceMock).toHaveBeenCalledWith({
      resourceId: DATA_PAGE_ID,
      resourceType: "data_page",
      minRole: "editor",
    });
  });

  it("checks current preview edit access without reusing a cached permission", async () => {
    const dataPage = _createDataPage();
    getByIdMock.mockResolvedValue(dataPage);
    canAccessResourceMock.mockResolvedValue(true);
    freshCanAccessResourceMock.mockResolvedValue(false);

    await expect(_getLoader()(_createLoaderArgs())).resolves.toEqual({
      kind: "legacy",
      canEdit: false,
      dataPage,
      isAccessDenied: true,
    });
    expect(freshCanAccessResourceMock).toHaveBeenCalledWith({
      resourceId: DATA_PAGE_ID,
      resourceType: "data_page",
      minRole: "editor",
    });
    expect(userClientWithCacheMock).not.toHaveBeenCalled();
  });

  it("denies a viewer on a draft dashboard", async () => {
    // `draft` means the owner has not decided it is ready for anyone else.
    // That is the whole product meaning of the state.
    const dataPage = { ..._createDataPage(), visibility: "draft" as const };
    getByIdMock.mockResolvedValue(dataPage);
    freshCanAccessResourceMock.mockResolvedValue(false);

    const data = await _getLoader()(_createLoaderArgs());

    expect(data).toMatchObject({ isAccessDenied: true });
  });

  it("admits a viewer once the dashboard is published to the workspace", async () => {
    const dataPage = {
      ..._createDataPage(),
      visibility: "workspace" as const,
    };
    getByIdMock.mockResolvedValue(dataPage);
    freshCanAccessResourceMock.mockResolvedValue(false);

    const data = await _getLoader()(_createLoaderArgs());

    expect(data).toMatchObject({ isAccessDenied: false });
  });

  it("admits an editor on a draft, which is the whole point of preview", async () => {
    const dataPage = { ..._createDataPage(), visibility: "draft" as const };
    getByIdMock.mockResolvedValue(dataPage);
    freshCanAccessResourceMock.mockResolvedValue(true);

    const data = await _getLoader()(_createLoaderArgs());

    expect(data).toMatchObject({ isAccessDenied: false });
  });

  // The loader only computes the flag. Without these two the early return in
  // the component could be deleted and the suite would stay green while a
  // denied viewer got the data page rendered to them anyway.
  it("renders the access-denied view instead of the dashboard when denied", () => {
    _renderPreviewComponent({ isAccessDenied: true });

    expect(screen.getByText("You need access")).toBeInTheDocument();
    expect(screen.queryByTestId("data-page-viewer")).toBeNull();
  });

  it("renders the dashboard when access is allowed", () => {
    _renderPreviewComponent({ isAccessDenied: false });

    expect(screen.getByTestId("data-page-viewer")).toBeInTheDocument();
    expect(screen.queryByText("You need access")).toBeNull();
  });

  it("passes a linked tile id to the dashboard viewer", () => {
    _renderPreviewComponent({ isAccessDenied: false, tile: "DataViz-1" });

    expect(screen.getByTestId("data-page-viewer")).toHaveAttribute(
      "data-highlighted-tile-id",
      "DataViz-1",
    );
  });
});

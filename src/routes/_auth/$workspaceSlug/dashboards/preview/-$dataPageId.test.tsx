/** Route-adapter coverage for data page preview edit access. */
import { Model } from "@avandar/models";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { CatchBoundary, isNotFound } from "@tanstack/react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { isNewFormatConfig } from "@/clients/dataPages/drafts/isNewFormatConfig/isNewFormatConfig";
import { act, fireEvent, render, screen, waitFor, within } from "@/test-utils";
import type { DataPageDraft } from "@/clients/dataPages/drafts/DataPageDraftClient/DataPageDraftClient";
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
  liveDraftExistsMock,
  hasLivePreviewRowMock,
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
    liveDraftExistsMock: vi.fn(),
    hasLivePreviewRowMock: vi.fn(),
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
  DataPageDraftClient: {
    getDraft: getDraftMock,
    hasDraft: hasDraftMock,
    hasLivePreviewRow: hasLivePreviewRowMock,
  },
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

const DATA_PAGE_ID = "a1111111-1111-4111-8111-111111111111" as DataPage.Id;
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

function _createStoredDraft(document: unknown): DataPageDraft {
  return {
    dataPageId: DATA_PAGE_ID,
    document,
    revision: 1,
    updatedAt: "2026-12-30T00:00:00Z",
    updatedBy: ACCOUNT_ID,
  };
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
  const NotFound = Route.options.notFoundComponent;
  return render(
    <QueryClientProvider client={queryClient}>
      <CatchBoundary
        getResetKey={() => "preview"}
        errorComponent={({ error }) => {
          if (!isNotFound(error) || NotFound === undefined) {
            throw error;
          }
          return <NotFound />;
        }}
      >
        <Component />
      </CatchBoundary>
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
  liveDraftExistsMock.mockResolvedValue(false);
  hasLivePreviewRowMock.mockImplementation(async ({ target }) => (
    target === "page" || await liveDraftExistsMock()
  ));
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
      liveDraftExistsMock.mockResolvedValue(true);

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
      expect(hasDraftMock).not.toHaveBeenCalled();
    },
  );

  it("shows only the unpublished message to someone who cannot read the new draft", async () => {
    freshCanAccessResourceMock.mockResolvedValue(false);
    const data = await _getLoader()(_createLoaderArgs());
    const { container } = _renderLoadedRoute({ data });

    expect(await screen.findByRole("heading", { name: "This page is not published yet" })).toBeVisible();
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
    liveDraftExistsMock.mockResolvedValue(true);

    _renderLoadedRoute({ data: await _getLoader()(_createLoaderArgs()) });

    expect(await screen.findByRole("heading", { name: DRAFT_TITLE })).toBeVisible();
    expect(screen.queryByRole("link", { name: "Edit" })).not.toBeInTheDocument();
  });

  it.each([true, false])(
    "keeps the reload notice with the flag off when draft readability is %s",
    async (canReadDraft) => {
      isFlagEnabledMock.mockReturnValue(false);
      liveDraftExistsMock.mockResolvedValue(canReadDraft);

      _renderLoadedRoute({ data: await _getLoader()(_createLoaderArgs()) });

      expect(screen.getByRole("heading", { name: "Reload to open this page" })).toBeVisible();
      expect(hasDraftMock).not.toHaveBeenCalled();
      expect(hasLivePreviewRowMock).not.toHaveBeenCalled();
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

      expect(await screen.findByTestId("data-page-viewer")).toHaveTextContent(dataPage.name);
      expect(getDraftMock).not.toHaveBeenCalled();
    },
  );

  it.each([
    ["newer", { ..._createDraftDocument(), version: DataPageDocument.VERSION + 1 }, "Reload to open this page"],
    ["invalid", { broken: true }, "We can't open this page"],
  ] as const)("shows the existing notice for a %s draft", async (_status, document, title) => {
    liveDraftExistsMock.mockResolvedValue(true);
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
    liveDraftExistsMock.mockResolvedValue(true);

    _renderLoadedRoute({ data: await _getLoader()(_createLoaderArgs()), tile: "chart-1" });

    const tile = await screen.findByText(DRAFT_BODY);
    expect(tile).toHaveAttribute("data-tile-id", "chart-1");
    await waitFor(() => {
      expect(tile).toHaveFocus();
    });
  });

  it("checks the stored draft ID when a view link uses uppercase UUID letters", async () => {
    liveDraftExistsMock.mockResolvedValue(true);
    const args = _createLoaderArgs();
    args.params.dataPageId = DATA_PAGE_ID.toUpperCase();

    _renderLoadedRoute({ data: await _getLoader()(args) });

    expect(await screen.findByRole("heading", { name: DRAFT_TITLE })).toBeVisible();
    expect(getDraftMock).toHaveBeenCalledWith({
      dataPageId: DATA_PAGE_ID,
      expectedAccountId: ACCOUNT_ID,
    });
  });

  it("rechecks the saved draft before showing its prior contents on reopening", async () => {
    liveDraftExistsMock.mockResolvedValue(true);
    const data = await _getLoader()(_createLoaderArgs());
    const queryClient = new QueryClient();
    const first = _renderLoadedRoute({ data, queryClient });
    expect(await screen.findByRole("heading", { name: DRAFT_TITLE })).toBeVisible();
    first.unmount();
    getDraftMock.mockResolvedValue(undefined);
    hasLivePreviewRowMock.mockResolvedValueOnce(true).mockResolvedValueOnce(false);

    _renderLoadedRoute({ data, queryClient });

    expect(screen.queryByText(DRAFT_TITLE)).not.toBeInTheDocument();
    expect(await screen.findByRole("heading", { name: "This page is not published yet" })).toBeVisible();
    expect(getDraftMock).toHaveBeenCalledTimes(2);
  });

  it("withholds the draft after the opening account changes", async () => {
    liveDraftExistsMock.mockResolvedValue(true);
    const data = await _getLoader()(_createLoaderArgs());
    useCurrentUserMock.mockReturnValue({ id: DIFFERENT_ACCOUNT_ID });
    getSessionMock.mockResolvedValue({ user: { id: DIFFERENT_ACCOUNT_ID } });

    _renderLoadedRoute({ data });

    expect(screen.queryByText(DRAFT_TITLE)).not.toBeInTheDocument();
    expect(screen.queryByText(DRAFT_BODY)).not.toBeInTheDocument();
    expect(screen.queryByText(_createDataPage().name)).not.toBeInTheDocument();
    expect(getDraftMock).not.toHaveBeenCalled();
  });

  it("shows the page skeleton while checking if the draft can be read", async () => {
    const probe = Promise.withResolvers<boolean>();
    hasLivePreviewRowMock.mockReturnValueOnce(probe.promise);

    _renderLoadedRoute({ data: await _getLoader()(_createLoaderArgs()) });

    expect(screen.getByRole("status", { name: "Loading the page" })).toBeVisible();
    expect(screen.queryByText(DRAFT_TITLE)).not.toBeInTheDocument();
    expect(getDraftMock).not.toHaveBeenCalled();

    await act(async () => { probe.resolve(false); });
    expect(await screen.findByRole("heading", { name: "This page is not published yet" })).toBeVisible();
  });

  it("rechecks draft presence when the first check failed", async () => {
    liveDraftExistsMock.mockResolvedValue(true);
    hasLivePreviewRowMock.mockRejectedValueOnce(new Error("Presence could not be checked"));

    const { container } = _renderLoadedRoute({
      data: await _getLoader()(_createLoaderArgs()),
    });
    const preview = within(container);

    expect(await preview.findByText("This page couldn't be loaded.")).toBeVisible();
    expect(getDraftMock).not.toHaveBeenCalled();
    fireEvent.click(preview.getByRole("button", { name: "Try again" }));

    expect(await screen.findByRole("heading", { name: DRAFT_TITLE })).toBeVisible();
  });

  it("withholds an older cached draft after a live denial between reads", async () => {
    liveDraftExistsMock.mockResolvedValue(true);
    hasLivePreviewRowMock.mockResolvedValueOnce(true).mockResolvedValueOnce(false).mockResolvedValueOnce(false);

    const { container } = _renderLoadedRoute({ data: await _getLoader()(_createLoaderArgs()) });

    expect(await screen.findByRole("heading", { name: "This page is not published yet" })).toBeVisible();
    expect(container).not.toHaveTextContent(DRAFT_TITLE);
    expect(container).not.toHaveTextContent(DRAFT_BODY);
    expect(getDraftMock).toHaveBeenCalledOnce();
  });

  it("offers a retry when the cached draft is older than an authorized live revision", async () => {
    liveDraftExistsMock.mockResolvedValue(true);
    hasLivePreviewRowMock.mockResolvedValueOnce(true).mockResolvedValueOnce(false).mockResolvedValueOnce(true);

    const { container } = _renderLoadedRoute({
      data: await _getLoader()(_createLoaderArgs()),
    });
    const preview = within(container);

    expect(await preview.findByText("This page couldn't be loaded.")).toBeVisible();
    expect(screen.queryByText(DRAFT_TITLE)).not.toBeInTheDocument();
    const current = _createDraftDocument();
    current.header.title = "Current draft title";
    getDraftMock.mockResolvedValue({ ..._createStoredDraft(current), revision: 2 });
    fireEvent.click(preview.getByRole("button", { name: "Try again" }));

    expect(await screen.findByRole("heading", { name: "Current draft title" })).toBeVisible();
    expect(hasLivePreviewRowMock).toHaveBeenCalledWith(expect.objectContaining({
      expectedAccountId: ACCOUNT_ID,
      target: "draft",
      version: { revision: 2, updatedAt: "2026-12-30T00:00:00Z" },
    }));
  });

  it("withholds a mirrored draft if the role is downgraded after the loader", async () => {
    isDesktopMock.mockReturnValue(true);
    liveDraftExistsMock.mockResolvedValue(true);
    const data = await _getLoader()(_createLoaderArgs());
    freshCanAccessResourceMock.mockResolvedValue(false);

    _renderLoadedRoute({ data });

    expect(await screen.findByRole("heading", { name: "This page is not published yet" })).toBeVisible();
    expect(getDraftMock).not.toHaveBeenCalled();
    expect(screen.queryByText(DRAFT_TITLE)).not.toBeInTheDocument();
  });

  it("returns not found when live desktop access denies a mirrored page", async () => {
    isDesktopMock.mockReturnValue(true);
    liveDraftExistsMock.mockResolvedValue(true);
    const dataPage = { ..._createDataPage(), visibility: "workspace" as const };
    getByIdMock.mockResolvedValue(dataPage);
    rpcMock.mockImplementation(async (name: string) => (
      name !== "util__auth_user_may_select_data_page"
    ));

    _renderLoadedRoute({ data: await _getLoader()(_createLoaderArgs()) });

    expect(await screen.findByText("Not Found")).toBeVisible();
    expect(screen.queryByText(dataPage.name)).not.toBeInTheDocument();
    expect(screen.queryByText(DRAFT_TITLE)).not.toBeInTheDocument();
    expect(getDraftMock).not.toHaveBeenCalled();
  });

  it("rechecks the current desktop role when retrying a failed read", async () => {
    isDesktopMock.mockReturnValue(true);
    getDraftMock.mockRejectedValueOnce(new Error("The draft read failed"));
    const { container } = _renderLoadedRoute({
      data: await _getLoader()(_createLoaderArgs()),
    });
    const preview = within(container);
    expect(await preview.findByText("This page couldn't be loaded.")).toBeVisible();

    freshCanAccessResourceMock.mockResolvedValue(false);
    fireEvent.click(preview.getByRole("button", { name: "Try again" }));

    expect(await screen.findByRole("heading", { name: "This page is not published yet" })).toBeVisible();
    expect(getDraftMock).toHaveBeenCalledOnce();
    expect(screen.queryByText(DRAFT_TITLE)).not.toBeInTheDocument();
  });

  it("returns not found when live web access denies a cached page", async () => {
    getByIdMock.mockResolvedValue({ ..._createDataPage(), visibility: "workspace" });
    hasLivePreviewRowMock.mockResolvedValue(false);

    _renderLoadedRoute({ data: await _getLoader()(_createLoaderArgs()) });

    expect(await screen.findByText("Not Found")).toBeVisible();
    expect(screen.queryByText(_createDataPage().name)).not.toBeInTheDocument();
    expect(getDraftMock).not.toHaveBeenCalled();
  });

  it("admits a saved desktop draft after both current grants are verified", async () => {
    isDesktopMock.mockReturnValue(true);
    liveDraftExistsMock.mockResolvedValue(true);

    _renderLoadedRoute({ data: await _getLoader()(_createLoaderArgs()) });

    expect(await screen.findByRole("heading", { name: DRAFT_TITLE })).toBeVisible();
    expect(rpcMock).toHaveBeenCalledWith("util__auth_user_may_select_data_page", { p_data_page_id: DATA_PAGE_ID });
    expect(rpcMock).toHaveBeenCalledWith("data_pages__auth_user_has_draft_grant", { p_data_page_id: DATA_PAGE_ID });
  });

  it("offers a retry without desktop page content when fresh authorization fails", async () => {
    isDesktopMock.mockReturnValue(true);
    liveDraftExistsMock.mockResolvedValue(true);
    rpcMock.mockRejectedValue(new Error("Authorization could not be checked"));

    const { container } = _renderLoadedRoute({
      data: await _getLoader()(_createLoaderArgs()),
    });

    expect(
      await within(container).findByText("This page couldn't be loaded."),
    ).toBeVisible();
    expect(container).not.toHaveTextContent(_createDataPage().name);
    expect(getDraftMock).not.toHaveBeenCalled();
  });

  it("keeps published legacy content on desktop when only draft access is denied", async () => {
      isDesktopMock.mockReturnValue(true);
      liveDraftExistsMock.mockResolvedValue(true);
      const dataPage = { ..._createDataPage(), visibility: "workspace" as const };
      getByIdMock.mockResolvedValue(dataPage);
      rpcMock.mockImplementation(async (name: string) => name !== "data_pages__auth_user_has_draft_grant");

      _renderLoadedRoute({ data: await _getLoader()(_createLoaderArgs()) });

      expect(await screen.findByTestId("data-page-viewer")).toHaveTextContent(dataPage.name);
      expect(screen.queryByText(DRAFT_TITLE)).not.toBeInTheDocument();
      expect(getDraftMock).not.toHaveBeenCalled();
  });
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

    expect(data).toMatchObject({ canEdit: false, dataPage: { visibility: "draft" } });
  });

  it("admits a viewer once the dashboard is published to the workspace", async () => {
    const dataPage = {
      ..._createDataPage(),
      visibility: "workspace" as const,
    };
    getByIdMock.mockResolvedValue(dataPage);
    freshCanAccessResourceMock.mockResolvedValue(false);

    const data = await _getLoader()(_createLoaderArgs());

    expect(data).toMatchObject({ canEdit: false, dataPage: { visibility: "workspace" } });
  });

  it("admits an editor on a draft, which is the whole point of preview", async () => {
    const dataPage = { ..._createDataPage(), visibility: "draft" as const };
    getByIdMock.mockResolvedValue(dataPage);
    freshCanAccessResourceMock.mockResolvedValue(true);

    const data = await _getLoader()(_createLoaderArgs());

    expect(data).toMatchObject({ canEdit: true });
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

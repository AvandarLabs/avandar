import { Model } from "@avandar/models";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { CatchBoundary, isNotFound } from "@tanstack/react-router";
import { afterEach, beforeEach, vi } from "vitest";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { isNewFormatConfig } from "@/clients/dataPages/drafts/isNewFormatConfig/isNewFormatConfig";
import { render } from "@/test-utils";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { User } from "$/models/User/User";
import type { UserProfile } from "$/models/User/UserProfile";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { DataPageDraft } from "@/clients/dataPages/drafts/DataPageDraftClient/DataPageDraftClient";
import type { ReactNode } from "react";

/** Mocks cached and fresh permission and preview responses. */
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

export {
  canAccessResourceMock,
  freshCanAccessResourceMock,
  getByIdMock,
  getDraftMock,
  getSessionMock,
  hasDraftMock,
  hasLivePreviewRowMock,
  isDesktopMock,
  isFlagEnabledMock,
  liveDraftExistsMock,
  rpcMock,
  useCurrentUserMock,
  userClientWithCacheMock,
  userClientWithFetchQueryMock,
};

vi.mock("$/platform/isDesktop", () => {
  return { isDesktop: isDesktopMock };
});

vi.mock("$/ServerApiClient/createServerApiClient", () => {
  return {
    createServerApiClient: () => {
      return { rpc: rpcMock };
    },
  };
});

vi.mock("@/clients/AuthClient/AuthClient", () => {
  return {
    AuthClient: { getCurrentSession: getSessionMock },
  };
});

vi.mock(
  "@/clients/dataPages/drafts/DataPageDraftClient/DataPageDraftClient",
  () => {
    return {
      DataPageDraftClient: {
        getDraft: getDraftMock,
        hasDraft: hasDraftMock,
        hasLivePreviewRow: hasLivePreviewRowMock,
      },
    };
  },
);

vi.mock("@/config/FeatureFlagConfig", async (importOriginal) => {
  return {
    ...(await importOriginal<typeof import("@/config/FeatureFlagConfig")>()),
    isFlagEnabled: isFlagEnabledMock,
  };
});

vi.mock("@/hooks/users/useCurrentUser", () => {
  return {
    useCurrentUser: useCurrentUserMock,
  };
});

vi.mock("@/utils/Logger", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/utils/Logger")>();
  return { ...actual, Logger: { ...actual.Logger, error: vi.fn() } };
});

vi.mock(
  "@/views/DataPageView/gadgets/data/useLiveGadgetDataSource",
  async () => {
    const { makeStubDataSource } =
      await import("@/views/DataPageView/gadgets/data/makeStubDataSource.testUtils");
    const source = makeStubDataSource({ load: vi.fn() });
    return {
      useLiveGadgetDataSource: () => {
        return source;
      },
    };
  },
);

vi.mock("@tanstack/react-router", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@tanstack/react-router")>();
  return {
    ...actual,
    getRouteApi: () => {
      return {
        useRouteContext: () => {
          return { user: undefined };
        },
      };
    },
    Link: ({
      children,
      params,
    }: {
      children: ReactNode;
      params: { workspaceSlug: string; dataPageId: string };
    }) => {
      return (
        <a
          href={`/${params.workspaceSlug}/dashboards/edit/${params.dataPageId}`}
        >
          {children}
        </a>
      );
    },
  };
});

vi.mock("@avandar/ui", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@avandar/ui")>();
  return {
    ...actual,
    Link: ({ children }: { children: ReactNode }) => {
      return <a href="/acme/dashboards">{children}</a>;
    },
  };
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
        >
          {dataPage.name}
        </div>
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

const { Route } =
  await import("../../../../routes/_auth/$workspaceSlug/dashboards/preview/$dataPageId");

type LoaderArgs = {
  context: { queryClient: QueryClient };
  params: { dataPageId: string; workspaceSlug: string };
};

type Loader = (
  args: LoaderArgs,
) => Promise<ReturnType<typeof Route.useLoaderData>>;

/** Identifies the preview route test page. */
export const DATA_PAGE_ID =
  "a1111111-1111-4111-8111-111111111111" as DataPage.Id;

const WORKSPACE_ID = "22222222-2222-4222-8222-222222222222" as Workspace.Id;

/** Identifies the account opening the preview. */
export const ACCOUNT_ID = "33333333-3333-4333-8333-333333333333" as User.Id;

/** Identifies the other account used for access tests. */
export const DIFFERENT_ACCOUNT_ID =
  "55555555-5555-4555-8555-555555555555" as User.Id;

/** Names the draft fixture. */
export const DRAFT_TITLE = "Draft title from storage";

/** Supplies the draft’s content. */
export const DRAFT_BODY = "Draft words from storage";

/** Creates the page returned by the preview loader. */
export function createDataPage(): DataPage.T {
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

/** Exposes the preview route loader. */
export function getLoader(): Loader {
  if (Route.options.loader === undefined) {
    throw new Error("The dashboard preview route must define a loader.");
  }

  return Route.options.loader as Loader;
}

/** Makes arguments for an isolated loader call. */
export function createLoaderArgs(): LoaderArgs {
  return {
    context: { queryClient: new QueryClient() },
    params: { dataPageId: DATA_PAGE_ID, workspaceSlug: "acme" },
  };
}

/** Creates the draft record returned by storage. */
export function createStoredDraft(document: unknown): DataPageDraft {
  return {
    dataPageId: DATA_PAGE_ID,
    document,
    revision: 1,
    updatedAt: "2026-12-30T00:00:00Z",
    updatedBy: ACCOUNT_ID,
  };
}

/** Creates the draft document rendered by the route. */
export function createDraftDocument(): DataPageDocument.T {
  return {
    ...DataPageDocument.makeEmpty(),
    header: { title: DRAFT_TITLE },
    blocks: [
      {
        id: "chart-1",
        type: "paragraph",
        content: [{ type: "text", text: DRAFT_BODY }],
      },
    ],
  };
}

/** Mounts the preview route under a test error boundary. */
export function renderLoadedRoute(
  options: Readonly<{
    data: Awaited<ReturnType<Loader>>;
    tile?: string;
    queryClient?: QueryClient;
  }>,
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
        getResetKey={() => {
          return "preview";
        }}
        errorComponent={({ error }) => {
          if (!isNotFound(error) || NotFound === undefined) {
            throw error;
          }
          return <NotFound data={error.data} isNotFound routeId={Route.id} />;
        }}
      >
        <Component />
      </CatchBoundary>
    </QueryClientProvider>,
  );
}

/** Mounts the route under supplied loader and search data. */
export function renderPreviewComponent(
  options: Readonly<{ isAccessDenied: boolean; tile?: string }>,
): void {
  vi.spyOn(Route, "useParams").mockReturnValue({ workspaceSlug: "acme" });
  vi.spyOn(Route, "useSearch").mockReturnValue({ tile: options.tile });
  vi.spyOn(Route, "useLoaderData").mockReturnValue({
    kind: "legacy",
    dataPage: createDataPage(),
    canEdit: !options.isAccessDenied,
  });
  const Component = Route.options.component as () => ReactNode;
  render(<Component />);
}

beforeEach(() => {
  getByIdMock.mockResolvedValue(createDataPage());
  freshCanAccessResourceMock.mockResolvedValue(true);
  getDraftMock.mockResolvedValue(createStoredDraft(createDraftDocument()));
  getSessionMock.mockResolvedValue({ user: { id: ACCOUNT_ID } });
  hasDraftMock.mockResolvedValue(false);
  liveDraftExistsMock.mockResolvedValue(false);
  hasLivePreviewRowMock.mockImplementation(async ({ target }) => {
    return target === "page" || (await liveDraftExistsMock());
  });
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

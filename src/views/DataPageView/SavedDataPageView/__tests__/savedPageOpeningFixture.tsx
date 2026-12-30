import { notifications } from "@mantine/notifications";
import { createClient } from "@supabase/supabase-js";
import {
  act,
  cleanup,
  fireEvent,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, expect, vi } from "vitest";
import { DataPageDocument as draftDocumentModel } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { DataPageClient } from "@/clients/dataPages/DataPageClient/DataPageClient";
import { DataPageSaveOrder as legacySaveOrder } from "@/clients/dataPages/DataPageSaveOrder/DataPageSaveOrder";
import { DataPageAccessDenials as draftAccessDenials } from "@/clients/dataPages/drafts/DataPageAccessDenials/DataPageAccessDenials";
import {
  createTestClient,
  makeSession as makeDraftSession,
  DATA_PAGE_ID as DRAFT_PAGE_ID,
  WORKSPACE_ID as DRAFT_WORKSPACE_ID,
  USER_ID as DRAFT_USER_ID,
} from "@/clients/dataPages/drafts/DataPageDraftClient/__tests__/DataPageDraftClientTestFixtures";
import { DataPageDraftClient as draftClient } from "@/clients/dataPages/drafts/DataPageDraftClient/DataPageDraftClient";
import { dataPageDraftKeys } from "@/clients/dataPages/drafts/dataPageDraftQueries";
import { Route as savedPageRoute } from "@/routes/_auth/$workspaceSlug/dashboards/edit/$dataPageId";
import { createSavedDraftFetch } from "./createSavedDraftFetch";
import { openSavedPageWithUser } from "./savedPageOpeningRouter";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { User } from "$/models/User/User";
import type { Database } from "$/types/database.types";
import type { DataPageEditorSession } from "@/views/DataPageView/page/DataPageEditorSession";
import type { AuthChangeEvent, Session } from "@supabase/supabase-js";
import type { QueryClient } from "@tanstack/react-query";
import type { ReactNode } from "react";

/** Document model loaded with the saved-page fixture's mocks. */
export const DataPageDocument: typeof draftDocumentModel = draftDocumentModel;

/** Legacy save ordering used by the real editor route. */
export const DataPageSaveOrder: typeof legacySaveOrder = legacySaveOrder;

/** Access records used by the saved-page route tests. */
export const DataPageAccessDenials: typeof draftAccessDenials =
  draftAccessDenials;

/** Draft client loaded with the saved-page fixture's mocks. */
export const DataPageDraftClient: typeof draftClient = draftClient;

/** Editor route loaded with the saved-page fixture's mocks. */
export const Route: typeof savedPageRoute = savedPageRoute;

/** Creates the test session used by the draft API fixture. */
export const makeSession: typeof makeDraftSession = makeDraftSession;

/** Identifies the page shared by the saved-page suites. */
export const DATA_PAGE_ID: typeof DRAFT_PAGE_ID = DRAFT_PAGE_ID;

/** Identifies the workspace shared by the saved-page suites. */
export const WORKSPACE_ID: typeof DRAFT_WORKSPACE_ID = DRAFT_WORKSPACE_ID;

/** Identifies the editor account shared by the saved-page suites. */
export const USER_ID: typeof DRAFT_USER_ID = DRAFT_USER_ID;

/** Shares test authentication, access, and rendered session state. */
const mocks = vi.hoisted(() => {
  return {
    canAccess: vi.fn(),
    getById: vi.fn(),
    accountId: "",
    session: undefined as DataPageEditorSession | undefined,
    getCurrentSession: vi.fn<() => Promise<Session | undefined>>(),
    authListeners: new Set<
      (event: AuthChangeEvent, session: Session | null) => void
    >(),
  };
});
vi.mock("@/clients/UserClient", () => {
  return {
    UserClient: { canAccessResource: mocks.canAccess },
  };
});
vi.mock("@/clients/dataPages/DataPageClient/DataPageClient", () => {
  return {
    DataPageClient: {
      getById: mocks.getById,
      QueryKeys: {
        getAll: () => {
          return ["data-pages"];
        },
      },
    },
  };
});
vi.mock("@/clients/AuthClient/AuthClient", () => {
  return {
    AuthClient: {
      getCurrentSession: mocks.getCurrentSession,
      isManuallySignedOut: () => false,
      onAuthStateChange: (
        callback: (event: AuthChangeEvent, session: Session | null) => void,
      ) => {
        mocks.authListeners.add(callback);
        return {
          id: "access-test",
          callback,
          unsubscribe: () => {
            mocks.authListeners.delete(callback);
          },
        };
      },
    },
  };
});
vi.mock("@/components/layouts/AppSlate/AppSlate", () => {
  return {
    AppSlate: ({
      children,
      toolbarButtonSection,
    }: {
      children: ReactNode;
      toolbarButtonSection?: ReactNode;
    }) => {
      return (
        <div>
          {toolbarButtonSection}
          {children}
        </div>
      );
    },
  };
});
vi.mock("@/views/DataPagesApp/DataPageEditorView/DataPageEditorView", () => {
  return {
    DataPageEditorView: () => {
      return <p>Legacy editor</p>;
    },
  };
});
vi.mock(
  "@/views/DataPageView/page/PageSheet/PageSheet",
  async (importOriginal) => {
    const original =
      await importOriginal<
        typeof import("@/views/DataPageView/page/PageSheet/PageSheet")
      >();
    const { useDataPageEditorSession } =
      await import("@/views/DataPageView/page/DataPageEditorSession");
    return {
      PageSheet: () => {
        mocks.session = useDataPageEditorSession();
        return <original.PageSheet />;
      },
    };
  },
);

vi.mock(
  "@/clients/dataPages/DataPageRouteResolver/DataPageRouteResolver",
  () => {
    return {
      DataPageRouteResolver: {
        makeDataPageRouteOutcomeFromPublicRoute: async () => {
          return {
            kind: "render",
            dataPage: PAGE,
          };
        },
      },
    };
  },
);

/** The published row that backs the saved editor fixtures. */
export const PAGE = createPartialDoubleForTest<DataPage.T>({
  id: DATA_PAGE_ID,
  workspaceId: WORKSPACE_ID,
  name: "Meals",
  config: {},
});
/** Legacy content used by legacy routing regression tests. */
export const OLD_CONFIG = {
  /** The title used by the legacy editor. */
  root: { props: { title: "Meals" } },
  /** No blocks in the legacy draft fixture. */
  content: [],
};
/** The held copy returned by the HTTP draft fixture. */
export const COPY_ID = "34000000-0000-4000-8000-000000000005" as DataPage.Id;
/** A non-author account used to check cache isolation. */
export const OTHER_ACCOUNT_ID = "34000000-0000-4000-8000-000000000006";

/** Controls the HTTP fixture exposed to editor integration tests. */
export type DraftFixtureState = {
  /** The document returned by draft reads. */
  documentJson: unknown;
  /** Whether the draft row can be read. */
  hasDraft: boolean;
  /** Whether GETs must use the cached response. */
  offline: boolean;
  /** Cached draft responses keyed by authorization and URL. */
  cache: Map<string, string>;
  /** HTTP requests captured in call order. */
  requests: Array<{ url: URL; method: string; account: string }>;
  /** Emits the active account as a new authenticated session. */
  announceAccount: () => void;
  /** Whether the RPC accepts the current revision. */
  saveResult: "saved" | "stale";
  /** An optional barrier for opening the stored copy. */
  copyDraftRead: Promise<void> | undefined;
};

/** Controls the draft HTTP responses and keeps the current test's requests. */
export const draftFixtureState: DraftFixtureState = {
  documentJson: undefined,
  hasDraft: true,
  offline: false,
  cache: new Map(),
  requests: [],
  announceAccount: () => {},
  saveResult: "saved",
  copyDraftRead: undefined,
};

// Compile the lazy editor before timing the route's user interactions.
beforeAll(async () => {
  await import("@/views/DataPageView/SavedDataPageView/SavedDataPageView");
});

function _preloadPageLists(queryClient: QueryClient) {
  const pages = [
    ...DataPageClient.QueryKeys.getAll(),
    { where: { workspace_id: { eq: WORKSPACE_ID } } },
  ];
  const workspace = dataPageDraftKeys.summaries(WORKSPACE_ID);
  const summaries = [...workspace, USER_ID];
  const otherAccount = [...workspace, OTHER_ACCOUNT_ID];
  queryClient.setQueryData(pages, [PAGE]);
  queryClient.setQueryData(summaries, []);
  queryClient.setQueryData(otherAccount, []);
  return () => {
    return {
      pages: queryClient.getQueryState(pages)?.isInvalidated,
      summaries: queryClient.getQueryState(summaries)?.isInvalidated,
      otherAccount: queryClient.getQueryState(otherAccount)?.isInvalidated,
    };
  };
}

/** Edits the mounted editor and waits for its stale-save notice. */
export async function causeSavedPageConflict(text: string): Promise<void> {
  draftFixtureState.saveResult = "stale";
  act(() => {
    mocks.session!.editor.commands.insertContent(text);
  });
  await act(async () => {
    await mocks.session!.saving.saveNow();
  });
  await screen.findByText("Someone else changed this page");
}

async function _stayAfterCopyingOneVersion() {
  const { router } = await openSavedPage();
  await screen.findByRole("textbox", { name: "Page title" });
  await causeSavedPageConflict("First edit");
  fireEvent.click(screen.getByRole("button", { name: "Show their version" }));
  await screen.findByText("This is the newer version. Yours is still here.");
  await causeSavedPageConflict("Second edit");
  fireEvent.click(screen.getByRole("button", { name: "Show their version" }));
  await waitFor(() => {
    return expect(screen.getAllByText(/Your version from/)).toHaveLength(2);
  });
  fireEvent.click(
    screen.getAllByRole("button", { name: "Keep mine as a copy" })[0]!,
  );
  const dialog = await screen.findByRole("dialog");
  expect(within(dialog).getByText("Keep your version?")).toBeTruthy();
  fireEvent.click(within(dialog).getByRole("button", { name: "Stay" }));
  await waitFor(() => {
    return expect(screen.queryByRole("dialog")).toBeNull();
  });
  expect(router.state.location.pathname).toBe(
    `/acme/dashboards/edit/${DATA_PAGE_ID}`,
  );
  return router;
}

beforeEach(() => {
  mocks.accountId = USER_ID;
  mocks.authListeners.clear();
  mocks.getCurrentSession.mockReset().mockImplementation(async () => {
    return {
      ...makeSession(),
      user: { ...makeSession().user, id: mocks.accountId, email: "test@example.test" },
    };
  });
  mocks.canAccess.mockReset().mockResolvedValue(true);
  mocks.getById.mockReset().mockImplementation(async ({ id }) => {
    return { ...PAGE, id };
  });
  mocks.session = undefined;
  draftFixtureState.documentJson = {
    ...DataPageDocument.makeEmpty(),
    header: { title: "Meals" },
  };
  draftFixtureState.hasDraft = true;
  draftFixtureState.offline = false;
  draftFixtureState.cache = new Map();
  draftFixtureState.requests = [];
  draftFixtureState.saveResult = "saved";
  sessionStorage.clear();
  localStorage.clear();
  notifications.clean();
  vi.stubEnv("VITE_FEATURE_FLAGS", "enable-data-pages");
  draftFixtureState.copyDraftRead = undefined;
  const fetchDraft = createSavedDraftFetch({
    state: draftFixtureState,
    copyId: COPY_ID,
    authorId: USER_ID,
  });
  const db = createClient<Database>("https://drafts.example.test", "test-key", {
    global: { fetch: fetchDraft },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  vi.spyOn(db.auth, "getSession").mockImplementation(async () => {
    return {
      data: {
        session: {
          ...makeSession(`token-${mocks.accountId}`),
          user: { ...makeSession().user, id: mocks.accountId },
        },
      },
      error: null,
    };
  });
  vi.spyOn(db.auth, "onAuthStateChange").mockImplementation((callback) => {
    draftFixtureState.announceAccount = () => {
      const session = {
        ...makeSession(`token-${mocks.accountId}`),
        user: { ...makeSession().user, id: mocks.accountId, email: "test@example.test" },
      };
      void callback("SIGNED_IN", session);
      mocks.authListeners.forEach((listener) => {
        listener("SIGNED_IN", session);
      });
    };
    return {
      data: { subscription: { id: "test", callback, unsubscribe: () => {} } },
    };
  });
  const transport = createTestClient({
    getDbClient: () => {
      return db;
    },
  });
  vi.spyOn(DataPageDraftClient, "isCreatedLocally").mockImplementation(
    transport.client.isCreatedLocally,
  );
  vi.spyOn(DataPageDraftClient, "hasDraft").mockImplementation(
    transport.client.hasDraft,
  );
  vi.spyOn(DataPageDraftClient, "getDraft").mockImplementation(
    transport.client.getDraft,
  );
  vi.spyOn(DataPageDraftClient, "saveDraft").mockImplementation(
    transport.client.saveDraft,
  );
  vi.spyOn(DataPageDraftClient, "saveDraftWhileClosing").mockReturnValue(false);
  vi.spyOn(DataPageDraftClient, "createPageCopy").mockImplementation(
    transport.client.createPageCopy,
  );
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

/** Gives the test router the current saved-page fixture account. */
export function savedPageFixtureUser(): User.T {
  return createPartialDoubleForTest({
    id: mocks.accountId,
    email: "test@example.test",
  });
}

/** Opens the real editor route using the active fixture account. */
export function openSavedPage(
  options: Omit<Parameters<typeof openSavedPageWithUser>[0], "getUser"> = {},
): ReturnType<typeof openSavedPageWithUser> {
  return openSavedPageWithUser({
    ...options,
    getUser: savedPageFixtureUser,
  });
}

/**
 * Seeds the cached page list and lets tests inspect subsequent invalidation.
 */
export const preloadSavedPageLists: typeof _preloadPageLists =
  _preloadPageLists;

/**
 * Leaves one stopped version unresolved after dismissing its leave question.
 */
export const stayAfterCopyingOneVersion: typeof _stayAfterCopyingOneVersion =
  _stayAfterCopyingOneVersion;

export { mocks };

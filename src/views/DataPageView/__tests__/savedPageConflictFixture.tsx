import { I18nProvider } from "@lingui/react";
import { createTheme, MantineProvider, Popover } from "@mantine/core";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  createBrowserHistory,
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, vi } from "vitest";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { DataPageDraftClient } from "@/clients/dataPages/drafts/DataPageDraftClient/DataPageDraftClient";
import { i18n } from "@/i18n/i18n";
import { DataPageView } from "@/views/DataPageView/DataPageView";
import type { DataPageIdentity } from "@/views/DataPageView/DataPageView";
import type { DataPageEditorSession } from "@/views/DataPageView/page/DataPageEditorSession";
import type { DataPageStore } from "@/views/DataPageView/storage/DataPageStore.types";
import type { ReactNode } from "react";

const state = vi.hoisted(
  (): { session: DataPageEditorSession | undefined; accountId: string } => {
    return {
      session: undefined,
      accountId: "account-a",
    };
  },
);
vi.mock("@/hooks/users/useCurrentUser", () => {
  return {
    useCurrentUser: () => {
      return { id: state.accountId };
    },
  };
});
vi.mock("@/hooks/workspaces/useCurrentWorkspace", () => {
  return {
    useCurrentWorkspace: () => {
      return { id: "workspace" };
    },
  };
});
vi.mock("@/clients/AuthClient/AuthClient", () => {
  return {
    AuthClient: {
      getCurrentSession: async () => {
        return { user: { id: state.accountId } };
      },
    },
  };
});
vi.mock("@/components/layouts/AppSlate/AppSlate", () => {
  return {
    AppSlate: ({
      children,
      toolbarButtonSection,
      frameProps,
    }: {
      children: ReactNode;
      toolbarButtonSection: ReactNode;
      frameProps?: { "data-data-page-editor"?: string };
    }) => {
      return (
        <div {...frameProps}>
          {toolbarButtonSection}
          <div data-testid="scroll-area">{children}</div>
        </div>
      );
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
        state.session = useDataPageEditorSession();
        return <original.PageSheet />;
      },
    };
  },
);
const PAGE = {
  dataPageId: "page",
  workspaceId: "workspace",
  name: "Meals",
} as DataPageIdentity;

// The portal should stay visible in a DOM without browser layout.
const portalTheme = createTheme({
  components: {
    Popover: Popover.extend({
      defaultProps: { hideDetached: false, transitionProps: { duration: 0 } },
    }),
  },
});

beforeEach(() => {
  state.accountId = "account-a";
  vi.spyOn(DataPageDraftClient, "createPageCopy").mockRejectedValue(
    new Error("Unexpected copy request"),
  );
});
afterEach(() => {
  cleanup();
  state.session = undefined;
  vi.restoreAllMocks();
  vi.useRealTimers();
});

type ConflictRouterOptions = {
  store: DataPageStore;
  dev: boolean | undefined;
  browser: boolean | undefined;
  onOpenCopy: ReturnType<typeof vi.fn>;
  onCopiesSaved: ReturnType<typeof vi.fn>;
};

function _createConflictRouter(options: Readonly<ConflictRouterOptions>) {
  const { store, onOpenCopy, onCopiesSaved } = options;
  const root = createRootRoute();
  const editor = createRoute({
    getParentRoute: () => {
      return root;
    },
    path: "/",
    component: () => {
      return (
        <DataPageView
          store={store}
          page={options.dev ? undefined : PAGE}
          onOpenCopy={onOpenCopy}
          onCopiesSaved={onCopiesSaved}
        />
      );
    },
  });
  const destination = createRoute({
    getParentRoute: () => {
      return root;
    },
    path: "/next",
    component: () => {
      return <p>Destination</p>;
    },
  });
  const history = options.browser
    ? createBrowserHistory()
    : createMemoryHistory({ initialEntries: ["/"] });
  const router = createRouter({
    routeTree: root.addChildren([editor, destination]),
    history,
  });
  return router;
}

function _createConflictStore({
  save,
  document = { ...DataPageDocument.makeEmpty(), header: { title: "Meals" } },
}: Readonly<{
  save: DataPageStore["save"] | undefined;
  document?: DataPageDocument.T;
}>) {
  const store = {
    load: vi.fn<DataPageStore["load"]>(async () => {
      return {
        status: "ready" as const,
        document,
        revision: 1,
        pageType: "dashboard" as const,
      };
    }),
    save:
      save ??
      vi.fn(async () => {
        return { status: "stale" as const };
      }),
  };
  return store;
}

type OpenOptions = {
  dev?: boolean;
  save?: DataPageStore["save"];
  browser?: boolean;
  withPortals?: boolean;
  document?: DataPageDocument.T;
};

async function _open(options: OpenOptions = {}) {
  const store = _createConflictStore({
    save: options.save,
    document: options.document,
  });
  const onOpenCopy = vi.fn();
  const onCopiesSaved = vi.fn();
  const router = _createConflictRouter({
    store,
    onOpenCopy,
    onCopiesSaved,
    dev: options.dev,
    browser: options.browser,
  });
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(
    <I18nProvider i18n={i18n}>
      <MantineProvider
        env={options.withPortals ? "default" : "test"}
        theme={options.withPortals ? portalTheme : undefined}
      >
        <QueryClientProvider client={client}>
          <RouterProvider router={router} />
        </QueryClientProvider>
      </MantineProvider>
    </I18nProvider>,
  );
  await waitFor(() => {
    return expect(state.session?.editor).toBeTruthy();
  });
  return { store, router, onOpenCopy, onCopiesSaved };
}
async function _conflict(text = "My sentence") {
  act(() => {
    state.session!.editor.commands.insertContent(text);
  });
  await act(async () => {
    await state.session!.saving.saveNow();
  });
  await screen.findByText("Someone else changed this page");
}

/**
 * Opens a mounted editor with account-owned held versions for conflict tests.
 */
export const openConflictEditor: typeof _open = _open;

/** Inserts text and waits for the mounted editor's save conflict. */
export const triggerEditorConflict: typeof _conflict = _conflict;

/** Supplies the active test account and mounted editor session. */
export const conflictFixtureState: typeof state = state;

export { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
export {
  createTestClient,
  USER_ID,
} from "@/clients/dataPages/drafts/DataPageDraftClient/__tests__/DataPageDraftClientTestFixtures";
export { CopyNeedsWebError } from "@/clients/dataPages/drafts/DataPageDraftClient/CopyNeedsWebError";
export { DataPageDraftClient } from "@/clients/dataPages/drafts/DataPageDraftClient/DataPageDraftClient";
export { AddLine } from "@/views/DataPageView/editor/SlashMenu/AddLine/AddLine";

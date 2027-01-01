import { useMutation } from "@avandar/query-hooks";
import { QueryClient, QueryClientProvider, useQuery } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi, afterEach } from "vitest";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { DataPageDraftClient } from "@/clients/dataPages/drafts/DataPageDraftClient/DataPageDraftClient";
import * as pageTypeClient from "@/clients/dataPages/changeDataPageType/changeDataPageType";
import { NuxEvents } from "@/components/Nux/NuxEvents/NuxEvents";
import { fireEvent, waitFor, render, screen } from "@/test-utils";
import { DataPageListView } from "@/views/DataPagesApp/DataPageListView/DataPageListView";
import { getDataPageOfflineStatus } from "./getDataPageOfflineStatus";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { ReactNode } from "react";

/**
 * The ownership badge is driven by a comparison against the current user's
 * profile, which arrives one tick after the data pages do. These tests exist
 * because that gap is user-visible: the wrong default badges every card on the
 * grid and then un-badges them.
 */
const mocks = vi.hoisted(() => {
  return {
    userProfile: undefined as
      | { userId: string; profileId?: string }
      | undefined,
    isLoadingUserProfile: true,
    insert: vi.fn(),
    navigate: vi.fn(),
    notifyError: vi.fn(),
    logError: vi.fn(),
    rowTitle: undefined as string | undefined,
    rowsCalls: vi.fn(),
  };
});

vi.mock("./useDataPageRows", () => ({
  useDataPageRows: (pages: DataPage.T[]) => { mocks.rowsCalls(); return { rows: pages.map((dataPage) => ({ dataPage, title: mocks.rowTitle ?? dataPage.name, lastEditedAt: dataPage.updatedAt, isMine: true })), getOfflineStatus: () => "none" }; },
}));
vi.mock("./DataPageRowMenu/useCanEditDataPage", () => ({
  useCanEditDataPage: () => ({ canEdit: true, canCopy: true, isChecking: false, isUnavailable: false }),
}));
vi.mock("@tanstack/react-router", async (importOriginal) => {
  const original = await importOriginal<typeof import("@tanstack/react-router")>();
  return {
    ...original,
    useNavigate: () => mocks.navigate,
    useParams: () => ({ workspaceSlug: "acme" }),
    Link: ({ children }: { children: ReactNode }) => <a href="/page">{children}</a>,
  };
});

vi.mock("@/hooks/users/useCurrentUser", () => ({
  useCurrentUser: () => undefined,
}));

vi.mock("@/hooks/users/useCurrentUserProfile", () => {
  return {
    useCurrentUserProfile: (): readonly [unknown, boolean] => {
      return [mocks.userProfile, mocks.isLoadingUserProfile] as const;
    },
  };
});

vi.mock("@/hooks/workspaces/useCurrentWorkspace", () => {
  return {
    useCurrentWorkspace: () => {
      return { id: "workspace-1", slug: "acme", name: "Acme" };
    },
  };
});

vi.mock("@/clients/datasets/DatasetClient/DatasetClient", () => {
  return {
    DatasetClient: {
      useGetAll: () => {
        return [[], false] as const;
      },
    },
  };
});

vi.mock("@/clients/datasets/LocalDatasetClient/LocalDatasetClient", () => {
  return {
    LocalDatasetClient: {
      useGetAll: () => {
        return [[], false] as const;
      },
    },
  };
});

vi.mock("@/clients/dataPages/DataPageClient/DataPageClient", () => {
  return {
    DataPageClient: {
      QueryKeys: {
        getAll: () => {
          return ["data_pages"];
        },
      },
      insert: mocks.insert,
      useInsert: (options: Parameters<typeof useMutation>[0]) => {
        return useMutation({ ...options, mutationFn: mocks.insert });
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
      toolbarButtonSection: ReactNode;
    }): ReactNode => {
      return (
        <>
          {toolbarButtonSection}
          {children}
        </>
      );
    },
  };
});

function _makeDataPage(ownerId: string): DataPage.T {
  return {
    id: `dash-${ownerId}`,
    name: `Dashboard of ${ownerId}`,
    description: undefined,
    ownerId,
    visibility: "draft",
    updatedAt: "2026-08-01T00:00:00Z",
    config: {},
    pageType: "blank",
  } as DataPage.T;
}

function _renderList(dataPages: readonly DataPage.T[], extra: { isLoading?: boolean; error?: unknown; onRetry?: () => void } = {}) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const invalidate = vi.spyOn(client, "invalidateQueries");
  render(
    <QueryClientProvider client={client}>
      <DataPageListView dataPages={[...dataPages]} workspaceSlug="acme" {...extra} />
    </QueryClientProvider>,
  );
  return { client, invalidate };
}

describe("DataPageListView", () => {
  beforeEach(() => {
    mocks.userProfile = undefined;
    mocks.isLoadingUserProfile = true;
  });

  it("badges nothing while the current user's profile is still loading", () => {
    // With no profile there is no owner to compare against, and guessing
    // "someone else owns this" grape-badges every card, your own included,
    // until the profile lands a tick later.
    _renderList([_makeDataPage("me"), _makeDataPage("them")]);

    expect(screen.queryByText("Shared with you")).toBeNull();
  });

  it("badges only the dashboards you do not own once the profile arrives", () => {
    mocks.userProfile = { userId: "me" };
    mocks.isLoadingUserProfile = false;

    _renderList([_makeDataPage("me"), _makeDataPage("them")]);

    expect(screen.getAllByText("Shared with you")).toHaveLength(1);
  });
});

vi.mock("@/utils/notifications/notify", () => {
  return {
    notifyError: mocks.notifyError,
  };
});
vi.mock("@/utils/Logger", () => {
  return { Logger: { error: mocks.logError } };
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

it.each(["", "enable-data-pages"])(
  "creates through the selected format and opens the title (flags: %s)",
  async (flags) => {
    vi.stubEnv("VITE_FEATURE_FLAGS", flags);
    mocks.userProfile = { userId: "me", profileId: "profile" };
    mocks.isLoadingUserProfile = false;
    mocks.insert.mockReset().mockResolvedValue({ id: "created-page" });
    mocks.navigate.mockClear();
    const create = vi
      .spyOn(DataPageDraftClient, "createPage")
      .mockResolvedValue("created-page" as DataPage.Id);
    const event = vi.spyOn(NuxEvents, "emit");
    const { invalidate } = _renderList([_makeDataPage("me")]);
    fireEvent.click(screen.getByRole("button", { name: "Create a dashboard" }));
    await waitFor(() => {
      return expect(mocks.navigate).toHaveBeenCalledWith({
        to: "/$workspaceSlug/dashboards/edit/$dataPageId",
        params: { workspaceSlug: "acme", dataPageId: "created-page" },
        state: { startInTitle: true },
      });
    });
    if (flags) {
      expect(create).toHaveBeenCalledWith({
        workspaceId: "workspace-1",
        name: "Untitled dashboard",
        pageType: "blank",
        document: expect.objectContaining({
          version: DataPageDocument.VERSION,
          header: { title: "" },
        }),
      });
      expect(mocks.insert).not.toHaveBeenCalled();
    } else {
      expect(mocks.insert).toHaveBeenCalledOnce();
      expect(create).not.toHaveBeenCalled();
    }
    expect(event).toHaveBeenCalledWith("data_page.created", {
      dataPageId: "created-page",
    });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["data_pages"] });
    expect(invalidate).toHaveBeenCalledWith({
      queryKey: ["data-page-drafts", "summaries", "workspace-1"],
    });
  },
);
it.each([
  [
    "Unknown failure",
    "We couldn't confirm your dashboard was created. Check the dashboard list before trying again.",
  ],
  [
    new TypeError("Failed to fetch"),
    "We couldn't confirm your dashboard was created. Check the dashboard list before trying again.",
  ],
  [
    Object.assign(new Error("permission"), { code: "42501" }),
    "You can't create dashboards in this workspace. Ask your workspace admin for access.",
  ],
])(
  "keeps the list and rereads it after an unconfirmed creation",
  async (failure, message) => {
    vi.stubEnv("VITE_FEATURE_FLAGS", "enable-data-pages");
    mocks.userProfile = { userId: "me", profileId: "profile" };
    mocks.isLoadingUserProfile = false;
    mocks.navigate.mockClear();
    mocks.notifyError.mockClear();
    mocks.logError.mockClear();
    vi.spyOn(DataPageDraftClient, "createPage").mockRejectedValue(failure);
    const { invalidate } = _renderList([_makeDataPage("me")]);
    fireEvent.click(screen.getByRole("button", { name: "Create a dashboard" }));
    await waitFor(() => {
      return expect(mocks.notifyError).toHaveBeenCalledWith(message);
    });
    expect(mocks.notifyError).toHaveBeenCalledOnce();
    expect(mocks.navigate).not.toHaveBeenCalled();
    expect(mocks.logError).toHaveBeenCalledWith(
      failure,
      expect.objectContaining({ devMsg: expect.any(String) }),
    );
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["data_pages"] });
    expect(
      screen.getByRole("button", { name: "Create a dashboard" }),
    ).toBeEnabled();
  },
);
it("does not call a new-format page fully available offline", () => {
  expect(
    getDataPageOfflineStatus({
      dataPage: _makeDataPage("me"),
      workspaceDatasetIds: [],
      localDatasetIds: new Set(),
    }),
  ).toBe("none");
});

it("shows loading rows instead of an empty state when enabled", () => {
  vi.stubEnv("VITE_FEATURE_FLAGS", "enable-data-pages");
  _renderList([], { isLoading: true });
  expect(screen.getByLabelText("Loading pages")).toHaveAttribute("aria-busy", "true");
  expect(screen.queryByText("No dashboards to show")).toBeNull();
});
it("offers a retry when the page list fails", () => {
  vi.stubEnv("VITE_FEATURE_FLAGS", "enable-data-pages");
  const retry = vi.fn();
  _renderList([], { error: new Error("failed"), onRetry: retry });
  expect(screen.getByText("We couldn't load your pages.")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  expect(retry).toHaveBeenCalledOnce();
});

it("keeps the confirmed type and focused row when a cached page query fails to refresh", async () => {
  vi.stubEnv("VITE_FEATURE_FLAGS", "enable-data-pages");
  const pages = [_makeDataPage("me"), { ..._makeDataPage("them"), pageType: "dashboard" as const }];
  const queryKey = ["data_pages", "refresh-failure"];
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
  client.setQueryData(queryKey, pages);
  const load = vi.fn<() => Promise<DataPage.T[]>>().mockRejectedValue(new Error("List refresh failed"));
  vi.spyOn(pageTypeClient, "changeDataPageType").mockResolvedValue({ status: "changed", updatedAt: "2026-08-02T00:00:00Z" });
  const QueryBackedList = (): ReactNode => {
    const query = useQuery({ queryKey, queryFn: load });
    return <DataPageListView dataPages={query.data ?? []} workspaceSlug="acme" isLoading={query.isLoading} error={query.error} onRetry={() => { void query.refetch(); }} />;
  };
  render(<QueryClientProvider client={client}><QueryBackedList /></QueryClientProvider>);
  const table = screen.getByRole("table");
  const trigger = screen.getByRole("button", { name: "More for Dashboard of me" });
  trigger.focus();
  fireEvent.click(trigger);
  fireEvent.click(await screen.findByRole("menuitem", { name: "Change type" }));
  fireEvent.click(await screen.findByRole("menuitemradio", { name: "Article or blog post" }));

  await waitFor(() => expect(client.getQueryState(queryKey)?.status).toBe("error"));
  expect(load).toHaveBeenCalledOnce();
  expect(client.getQueryData(queryKey)).toEqual(pages);
  expect(screen.getByRole("table")).toBe(table);
  expect(screen.getByRole("cell", { name: "Article or blog post" })).toBeInTheDocument();
  await waitFor(() => expect(trigger).toHaveFocus());
  expect(screen.queryByText("We couldn't load your pages.")).not.toBeInTheDocument();
  fireEvent.click(trigger);
  fireEvent.click(await screen.findByRole("menuitem", { name: "Change type" }));
  expect(await screen.findByRole("menuitemradio", { name: "Article or blog post" })).toHaveAttribute("aria-checked", "true");
});

it.each([["Private draft", "Private draft"], ["", "Untitled page"], [undefined, "Reader title"]])("shows the readable title %j in the new list", (draftTitle, expected) => {
  vi.stubEnv("VITE_FEATURE_FLAGS", "enable-data-pages");
  mocks.rowTitle = draftTitle;
  _renderList([{ ..._makeDataPage("me"), name: "Reader title" }]);
  expect(screen.getByRole("link", { name: expected })).toBeInTheDocument();
  mocks.rowTitle = undefined;
});

it("keeps reader titles and does not request draft rows with the flag off", () => {
  vi.stubEnv("VITE_FEATURE_FLAGS", "");
  mocks.rowsCalls.mockClear();
  mocks.rowTitle = "Private draft";
  _renderList([{ ..._makeDataPage("me"), name: "Reader title" }]);
  expect(screen.getByText("Reader title")).toBeInTheDocument();
  expect(mocks.rowsCalls).not.toHaveBeenCalled();
  mocks.rowTitle = undefined;
});

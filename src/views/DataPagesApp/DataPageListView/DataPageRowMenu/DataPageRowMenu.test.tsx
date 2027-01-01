/** The list menu preserves access rules and reports the outcome of its actions. */
import { DirectionProvider } from "@mantine/core";
import { notifications } from "@mantine/notifications";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import * as serverApi from "$/ServerApiClient/createServerApiClient";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { AuthClient } from "@/clients/AuthClient/AuthClient";
import * as pageTypeClient from "@/clients/dataPages/changeDataPageType/changeDataPageType";
import { DataPageClient } from "@/clients/dataPages/DataPageClient/DataPageClient";
import * as storedCopy from "@/clients/dataPages/drafts/copyStoredDataPage/copyStoredDataPage";
import { dataPageDraftKeys } from "@/clients/dataPages/drafts/dataPageDraftQueries";
import { UserClient } from "@/clients/UserClient";
import { act, fireEvent, render, screen, waitFor, within } from "@/test-utils";
import { Logger } from "@/utils/Logger";
import { DataPageTable } from "../DataPageTable/DataPageTable";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { User } from "$/models/User/User";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { Session } from "@supabase/supabase-js";
import type { ComponentProps, ReactNode } from "react";
import type { DataPageListSearch } from "../DataPageListSearch";
import type { DataPageRow } from "../makeDataPageRows/makeDataPageRows";

const ACCOUNT = "author" as User.Id;
const OTHER_ACCOUNT = "another-account" as User.Id;
const WORKSPACE = "workspace" as Workspace.Id;
const CHANGED = { status: "changed", updatedAt: "2026-03-02T12:00:00.000001Z" } as const;
const PAGE = createPartialDoubleForTest<DataPage.T>({
  id: "source" as DataPage.Id,
  workspaceId: WORKSPACE,
  name: "Meals",
  pageType: "dashboard",
  visibility: "public",
  updatedAt: "2026-03-01T12:00:00Z",
});
const OWN_ROW: DataPageRow = {
  dataPage: PAGE,
  title: "Meals",
  isMine: true,
  isKnownToBeEditable: true,
  lastEditedAt: "2026-03-01T12:00:00Z",
};
const SHARED_ROW: DataPageRow = {
  ...OWN_ROW,
  isMine: false,
  isKnownToBeEditable: false,
};
const SECOND_ROW: DataPageRow = {
  ...OWN_ROW,
  dataPage: { ...PAGE, id: "other-page" as DataPage.Id, pageType: "blank" },
  title: "Another page",
};
const COPY = {
  status: "copied",
  dataPageId: "copied-page" as DataPage.Id,
  name: "Meals (copy)",
  missingPictureCount: 0,
} as const;
const mocks = vi.hoisted(() => ({
  accountId: "author",
  hasDraftGrant: vi.fn(),
  navigate: vi.fn(),
  online: true,
  platform: "web",
}));

vi.mock("@tanstack/react-router", async (original) => ({
  ...(await original<typeof import("@tanstack/react-router")>()),
  Link: ({
    children,
    params,
    to,
    ...props
  }: ComponentProps<"a"> & {
    params: { workspaceSlug: string; dataPageId: string };
    to: string;
  }) => (
    <a
      href={to.replace("$workspaceSlug", params.workspaceSlug).replace("$dataPageId", params.dataPageId)}
      {...props}
    >
      {children}
    </a>
  ),
  useNavigate: () => mocks.navigate,
  useParams: () => ({ workspaceSlug: "acme" }),
}));
vi.mock("@/hooks/users/useCurrentUser", () => ({
  useCurrentUser: () => ({ id: mocks.accountId }),
}));
vi.mock("@/hooks/usePlatformInfo/usePlatformInfo", () => ({
  usePlatformInfo: () => mocks.platform,
}));
vi.mock("@/lib/hooks/browser/useIsOnline/useIsOnline", () => ({
  useIsOnline: () => mocks.online,
}));

beforeEach(() => {
  mocks.accountId = ACCOUNT;
  mocks.online = true;
  mocks.platform = "web";
  mocks.navigate.mockReset().mockResolvedValue(undefined);
  mocks.hasDraftGrant.mockReset().mockResolvedValue(true);
  vi.spyOn(UserClient, "canAccessResource").mockResolvedValue(true);
  vi.spyOn(serverApi, "createServerApiClient").mockReturnValue(
    createPartialDoubleForTest<ReturnType<typeof serverApi.createServerApiClient>>({
      rpc: mocks.hasDraftGrant,
    }),
  );
  vi.spyOn(AuthClient, "getCurrentSession").mockImplementation(async () =>
    createPartialDoubleForTest<Session>({ user: { id: mocks.accountId } }),
  );
  vi.spyOn(storedCopy, "copyStoredDataPage").mockResolvedValue(COPY);
  vi.spyOn(pageTypeClient, "changeDataPageType").mockResolvedValue(CHANGED);
  vi.spyOn(notifications, "show").mockReturnValue("notification");
  vi.spyOn(Logger, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
});

function renderList(
  rows: DataPageRow[] = [OWN_ROW],
  search: DataPageListSearch = {},
  direction: "ltr" | "rtl" = "ltr",
) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: 6 * 60_000 } },
  });
  const makeTable = (pages: DataPageRow[]) => (
    <DataPageTable
      rows={pages}
      workspaceSlug="acme"
      search={search}
      onSearch={vi.fn()}
      getOfflineStatus={() => "none"}
    />
  );
  const rendered = render(
    makeTable(rows),
    {
      wrapper: ({ children }: { children: ReactNode }) => (
        <QueryClientProvider client={client}>
          <DirectionProvider initialDirection={direction} detectDirection={false}>
            {children}
          </DirectionProvider>
        </QueryClientProvider>
      ),
    },
  );
  const trigger = screen.getByRole("button", { name: "More for Meals" });
  return {
    client,
    trigger,
    refreshRows: (pages: DataPageRow[]) => rendered.rerender(makeTable(pages)),
  };
}

async function openMenu(trigger: HTMLElement) {
  fireEvent.click(trigger);
  return screen.findByRole("menuitem", { name: "Open" });
}

async function openTypeChoices() {
  fireEvent.click(await screen.findByRole("menuitem", { name: "Change type" }));
  return screen.findByRole("menuitemradio", { name: "Article or blog post" });
}

it("opens the reader from the first menu item while the title still links to edit", async () => {
  const { trigger } = renderList();
  const open = await openMenu(trigger);

  expect(open).toHaveAttribute("href", "/acme/dashboards/preview/source");
  expect(screen.getByRole("link", { name: "Meals" })).toHaveAttribute("href", "/acme/dashboards/edit/source");
  expect(screen.getAllByRole("menuitem").at(0)).toBe(open);
  expect(screen.getByRole("menuitem", { name: "Make a copy" })).toBeEnabled();
  expect(screen.getByRole("menuitem", { name: "Change type" })).toBeEnabled();
  expect(UserClient.canAccessResource).not.toHaveBeenCalled();
  expect(mocks.hasDraftGrant).not.toHaveBeenCalled();
});

it.each([
  { edit: true, grant: true, copy: true },
  { edit: true, grant: false, copy: false },
  { edit: false, grant: true, copy: false },
])("checks a shared row only when the menu opens for edit=$edit and draft grant=$grant", async ({ edit, grant, copy }) => {
  vi.mocked(UserClient.canAccessResource).mockResolvedValue(edit);
  mocks.hasDraftGrant.mockResolvedValue(grant);
  const { trigger } = renderList([SHARED_ROW]);

  expect(UserClient.canAccessResource).not.toHaveBeenCalled();
  expect(mocks.hasDraftGrant).not.toHaveBeenCalled();
  await openMenu(trigger);

  if (edit) {
    await waitFor(() => expect(screen.getByRole("menuitem", { name: "Change type" })).toBeEnabled());
  } else {
    expect(await screen.findByText("You can view this page, not change it")).toBeInTheDocument();
    expect(screen.queryByRole("menuitem", { name: "Change type" })).not.toBeInTheDocument();
  }
  expect(Boolean(screen.queryByRole("menuitem", { name: "Make a copy" }))).toBe(copy);
  expect(UserClient.canAccessResource).toHaveBeenCalledExactlyOnceWith({
    resourceId: PAGE.id,
    resourceType: "data_page",
    minRole: "editor",
  });
  expect(mocks.hasDraftGrant).toHaveBeenCalledExactlyOnceWith(
    "data_pages__auth_user_has_draft_grant",
    { p_data_page_id: PAGE.id },
  );
});

it("keeps the reader link usable offline and disables the write actions", async () => {
  mocks.online = false;
  const { trigger } = renderList();
  const open = await openMenu(trigger);

  expect(open).toHaveAttribute("href", "/acme/dashboards/preview/source");
  expect(screen.getByRole("menuitem", { name: "Make a copy" })).toBeDisabled();
  expect(screen.getByRole("menuitem", { name: "Change type" })).toBeDisabled();
  expect(screen.getByText("Needs a connection")).toBeInTheDocument();
  expect(UserClient.canAccessResource).not.toHaveBeenCalled();
});

it("shows both writes loading until the shared row permissions are known", async () => {
  const pending = Promise.withResolvers<boolean>();
  vi.mocked(UserClient.canAccessResource).mockReturnValue(pending.promise);
  const { trigger } = renderList([SHARED_ROW]);
  await openMenu(trigger);

  expect(screen.getByRole("menuitem", { name: "Make a copy" })).toBeDisabled();
  expect(screen.getByRole("menuitem", { name: "Change type" })).toBeDisabled();

  await act(() => pending.resolve(true));
  await waitFor(() => expect(screen.getByRole("menuitem", { name: "Make a copy" })).toBeEnabled());
});

it("checks both grants again on reopen and removes Copy when the draft grant is gone", async () => {
  const { trigger } = renderList([SHARED_ROW]);
  await openMenu(trigger);
  await waitFor(() => expect(screen.getByRole("menuitem", { name: "Make a copy" })).toBeEnabled());
  expect(UserClient.canAccessResource).toHaveBeenCalledOnce();
  expect(mocks.hasDraftGrant).toHaveBeenCalledOnce();
  fireEvent.click(trigger);
  await waitFor(() => expect(screen.queryByRole("menuitem", { name: "Open" })).not.toBeInTheDocument());

  const grant = Promise.withResolvers<boolean>();
  mocks.hasDraftGrant.mockReturnValueOnce(grant.promise);
  await openMenu(trigger);

  expect(UserClient.canAccessResource).toHaveBeenCalledTimes(2);
  expect(mocks.hasDraftGrant).toHaveBeenCalledTimes(2);
  expect(screen.getByRole("menuitem", { name: "Make a copy" })).toBeDisabled();
  expect(screen.getByRole("menuitem", { name: "Change type" })).toBeDisabled();

  await act(() => grant.resolve(false));
  await waitFor(() => expect(screen.getByRole("menuitem", { name: "Change type" })).toBeEnabled());
  expect(screen.queryByRole("menuitem", { name: "Make a copy" })).not.toBeInTheDocument();
});

it("leaves Open available when a shared row permission cannot be read", async () => {
  vi.mocked(UserClient.canAccessResource).mockRejectedValue(new Error("request failed"));
  const { trigger } = renderList([SHARED_ROW]);
  const open = await openMenu(trigger);

  expect(await screen.findByText("Needs a connection")).toBeInTheDocument();
  expect(open).toHaveAttribute("href", "/acme/dashboards/preview/source");
  expect(screen.getByRole("menuitem", { name: "Change type" })).toBeDisabled();
});

it("omits the copy action on desktop", async () => {
  mocks.platform = "desktop";
  const { trigger } = renderList();
  await openMenu(trigger);

  expect(screen.queryByRole("menuitem", { name: "Make a copy" })).not.toBeInTheDocument();
  expect(screen.getByRole("menuitem", { name: "Change type" })).toBeEnabled();
});

it("opens one copy with the title focused and refreshes the author's lists", async () => {
  const pending = Promise.withResolvers<typeof COPY>();
  vi.mocked(storedCopy.copyStoredDataPage).mockReturnValue(pending.promise);
  const { client, trigger } = renderList();
  const invalidate = vi.spyOn(client, "invalidateQueries");
  await openMenu(trigger);

  const copy = screen.getByRole("menuitem", { name: "Make a copy" });
  fireEvent.click(copy);
  fireEvent.click(copy);
  await waitFor(() => expect(storedCopy.copyStoredDataPage).toHaveBeenCalledExactlyOnceWith({
    dataPage: PAGE,
    expectedAccountId: ACCOUNT,
    translate: expect.any(Function),
  }));
  expect(trigger).toHaveAttribute("data-loading");

  await act(() => pending.resolve(COPY));
  await waitFor(() => expect(notifications.show).toHaveBeenCalledWith(
    expect.objectContaining({
      title: "This is the copy. The other page stays as it was.",
      color: "success",
    }),
  ));
  expect(mocks.navigate).toHaveBeenCalledExactlyOnceWith({
    to: "/$workspaceSlug/dashboards/edit/$dataPageId",
    params: { workspaceSlug: "acme", dataPageId: COPY.dataPageId },
    state: { startInTitle: true },
  });
  expect(invalidate).toHaveBeenCalledWith({
    queryKey: DataPageClient.QueryKeys.getAll(),
  });
  expect(invalidate).toHaveBeenCalledWith({
    queryKey: [...dataPageDraftKeys.summaries(WORKSPACE), ACCOUNT],
  });
});

it("does not open the copy or notify after the requesting account changes", async () => {
  const pending = Promise.withResolvers<typeof COPY>();
  vi.mocked(storedCopy.copyStoredDataPage).mockReturnValue(pending.promise);
  const { client, trigger } = renderList();
  const invalidate = vi.spyOn(client, "invalidateQueries");
  await openMenu(trigger);
  fireEvent.click(screen.getByRole("menuitem", { name: "Make a copy" }));

  await waitFor(() => expect(storedCopy.copyStoredDataPage).toHaveBeenCalledOnce());
  mocks.accountId = OTHER_ACCOUNT;
  await act(() => pending.resolve(COPY));
  await waitFor(() => expect(trigger).not.toHaveAttribute("data-loading"));

  expect(mocks.navigate).not.toHaveBeenCalled();
  expect(invalidate).not.toHaveBeenCalled();
  expect(notifications.show).not.toHaveBeenCalled();
});

it("does not show the success notification if the account changes during navigation", async () => {
  const navigation = Promise.withResolvers<void>();
  mocks.navigate.mockReturnValue(navigation.promise);
  const { trigger } = renderList();
  await openMenu(trigger);
  fireEvent.click(screen.getByRole("menuitem", { name: "Make a copy" }));

  await waitFor(() => expect(mocks.navigate).toHaveBeenCalledOnce());
  expect(notifications.show).not.toHaveBeenCalled();
  mocks.accountId = OTHER_ACCOUNT;
  await act(() => navigation.resolve());
  await waitFor(() => expect(trigger).not.toHaveAttribute("data-loading"));

  expect(notifications.show).not.toHaveBeenCalled();
});

it.each([
  [1, "1 picture could not be copied. Choose it again on this page."],
  [3, "3 pictures could not be copied. Choose them again on this page."],
] as const)("keeps a %s-picture warning on the copy for ten seconds", async (count, message) => {
  vi.mocked(storedCopy.copyStoredDataPage).mockResolvedValue({
    ...COPY,
    missingPictureCount: count,
  });
  const { trigger } = renderList();
  await openMenu(trigger);
  fireEvent.click(screen.getByRole("menuitem", { name: "Make a copy" }));

  await waitFor(() => expect(notifications.show).toHaveBeenCalledWith(
    expect.objectContaining({ color: "warning", autoClose: 10_000 }),
  ));
  const shown = vi.mocked(notifications.show).mock.calls[0]?.[0];
  render(<>{shown?.message}</>);
  expect(screen.getByText(message)).toBeInTheDocument();
});

it.each([
  { unreadable: true, title: "This page was made with a newer version of Avandar. Reload, then copy it." },
  { unreadable: false, title: "We couldn't make a copy. Try again." },
])("stays on the list when a copy fails with unreadable=$unreadable", async ({ unreadable, title }) => {
  const copy = vi.mocked(storedCopy.copyStoredDataPage);
  if (unreadable) {
    copy.mockResolvedValue({ status: "unreadable" });
  } else {
    copy.mockRejectedValue(new Error("request failed"));
  }
  const { trigger } = renderList();
  await openMenu(trigger);
  fireEvent.click(screen.getByRole("menuitem", { name: "Make a copy" }));

  await waitFor(() => expect(notifications.show).toHaveBeenCalledWith(
    expect.objectContaining({ title, color: "red" }),
  ));
  expect(mocks.navigate).not.toHaveBeenCalled();
});

it("offers all five types with the current type checked even when the list has only one type", async () => {
  const { trigger } = renderList();
  await openMenu(trigger);
  const choice = await openTypeChoices();

  expect(screen.getAllByRole("menuitemradio")).toHaveLength(5);
  expect(screen.getByRole("menuitemradio", { name: "Dashboard" })).toHaveAttribute("aria-checked", "true");
  fireEvent.click(choice);

  await waitFor(() => expect(
    vi.mocked(pageTypeClient.changeDataPageType).mock.calls.map(([options]) => options),
  ).toEqual([{ dataPageId: PAGE.id, pageType: "article" }]));
  expect(await screen.findByText("Type changed to Article or blog post")).toBeInTheDocument();
});

it("opens the type submenu to the left in RTL", async () => {
  const { trigger } = renderList([OWN_ROW], {}, "rtl");
  await openMenu(trigger);
  const submenu = screen.getByRole("menuitem", { name: "Change type" });
  fireEvent.keyDown(submenu, { key: "ArrowLeft" });

  const choice = await screen.findByRole("menuitemradio", { name: "Dashboard" });
  expect(choice.closest("[data-position]")).toHaveAttribute("data-position", "left-start");
});

it("shows the pending type in the table and filter while the saved rows still share a type", async () => {
  const pending = Promise.withResolvers<{ status: "publishing" }>();
  vi.mocked(pageTypeClient.changeDataPageType).mockReturnValue(pending.promise);
  const secondDashboard = {
    ...SECOND_ROW,
    dataPage: { ...SECOND_ROW.dataPage, pageType: "dashboard" as const },
  };
  const { trigger } = renderList([OWN_ROW, secondDashboard]);
  expect(screen.queryByRole("columnheader", { name: "Type" })).not.toBeInTheDocument();
  await openMenu(trigger);
  fireEvent.click(await openTypeChoices());

  expect(screen.getByRole("columnheader", { name: "Type" })).toBeInTheDocument();
  expect(screen.getByRole("cell", { name: "Article or blog post" })).toBeInTheDocument();
  fireEvent.click(screen.getByRole("combobox", { name: "Type" }));
  expect(await screen.findByRole("option", { name: "Article or blog post (1)", hidden: true })).toBeInTheDocument();
  expect(screen.getByRole("option", { name: "Dashboard (1)", hidden: true })).toBeInTheDocument();
  await act(() => pending.resolve({ status: "publishing" }));
});

it("keeps the edited row focused in the active filter until the saved type changes", async () => {
  const pending = Promise.withResolvers<typeof CHANGED>();
  vi.mocked(pageTypeClient.changeDataPageType).mockReturnValue(pending.promise);
  const { trigger, refreshRows } = renderList([OWN_ROW, SECOND_ROW], {
    type: "dashboard",
  });
  trigger.focus();
  await openMenu(trigger);
  fireEvent.click(await openTypeChoices());

  expect(screen.getByRole("cell", { name: "Article or blog post" })).toBeInTheDocument();
  expect(screen.getByRole("combobox", { name: "Type" })).toHaveValue("Dashboard (0)");
  await waitFor(() => expect(trigger).toHaveFocus());

  await act(() => pending.resolve(CHANGED));
  refreshRows([
    { ...OWN_ROW, dataPage: { ...PAGE, pageType: "article", updatedAt: CHANGED.updatedAt } },
    SECOND_ROW,
  ]);

  expect(screen.queryByRole("link", { name: "Meals" })).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Show all pages" })).toBeInTheDocument();
});

it.each(["saved", "rejected"] as const)(
  "keeps the selected filter available while a change to the other existing type is %s",
  async (outcome) => {
    const pending = Promise.withResolvers<typeof CHANGED>();
    vi.mocked(pageTypeClient.changeDataPageType).mockReturnValue(pending.promise);
    const articleRow = {
      ...SECOND_ROW,
      dataPage: { ...SECOND_ROW.dataPage, pageType: "article" as const },
    };
    const { client, trigger, refreshRows } = renderList([OWN_ROW, articleRow], {
      type: "dashboard",
    });
    const refresh = Promise.withResolvers<void>();
    const invalidate = vi.spyOn(client, "invalidateQueries").mockReturnValue(refresh.promise);
    expect(screen.getByRole("combobox", { name: "Type" })).toHaveValue("Dashboard (1)");
    trigger.focus();
    await openMenu(trigger);
    fireEvent.click(await openTypeChoices());

    expect(screen.getByRole("combobox", { name: "Type" })).toHaveValue("Dashboard (0)");
    expect(screen.getByRole("cell", { name: "Article or blog post" })).toBeInTheDocument();
    await waitFor(() => expect(trigger).toHaveFocus());

    if (outcome === "saved") {
      await act(() => pending.resolve(CHANGED));
      await waitFor(() => expect(invalidate).toHaveBeenCalledOnce());
      expect(screen.getByRole("combobox", { name: "Type" })).toHaveValue("Dashboard (0)");
      refreshRows([
        { ...OWN_ROW, dataPage: { ...PAGE, pageType: "article", updatedAt: CHANGED.updatedAt } },
        articleRow,
      ]);
      await act(() => refresh.resolve());

      expect(screen.queryByRole("combobox", { name: "Type" })).not.toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Show all pages" })).toBeInTheDocument();
    } else {
      await act(() => pending.reject(new Error("request failed")));

      await waitFor(() => expect(screen.getByRole("combobox", { name: "Type" })).toHaveValue("Dashboard (1)"));
      expect(screen.getByRole("cell", { name: "Dashboard" })).toBeInTheDocument();
      expect(trigger).toHaveFocus();
    }
  },
);

it("keeps the new type visible during refresh and returns focus to the same row menu", async () => {
  const newerRow = { ...SECOND_ROW, lastEditedAt: "2026-03-02T12:00:00Z" };
  const { client, trigger, refreshRows } = renderList([OWN_ROW, newerRow]);
  const refresh = Promise.withResolvers<void>();
  const invalidate = vi.spyOn(client, "invalidateQueries").mockReturnValue(refresh.promise);
  expect(screen.getAllByRole("row")[1]).toHaveTextContent("Another page");
  trigger.focus();
  await openMenu(trigger);
  const submenu = screen.getByRole("menuitem", { name: "Change type" });
  fireEvent.keyDown(submenu, { key: "ArrowRight" });
  fireEvent.click(await screen.findByRole("menuitemradio", { name: "Article or blog post" }));

  await waitFor(() => expect(invalidate).toHaveBeenCalledWith({
    queryKey: DataPageClient.QueryKeys.getAll(),
  }));
  expect(screen.getByRole("cell", { name: "Article or blog post" })).toBeInTheDocument();
  await waitFor(() => expect(trigger).toHaveFocus());

  refreshRows([
    newerRow,
    {
      ...OWN_ROW,
      dataPage: { ...PAGE, pageType: "article", updatedAt: CHANGED.updatedAt },
      lastEditedAt: "2026-03-03T12:00:00Z",
    },
  ]);
  await act(() => refresh.resolve());

  expect(screen.getAllByRole("row")[1]).toHaveTextContent("Meals");
  expect(screen.getByRole("cell", { name: "Article or blog post" })).toBeInTheDocument();
  expect(trigger).toHaveFocus();
});

it.each(["stale", "failed", "paused"] as const)(
  "lets the user choose again from the confirmed type while list refresh is %s",
  async (refreshState) => {
    const { client, trigger, refreshRows } = renderList([OWN_ROW, SECOND_ROW]);
    const invalidate = vi.spyOn(client, "invalidateQueries");
    const refresh = Promise.withResolvers<void>();
    invalidate.mockReturnValueOnce(refresh.promise).mockResolvedValue(undefined);
    await openMenu(trigger);
    const article = await openTypeChoices();
    await act(async () => {
      fireEvent.click(article);
    });
    await waitFor(() => expect(invalidate).toHaveBeenCalledOnce());
    await act(() => {
      if (refreshState === "failed") {
        refresh.reject(new Error("List refresh failed"));
      } else if (refreshState === "stale") {
        refresh.resolve();
      }
    });
    refreshRows([{ ...OWN_ROW }, SECOND_ROW]);

    expect(screen.getByRole("cell", { name: "Article or blog post" })).toBeInTheDocument();
    await openMenu(trigger);
    expect(await openTypeChoices()).toHaveAttribute("aria-checked", "true");
    const dashboard = screen.getByRole("menuitemradio", { name: "Dashboard" });
    expect(dashboard).toHaveAttribute("aria-checked", "false");
    vi.mocked(pageTypeClient.changeDataPageType).mockRejectedValueOnce(new Error("Save failed"));
    fireEvent.click(dashboard);

    await waitFor(() => {
      expect(vi.mocked(pageTypeClient.changeDataPageType).mock.lastCall?.[0]).toEqual({
        dataPageId: PAGE.id,
        pageType: "dashboard",
      });
      expect(screen.getByRole("cell", { name: "Article or blog post" })).toBeInTheDocument();
    });
    await act(() => refresh.resolve());
  },
);

it("shows a newer saved type when the authoritative row arrives", async () => {
  const { client, trigger, refreshRows } = renderList([OWN_ROW, SECOND_ROW]);
  const refresh = Promise.withResolvers<void>();
  vi.spyOn(client, "invalidateQueries").mockReturnValueOnce(refresh.promise);
  await openMenu(trigger);
  fireEvent.click(await openTypeChoices());
  expect(await screen.findByText("Type changed to Article or blog post")).toBeInTheDocument();

  const newerRow = { ...OWN_ROW, dataPage: { ...PAGE, updatedAt: "2026-03-02T12:00:00.000002Z" } };
  refreshRows([newerRow, SECOND_ROW]);
  expect(screen.getByRole("cell", { name: "Dashboard" })).toBeInTheDocument();

  refreshRows([OWN_ROW, SECOND_ROW]);
  expect(screen.getByRole("cell", { name: "Dashboard" })).toBeInTheDocument();
  await act(() => refresh.resolve());
});

it.each([
  { publishing: true, title: "This page is being published. Try again when that is done." },
  { publishing: false, title: "We couldn't change the page type. Try again." },
])("restores the old type after the optimistic update fails with publishing=$publishing", async ({ publishing, title }) => {
  const pending = Promise.withResolvers<{ status: "publishing" }>();
  vi.mocked(pageTypeClient.changeDataPageType).mockReturnValue(pending.promise);
  const { trigger } = renderList([OWN_ROW, SECOND_ROW]);
  const meals = screen.getByRole("link", { name: "Meals" }).closest("tr");
  if (!meals) {
    throw new Error("The Meals row is missing");
  }
  await openMenu(trigger);
  fireEvent.click(await openTypeChoices());

  expect(within(meals).getByRole("cell", { name: "Article or blog post" })).toBeInTheDocument();
  await act(() => {
    if (publishing) {
      pending.resolve({ status: "publishing" });
    } else {
      pending.reject(new Error("request failed"));
    }
  });

  await waitFor(() => expect(notifications.show).toHaveBeenCalledWith(
    expect.objectContaining({ title, color: "red" }),
  ));
  expect(within(meals).getByRole("cell", { name: "Dashboard" })).toBeInTheDocument();
  expect(screen.queryByText("Type changed to Article or blog post")).not.toBeInTheDocument();
});

it("opens an untitled copy with the title selected", async () => {
  vi.mocked(storedCopy.copyStoredDataPage).mockResolvedValue({ ...COPY, selectTitle: true });
  const { trigger } = renderList();
  await openMenu(trigger);
  fireEvent.click(screen.getByRole("menuitem", { name: "Make a copy" }));
  await waitFor(() => expect(mocks.navigate).toHaveBeenCalledWith(expect.objectContaining({ state: { startInTitle: "select-all" } })));
});

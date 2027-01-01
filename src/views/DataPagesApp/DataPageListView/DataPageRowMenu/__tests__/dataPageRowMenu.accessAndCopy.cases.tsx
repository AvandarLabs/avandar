import { notifications } from "@mantine/notifications";
import { expect, it, vi } from "vitest";
import { DataPageClient } from "@/clients/dataPages/DataPageClient/DataPageClient";
import * as storedCopy from "@/clients/dataPages/drafts/copyStoredDataPage/copyStoredDataPage";
import { dataPageDraftKeys } from "@/clients/dataPages/drafts/dataPageDraftQueries";
import { UserClient } from "@/clients/UserClient";
import { act, fireEvent, render, screen, waitFor } from "@/test-utils";
import {
  ACCOUNT,
  OWN_ROW,
  OTHER_ACCOUNT,
  WORKSPACE,
  PAGE,
  SHARED_ROW,
  COPY,
  mocks,
  renderList,
  openMenu,
} from "./dataPageRowMenu.fixtures";

it("opens the reader from the first menu item while the title still links to edit", async () => {
  const { trigger } = renderList({});
  const open = await openMenu(trigger);

  expect(open).toHaveAttribute("href", "/acme/dashboards/preview/source");
  expect(screen.getByRole("link", { name: "Meals" })).toHaveAttribute(
    "href",
    "/acme/dashboards/edit/source",
  );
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
])(
  "checks a shared row only when the menu opens for edit=$edit and draft grant=$grant",
  async ({ edit, grant, copy }) => {
    vi.mocked(UserClient.canAccessResource).mockResolvedValue(edit);
    mocks.hasDraftGrant.mockResolvedValue(grant);
    const { trigger } = renderList({ rows: [SHARED_ROW] });

    expect(UserClient.canAccessResource).not.toHaveBeenCalled();
    expect(mocks.hasDraftGrant).not.toHaveBeenCalled();
    await openMenu(trigger);

    if (edit) {
      await waitFor(() => {
        return expect(
          screen.getByRole("menuitem", { name: "Change type" }),
        ).toBeEnabled();
      });
    } else {
      expect(
        await screen.findByText("You can view this page, not change it"),
      ).toBeInTheDocument();
      expect(
        screen.queryByRole("menuitem", { name: "Change type" }),
      ).not.toBeInTheDocument();
    }
    expect(
      Boolean(screen.queryByRole("menuitem", { name: "Make a copy" })),
    ).toBe(copy);
    expect(UserClient.canAccessResource).toHaveBeenCalledExactlyOnceWith({
      resourceId: PAGE.id,
      resourceType: "data_page",
      minRole: "editor",
    });
    expect(mocks.hasDraftGrant).toHaveBeenCalledExactlyOnceWith(
      "data_pages__auth_user_has_draft_grant",
      { p_data_page_id: PAGE.id },
    );
  },
);

it.each([
  { source: "owned", row: OWN_ROW },
  { source: "shared", row: SHARED_ROW },
])(
  "keeps Change type without Copy for a $source page when creation is denied",
  async ({ row }) => {
    mocks.canCreateDataPage = false;
    const { trigger } = renderList({ rows: [row] });
    await openMenu(trigger);

    await waitFor(() => {
      return expect(
        screen.getByRole("menuitem", { name: "Change type" }),
      ).toBeEnabled();
    });
    expect(
      screen.queryByRole("menuitem", { name: "Make a copy" }),
    ).not.toBeInTheDocument();
  },
);

it("allows a workspace owner to copy an editable page without a separate app role", async () => {
  mocks.canCreateDataPage = false;
  mocks.workspaceOwnerId = ACCOUNT;
  const { trigger } = renderList({ rows: [SHARED_ROW] });
  await openMenu(trigger);

  await waitFor(() => {
    return expect(
      screen.getByRole("menuitem", { name: "Make a copy" }),
    ).toBeEnabled();
  });
});

it("keeps the reader link usable offline and disables the write actions", async () => {
  mocks.online = false;
  const { trigger } = renderList({});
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
  const { trigger } = renderList({ rows: [SHARED_ROW] });
  await openMenu(trigger);

  expect(screen.getByRole("menuitem", { name: "Make a copy" })).toBeDisabled();
  expect(screen.getByRole("menuitem", { name: "Change type" })).toBeDisabled();

  await act(() => {
    return pending.resolve(true);
  });
  await waitFor(() => {
    return expect(
      screen.getByRole("menuitem", { name: "Make a copy" }),
    ).toBeEnabled();
  });
});

it("checks both grants again on reopen and removes Copy when the draft grant is gone", async () => {
  const { trigger } = renderList({ rows: [SHARED_ROW] });
  await openMenu(trigger);
  await waitFor(() => {
    return expect(
      screen.getByRole("menuitem", { name: "Make a copy" }),
    ).toBeEnabled();
  });
  expect(UserClient.canAccessResource).toHaveBeenCalledOnce();
  expect(mocks.hasDraftGrant).toHaveBeenCalledOnce();
  fireEvent.click(trigger);
  await waitFor(() => {
    return expect(
      screen.queryByRole("menuitem", { name: "Open" }),
    ).not.toBeInTheDocument();
  });

  const grant = Promise.withResolvers<boolean>();
  mocks.hasDraftGrant.mockReturnValueOnce(grant.promise);
  await openMenu(trigger);

  expect(UserClient.canAccessResource).toHaveBeenCalledTimes(2);
  expect(mocks.hasDraftGrant).toHaveBeenCalledTimes(2);
  expect(screen.getByRole("menuitem", { name: "Make a copy" })).toBeDisabled();
  expect(screen.getByRole("menuitem", { name: "Change type" })).toBeDisabled();

  await act(() => {
    return grant.resolve(false);
  });
  await waitFor(() => {
    return expect(
      screen.getByRole("menuitem", { name: "Change type" }),
    ).toBeEnabled();
  });
  expect(
    screen.queryByRole("menuitem", { name: "Make a copy" }),
  ).not.toBeInTheDocument();
});

it("leaves Open available when a shared row permission cannot be read", async () => {
  vi.mocked(UserClient.canAccessResource).mockRejectedValue(
    new Error("request failed"),
  );
  const { trigger } = renderList({ rows: [SHARED_ROW] });
  const open = await openMenu(trigger);

  expect(await screen.findByText("Needs a connection")).toBeInTheDocument();
  expect(open).toHaveAttribute("href", "/acme/dashboards/preview/source");
  expect(screen.getByRole("menuitem", { name: "Change type" })).toBeDisabled();
});

it("omits the copy action on desktop", async () => {
  mocks.platform = "desktop";
  const { trigger } = renderList({});
  await openMenu(trigger);

  expect(
    screen.queryByRole("menuitem", { name: "Make a copy" }),
  ).not.toBeInTheDocument();
  expect(screen.getByRole("menuitem", { name: "Change type" })).toBeEnabled();
});

it("opens one copy with the title focused and refreshes the author's lists", async () => {
  const pending = Promise.withResolvers<typeof COPY>();
  vi.mocked(storedCopy.copyStoredDataPage).mockReturnValue(pending.promise);
  const { client, trigger } = renderList({});
  const invalidate = vi.spyOn(client, "invalidateQueries");
  await openMenu(trigger);

  const copy = screen.getByRole("menuitem", { name: "Make a copy" });
  fireEvent.click(copy);
  fireEvent.click(copy);
  await waitFor(() => {
    return expect(
      storedCopy.copyStoredDataPage,
    ).toHaveBeenCalledExactlyOnceWith({
      dataPage: PAGE,
      expectedAccountId: ACCOUNT,
      translate: expect.any(Function),
    });
  });
  expect(trigger).toHaveAttribute("data-loading");

  await act(() => {
    return pending.resolve(COPY);
  });
  await waitFor(() => {
    return expect(notifications.show).toHaveBeenCalledWith(
      expect.objectContaining({
        title: "This is the copy. The other page stays as it was.",
        color: "success",
      }),
    );
  });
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
  const { client, trigger } = renderList({});
  const invalidate = vi.spyOn(client, "invalidateQueries");
  await openMenu(trigger);
  fireEvent.click(screen.getByRole("menuitem", { name: "Make a copy" }));

  await waitFor(() => {
    return expect(storedCopy.copyStoredDataPage).toHaveBeenCalledOnce();
  });
  mocks.accountId = OTHER_ACCOUNT;
  await act(() => {
    return pending.resolve(COPY);
  });
  await waitFor(() => {
    return expect(trigger).not.toHaveAttribute("data-loading");
  });

  expect(mocks.navigate).not.toHaveBeenCalled();
  expect(invalidate).not.toHaveBeenCalled();
  expect(notifications.show).not.toHaveBeenCalled();
});

it("does not show the success notification if the account changes during navigation", async () => {
  const navigation = Promise.withResolvers<void>();
  mocks.navigate.mockReturnValue(navigation.promise);
  const { trigger } = renderList({});
  await openMenu(trigger);
  fireEvent.click(screen.getByRole("menuitem", { name: "Make a copy" }));

  await waitFor(() => {
    return expect(mocks.navigate).toHaveBeenCalledOnce();
  });
  expect(notifications.show).not.toHaveBeenCalled();
  mocks.accountId = OTHER_ACCOUNT;
  await act(() => {
    return navigation.resolve();
  });
  await waitFor(() => {
    return expect(trigger).not.toHaveAttribute("data-loading");
  });

  expect(notifications.show).not.toHaveBeenCalled();
});

it.each([
  [1, "1 picture could not be copied. Choose it again on this page."],
  [3, "3 pictures could not be copied. Choose them again on this page."],
] as const)(
  "keeps a %s-picture warning on the copy for ten seconds",
  async (count, message) => {
    vi.mocked(storedCopy.copyStoredDataPage).mockResolvedValue({
      ...COPY,
      missingPictureCount: count,
    });
    const { trigger } = renderList({});
    await openMenu(trigger);
    fireEvent.click(screen.getByRole("menuitem", { name: "Make a copy" }));

    await waitFor(() => {
      return expect(notifications.show).toHaveBeenCalledWith(
        expect.objectContaining({ color: "warning", autoClose: 10_000 }),
      );
    });
    const shown = vi.mocked(notifications.show).mock.calls[0]?.[0];
    render(<>{shown?.message}</>);
    expect(screen.getByText(message)).toBeInTheDocument();
  },
);

it.each([
  {
    unreadable: true,
    title:
      "This page was made with a newer version of Avandar. Reload, then copy it.",
  },
  { unreadable: false, title: "We couldn't make a copy. Try again." },
])(
  "stays on the list when a copy fails with unreadable=$unreadable",
  async ({ unreadable, title }) => {
    const copy = vi.mocked(storedCopy.copyStoredDataPage);
    if (unreadable) {
      copy.mockResolvedValue({ status: "unreadable" });
    } else {
      copy.mockRejectedValue(new Error("request failed"));
    }
    const { trigger } = renderList({});
    await openMenu(trigger);
    fireEvent.click(screen.getByRole("menuitem", { name: "Make a copy" }));

    await waitFor(() => {
      return expect(notifications.show).toHaveBeenCalledWith(
        expect.objectContaining({ title, color: "red" }),
      );
    });
    expect(mocks.navigate).not.toHaveBeenCalled();
  },
);

it("opens an untitled copy with the title selected", async () => {
  vi.mocked(storedCopy.copyStoredDataPage).mockResolvedValue({
    ...COPY,
    selectTitle: true,
  });
  const { trigger } = renderList({});
  await openMenu(trigger);
  fireEvent.click(screen.getByRole("menuitem", { name: "Make a copy" }));
  await waitFor(() => {
    return expect(mocks.navigate).toHaveBeenCalledWith(
      expect.objectContaining({ state: { startInTitle: "select-all" } }),
    );
  });
});

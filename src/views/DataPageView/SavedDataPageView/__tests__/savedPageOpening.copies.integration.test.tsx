import { notifications } from "@mantine/notifications";
import {
  act,
  fireEvent,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { DataPagePictureClient } from "@/clients/dataPages/pictures/DataPagePictureClient/DataPagePictureClient";
import {
  savedPageFixtureUser,
  mocks,
  COPY_ID,
  OTHER_ACCOUNT_ID,
  draftFixtureState,
  openSavedPage,
  preloadSavedPageLists,
  causeSavedPageConflict,
  DATA_PAGE_ID,
  USER_ID,
  DataPageDraftClient,
  DataPageDocument,
} from "./savedPageOpeningFixture";
import type { User } from "$/models/User/User";

const COVER_FILE_ID = "11111111-1111-4111-8111-111111111111.png";
const LOGO_FILE_ID = "22222222-2222-4222-8222-222222222222.webp";

async function stayAfterCopyingOneVersion() {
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

it("keeps the other version's controls usable after staying on the original", async () => {
  await stayAfterCopyingOneVersion();
  expect(
    screen.getByRole("button", { name: "Keep mine as a copy" }),
  ).toBeEnabled();
  fireEvent.click(screen.getByRole("button", { name: "Close my version" }));
  const dialog = await screen.findByRole("dialog");
  fireEvent.click(
    within(dialog).getByRole("button", { name: "Delete my version" }),
  );
  await waitFor(() => {
    return expect(
      screen.queryByRole("button", { name: "Close my version" }),
    ).toBeNull();
  });
});
it("does not announce a blocked copy when a later navigation opens the list", async () => {
  const router = await stayAfterCopyingOneVersion();
  act(() => {
    void router.navigate({
      to: "/$workspaceSlug/dashboards",
      params: { workspaceSlug: "acme" },
    });
  });
  const dialog = await screen.findByRole("dialog");
  fireEvent.click(
    within(dialog).getByRole("button", { name: "Delete my version" }),
  );
  await screen.findByText("Dashboard list");
  expect(screen.queryByText("This is your copy")).toBeNull();
  expect(screen.queryByRole("link", { name: "Open the original" })).toBeNull();
});
it("does not announce another account's copy after a changed-account navigation is retried", async () => {
  const { router } = await openSavedPage();
  await screen.findByRole("textbox", { name: "Page title" });
  await causeSavedPageConflict("My edits");
  router.update({
    context: {
      ...router.options.context,
      user: { ...savedPageFixtureUser(), id: OTHER_ACCOUNT_ID as User.Id },
    },
  });
  mocks.canAccess.mockImplementationOnce(async () => {
    mocks.accountId = OTHER_ACCOUNT_ID;
    draftFixtureState.announceAccount();
    return true;
  });
  draftFixtureState.documentJson = {
    ...DataPageDocument.makeEmpty(),
    header: { title: "Second account page" },
  };
  fireEvent.click(screen.getByRole("button", { name: "Keep mine as a copy" }));
  await screen.findByText("The account changed during the draft request");
  expect(screen.queryByText("This is your copy")).toBeNull();
  expect(screen.queryByRole("link", { name: "Open the original" })).toBeNull();
  // The auth owner invalidates routes for the newly signed-in account.
  await act(async () => {
    await router.invalidate();
  });
  await screen.findByDisplayValue("Second account page");
  expect(router.state.location.pathname).toBe(
    `/acme/dashboards/edit/${COPY_ID}`,
  );
  expect(screen.queryByText("This is your copy")).toBeNull();
});
it("refreshes the page list and my summaries when a copy's reply is lost", async () => {
  const { queryClient } = await openSavedPage();
  await screen.findByRole("textbox", { name: "Page title" });
  await causeSavedPageConflict("My edits");
  const invalidated = preloadSavedPageLists(queryClient);
  vi.mocked(DataPageDraftClient.createPageCopy).mockRejectedValueOnce(
    new TypeError("Response lost"),
  );

  fireEvent.click(screen.getByRole("button", { name: "Keep mine as a copy" }));

  await screen.findByText(
    "We couldn't confirm the copy. Keep this tab open and check your dashboard list in another tab before trying again.",
  );
  expect(
    screen.getByRole("button", { name: "Keep mine as a copy" }),
  ).toBeEnabled();
  expect(invalidated()).toEqual({
    pages: true,
    summaries: true,
    otherAccount: false,
  });
});
it("leaves the new account's lists untouched when a pending copy settles", async () => {
  const { queryClient } = await openSavedPage();
  await screen.findByRole("textbox", { name: "Page title" });
  await causeSavedPageConflict("My edits");
  const invalidated = preloadSavedPageLists(queryClient);
  vi.mocked(DataPageDraftClient.createPageCopy).mockImplementationOnce(
    async () => {
      mocks.accountId = OTHER_ACCOUNT_ID;
      draftFixtureState.announceAccount();
      return COPY_ID;
    },
  );

  fireEvent.click(screen.getByRole("button", { name: "Keep mine as a copy" }));

  await screen.findByText(/We couldn't confirm the copy/);
  expect(invalidated()).toEqual({
    pages: false,
    summaries: false,
    otherAccount: false,
  });
});
it("opens the stored conflict copy with title focus and a working original link", async () => {
  const show = vi.spyOn(notifications, "show");
  const { router, queryClient } = await openSavedPage();
  await screen.findByRole("textbox", { name: "Page title" });
  await causeSavedPageConflict("My edits");
  const invalidated = preloadSavedPageLists(queryClient);
  const ready = Promise.withResolvers<void>();
  draftFixtureState.copyDraftRead = ready.promise;
  draftFixtureState.documentJson = {
    ...(draftFixtureState.documentJson as object),
    header: { title: "Meals (copy)" },
  };
  fireEvent.click(screen.getByRole("button", { name: "Keep mine as a copy" }));
  await waitFor(() => {
    return expect(router.state.location.pathname).toBe(
      `/acme/dashboards/edit/${COPY_ID}`,
    );
  });
  await waitFor(() => {
    return expect(
      draftFixtureState.requests.some(({ url }) => {
        return (
          url.searchParams.get("data_page_id") === `eq.${COPY_ID}` &&
          url.searchParams.get("select")?.includes("document")
        );
      }),
    ).toBe(true);
  });
  expect(screen.queryByText("This is your copy")).toBeNull();
  expect(invalidated()).toEqual({
    pages: true,
    summaries: true,
    otherAccount: false,
  });
  ready.resolve();
  const field = await screen.findByDisplayValue("Meals (copy)");
  expect(document.activeElement).toBe(field);
  expect((field as HTMLTextAreaElement).selectionStart).toBe(12);
  expect(await screen.findByText("This is your copy")).toBeTruthy();
  expect(show.mock.lastCall?.[0]).toMatchObject({
    title: "This is your copy",
    color: "success",
  });
  expect(show.mock.lastCall?.[0].autoClose).toBeUndefined();
  const original = screen.getByRole("link", { name: "Open the original" });
  expect(original).toHaveAttribute(
    "href",
    `/acme/dashboards/edit/${DATA_PAGE_ID}`,
  );
  draftFixtureState.documentJson = {
    ...DataPageDocument.makeEmpty(),
    header: { title: "Meals" },
  };
  fireEvent.click(original);
  await screen.findByDisplayValue("Meals");
  expect(router.state.location.pathname).toBe(
    `/acme/dashboards/edit/${DATA_PAGE_ID}`,
  );
  act(() => {
    notifications.clean();
  });
  await waitFor(() => {
    return expect(screen.queryByText("This is your copy")).toBeNull();
  });
  draftFixtureState.documentJson = {
    ...DataPageDocument.makeEmpty(),
    header: { title: "Meals (copy)" },
  };
  act(() => {
    router.history.back();
  });
  await screen.findByDisplayValue("Meals (copy)");
  expect(screen.queryByText("This is your copy")).toBeNull();
});
it("keeps the requested destination after a guarded copy and links the saved version", async () => {
  const show = vi.spyOn(notifications, "show");
  const { router, queryClient } = await openSavedPage();
  await screen.findByRole("textbox", { name: "Page title" });
  await causeSavedPageConflict("My edits");
  const invalidated = preloadSavedPageLists(queryClient);
  act(() => {
    void router.navigate({
      to: "/$workspaceSlug/dashboards",
      params: { workspaceSlug: "acme" },
    });
  });
  const dialog = await screen.findByRole("dialog");
  fireEvent.click(
    within(dialog).getByRole("button", { name: "Keep mine as a copy" }),
  );
  await screen.findByText("Dashboard list");
  expect(invalidated()).toEqual({
    pages: true,
    summaries: true,
    otherAccount: false,
  });
  expect(
    await screen.findByText("Your version is saved as Meals (copy)"),
  ).toBeTruthy();
  expect(show.mock.lastCall?.[0]).toMatchObject({
    title: "Your version is saved as Meals (copy)",
    color: "success",
  });
  expect(show.mock.lastCall?.[0].autoClose).toBeUndefined();
  expect(screen.getByRole("link", { name: "Meals (copy)" })).toHaveAttribute(
    "href",
    `/acme/dashboards/edit/${COPY_ID}`,
  );
  expect(router.state.location.pathname).toBe("/acme/dashboards");
});

it.each([
  {
    action: "open",
    missingCount: 1,
    warning: "1 picture could not be copied. Choose it again on this page.",
  },
  {
    action: "open",
    missingCount: 2,
    warning: "2 pictures could not be copied. Choose them again on this page.",
  },
  {
    action: "leave",
    missingCount: 1,
    warning: "1 picture could not be copied. Choose it again there.",
  },
  {
    action: "leave",
    missingCount: 2,
    warning: "2 pictures could not be copied. Choose them again there.",
  },
])(
  "warns about $missingCount missing pictures above the link after choosing to $action",
  async ({ action, missingCount, warning }) => {
    const fileIds = [COVER_FILE_ID, LOGO_FILE_ID];
    const copyPictures = vi
      .spyOn(DataPagePictureClient, "copyAll")
      .mockResolvedValue(fileIds.slice(0, missingCount));
    const show = vi.spyOn(notifications, "show");
    const draft = DataPageDocument.makeEmpty();
    draftFixtureState.documentJson = {
      ...draft,
      header: {
        title: "Meals",
        cover: { picture: { fileId: COVER_FILE_ID }, alt: "Dining room" },
        logo: { picture: { fileId: LOGO_FILE_ID }, alt: "Meals logo" },
      },
    };
    const { router } = await openSavedPage();
    await screen.findByRole("textbox", { name: "Page title" });
    await causeSavedPageConflict("My edits");
    let control = screen.getByRole("button", { name: "Keep mine as a copy" });
    const ready = Promise.withResolvers<void>();
    if (action === "leave") {
      act(() => {
        void router.navigate({
          to: "/$workspaceSlug/dashboards",
          params: { workspaceSlug: "acme" },
        });
      });
      control = within(await screen.findByRole("dialog")).getByRole("button", {
        name: "Keep mine as a copy",
      });
    } else {
      draftFixtureState.copyDraftRead = ready.promise;
      draftFixtureState.documentJson = {
        ...draft,
        header: { title: "Meals (copy)" },
      };
    }
    fireEvent.click(control);
    const opensCopy = action === "open";
    const destination = opensCopy
      ? `/acme/dashboards/edit/${COPY_ID}`
      : "/acme/dashboards";
    await waitFor(() => {
      expect(router.state.location.pathname).toBe(destination);
    });
    if (opensCopy) {
      expect(screen.queryByText(warning)).toBeNull();
      ready.resolve();
      await screen.findByDisplayValue("Meals (copy)");
    } else {
      await screen.findByText("Dashboard list");
    }
    const title = opensCopy
      ? "This is your copy"
      : "Your version is saved as Meals (copy)";
    const titleElement = await screen.findByText(title);
    const warningElement = screen.getByText(warning);
    const link = screen.getByRole("link", {
      name: opensCopy ? "Open the original" : "Meals (copy)",
    });
    expect(link).toHaveAttribute(
      "href",
      `/acme/dashboards/edit/${opensCopy ? DATA_PAGE_ID : COPY_ID}`,
    );
    expect(titleElement.compareDocumentPosition(warningElement)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
    expect(warningElement.compareDocumentPosition(link)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
    expect(show).toHaveBeenCalledWith(
      expect.objectContaining({ title, color: "warning", autoClose: 10_000 }),
    );
    expect(copyPictures).toHaveBeenCalledExactlyOnceWith({
      from: DATA_PAGE_ID,
      to: COPY_ID,
      fileIds,
      expectedAccountId: USER_ID,
    });
  },
);

it.each([
  {
    hint: "data_page_not_editable",
    message:
      /The original dashboard can no longer be edited.*Copy your text by hand/,
  },
  {
    hint: undefined,
    message: /Ask your workspace admin for access to create dashboards/,
  },
])(
  "explains a refused copy when the hint is $hint",
  async ({ hint, message }) => {
    await openSavedPage();
    await screen.findByRole("textbox", { name: "Page title" });
    await causeSavedPageConflict("Words to preserve");
    vi.mocked(DataPageDraftClient.createPageCopy).mockRejectedValueOnce({
      code: "42501",
      hint,
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Keep mine as a copy" }),
    );
    expect(await screen.findByText(message)).toBeTruthy();
  },
);

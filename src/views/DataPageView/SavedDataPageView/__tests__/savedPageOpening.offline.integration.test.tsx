import {
  act,
  cleanup,
  fireEvent,
  screen,
  waitFor,
} from "@testing-library/react";
import { expect, it, vi } from "vitest";
import {
  makeLocalDraftClient,
  makeLocalDraftDatabase,
} from "./savedPageAccessFixture";
import {
  savedPageFixtureUser,
  mocks,
  OTHER_ACCOUNT_ID,
  draftFixtureState,
  openSavedPage,
  DATA_PAGE_ID,
  USER_ID,
  DataPageDraftClient,
  DataPageDocument,
  WORKSPACE_ID,
} from "./savedPageOpeningFixture";

const serverDraftAccess = vi.hoisted(() => {
  return { rpc: vi.fn() };
});
vi.mock("$/ServerApiClient/createServerApiClient", () => {
  return { createServerApiClient: () => serverDraftAccess };
});

it("reloads the same page for a different account without saving old-account edits", async () => {
  const { router } = await openSavedPage();
  await screen.findByRole("textbox", { name: "Page title" });
  const oldEditor = mocks.session!.editor;
  act(() => {
    oldEditor.commands.insertContent("Private to first account");
  });
  mocks.accountId = OTHER_ACCOUNT_ID;
  draftFixtureState.documentJson = {
    ...DataPageDocument.makeEmpty(),
    header: { title: "Second account page" },
  };
  draftFixtureState.announceAccount();
  await act(async () => {
    router.update({
      context: { ...router.options.context, user: savedPageFixtureUser() },
    });
    await router.invalidate();
  });
  expect(await screen.findByDisplayValue("Second account page")).toBeTruthy();
  expect(oldEditor.isDestroyed).toBe(true);
  expect(DataPageDraftClient.saveDraft).not.toHaveBeenCalled();
  expect(draftFixtureState.requests.at(-1)?.account).toBe(
    `Bearer token-${mocks.accountId}`,
  );
});

it.each([
  ["", "", true],
  ["", "Existing content", false],
  ["Existing title", "", false],
])(
  "focuses only a completely empty page without router state (%s, %s)",
  async (title, content, focused) => {
    const pageDocument = DataPageDocument.makeEmpty();
    pageDocument.header.title = title;
    if (content) {
      pageDocument.blocks = [
        {
          type: "paragraph",
          id: "paragraph",
          content: [{ type: "text", text: content }],
        },
      ];
    }
    draftFixtureState.documentJson = pageDocument;
    await openSavedPage();
    const field = await screen.findByRole("textbox", { name: "Page title" });
    expect(document.activeElement === field).toBe(focused);
  },
);
it("does not reuse title-focus state after showing their version", async () => {
  await openSavedPage({ startInTitle: true });
  await screen.findByRole("textbox", { name: "Page title" });
  draftFixtureState.saveResult = "stale";
  act(() => {
    mocks.session!.editor.commands.insertContent("My edits");
  });
  await act(async () => {
    await mocks.session!.saving.saveNow();
  });
  const previous = mocks.session!.editor;
  fireEvent.click(
    await screen.findByRole("button", { name: "Show their version" }),
  );
  await waitFor(() => {
    return expect(mocks.session!.editor).not.toBe(previous);
  });
  expect(document.activeElement).not.toBe(
    screen.getByRole("textbox", { name: "Page title" }),
  );
});
it("clears a previous reload mark once its draft opens", async () => {
  sessionStorage.setItem(`avandar:page-reload:${DATA_PAGE_ID}`, "1");
  await openSavedPage();
  await screen.findByRole("textbox", { name: "Page title" });
  await waitFor(() => {
    return expect(
      sessionStorage.getItem(`avandar:page-reload:${DATA_PAGE_ID}`),
    ).toBeNull();
  });
});

it("keeps a known editor denial ahead of both older cached draft responses offline", async () => {
  const { router } = await openSavedPage();
  await screen.findByRole("textbox", { name: "Page title" });
  const cachedDrafts = new Map(draftFixtureState.cache);
  expect(draftFixtureState.cache.size).toBe(2);
  await act(async () => {
    await router.navigate({
      to: "/$workspaceSlug/dashboards",
      params: { workspaceSlug: "acme" },
    });
  });
  mocks.canAccess.mockResolvedValue(false);
  await act(async () => {
    await router.navigate({
      to: "/$workspaceSlug/dashboards/edit/$dataPageId",
      params: { workspaceSlug: "acme", dataPageId: DATA_PAGE_ID },
    });
  });
  await screen.findByText("Viewer destination");
  expect(draftFixtureState.cache).toEqual(cachedDrafts);

  draftFixtureState.offline = true;
  mocks.canAccess.mockRejectedValue(new Error("Access unavailable"));
  const readsBefore = draftFixtureState.requests.length;
  await act(async () => {
    await router.navigate({
      to: "/$workspaceSlug/dashboards/edit/$dataPageId",
      params: { workspaceSlug: "acme", dataPageId: DATA_PAGE_ID },
    });
  });
  expect(await screen.findByText("Viewer destination")).toBeTruthy();
  expect(screen.queryByRole("textbox", { name: "Page title" })).toBeNull();
  expect(draftFixtureState.requests).toHaveLength(readsBefore);
  expect(draftFixtureState.cache).toEqual(cachedDrafts);
});

it("clears a known denial only after live editor access succeeds again", async () => {
  const { router } = await openSavedPage();
  await screen.findByRole("textbox", { name: "Page title" });
  await act(async () => {
    await router.navigate({
      to: "/$workspaceSlug/dashboards",
      params: { workspaceSlug: "acme" },
    });
  });
  mocks.canAccess.mockResolvedValue(false);
  await act(async () => {
    await router.navigate({
      to: "/$workspaceSlug/dashboards/edit/$dataPageId",
      params: { workspaceSlug: "acme", dataPageId: DATA_PAGE_ID },
    });
  });
  await screen.findByText("Viewer destination");
  expect(
    localStorage.getItem(
      `avandar:data-page-access-denied:${USER_ID}:${DATA_PAGE_ID}`,
    ),
  ).not.toBeNull();
  mocks.canAccess.mockResolvedValue(true);
  await act(async () => {
    await router.navigate({
      to: "/$workspaceSlug/dashboards/edit/$dataPageId",
      params: { workspaceSlug: "acme", dataPageId: DATA_PAGE_ID },
    });
  });
  await screen.findByRole("textbox", { name: "Page title" });
  await act(async () => {
    await router.navigate({
      to: "/$workspaceSlug/dashboards",
      params: { workspaceSlug: "acme" },
    });
  });
  draftFixtureState.offline = true;
  mocks.canAccess.mockRejectedValue(new Error("Access unavailable"));
  await act(async () => {
    await router.navigate({
      to: "/$workspaceSlug/dashboards/edit/$dataPageId",
      params: { workspaceSlug: "acme", dataPageId: DATA_PAGE_ID },
    });
  });
  expect(
    await screen.findByRole("textbox", { name: "Page title" }),
  ).toHaveValue("Meals");
});

it.each(["enable-data-pages", ""])(
  "reopens a locally created SQLite page after client recreation with flags %s",
  async (flag) => {
    const db = makeLocalDraftDatabase();
    try {
      const id = await makeLocalDraftClient(db).createPage({
        workspaceId: WORKSPACE_ID,
        name: "Local words",
        document: {
          ...DataPageDocument.makeEmpty(),
          header: { title: "Local words" },
        },
      });
      const reopenedClient = makeLocalDraftClient(db);
      vi.mocked(DataPageDraftClient.isCreatedLocally).mockImplementation(
        reopenedClient.isCreatedLocally,
      );
      vi.mocked(DataPageDraftClient.hasDraft).mockImplementation(
        reopenedClient.hasDraft,
      );
      vi.mocked(DataPageDraftClient.getDraft).mockImplementation(
        reopenedClient.getDraft,
      );
      vi.stubEnv("VITE_FEATURE_FLAGS", flag);
      mocks.canAccess.mockResolvedValue(false);
      await openSavedPage({ dataPageId: id });
      if (flag) {
        expect(
          await screen.findByRole("textbox", { name: "Page title" }),
        ).toHaveValue("Local words");
      } else {
        expect(
          await screen.findByRole("heading", {
            name: "Reload to open this page",
          }),
        ).toBeTruthy();
        expect(
          screen.queryByRole("textbox", { name: "Page title" }),
        ).toBeNull();
        expect(DataPageDraftClient.getDraft).not.toHaveBeenCalled();
      }
    } finally {
      cleanup();
      db.close();
    }
  },
);

it("does not apply another account's known denial to a cached offline editor", async () => {
  const { router } = await openSavedPage();
  await screen.findByRole("textbox", { name: "Page title" });
  await act(async () => {
    await router.navigate({
      to: "/$workspaceSlug/dashboards",
      params: { workspaceSlug: "acme" },
    });
  });
  mocks.accountId = OTHER_ACCOUNT_ID;
  draftFixtureState.announceAccount();
  draftFixtureState.documentJson = {
    ...DataPageDocument.makeEmpty(),
    header: { title: "Other account words" },
  };
  await DataPageDraftClient.hasDraft({ dataPageId: DATA_PAGE_ID });
  await DataPageDraftClient.getDraft({ dataPageId: DATA_PAGE_ID });
  mocks.accountId = USER_ID;
  draftFixtureState.announceAccount();
  mocks.canAccess.mockResolvedValue(false);
  await act(async () => {
    await router.navigate({
      to: "/$workspaceSlug/dashboards/edit/$dataPageId",
      params: { workspaceSlug: "acme", dataPageId: DATA_PAGE_ID },
    });
  });
  await screen.findByText("Viewer destination");
  mocks.accountId = OTHER_ACCOUNT_ID;
  draftFixtureState.announceAccount();
  router.update({
    context: { ...router.options.context, user: savedPageFixtureUser() },
  });
  draftFixtureState.offline = true;
  mocks.canAccess.mockRejectedValue(new Error("Access unavailable"));
  await act(async () => {
    await router.navigate({
      to: "/$workspaceSlug/dashboards/edit/$dataPageId",
      params: { workspaceSlug: "acme", dataPageId: DATA_PAGE_ID },
    });
  });
  expect(
    await screen.findByRole("textbox", { name: "Page title" }),
  ).toHaveValue("Other account words");
});

it("keeps a denied SQLite mirror closed offline without deleting its document", async () => {
  const db = makeLocalDraftDatabase();
  try {
    const client = makeLocalDraftClient(db);
    const id = await client.createPage({
      workspaceId: WORKSPACE_ID,
      name: "Mirrored page",
      document: {
        ...DataPageDocument.makeEmpty(),
        header: { title: "Authored words" },
      },
    });
    // A mirrored page has no local-creation record, even if its row is owned.
    db.exec("delete from _data_pages_local");
    vi.mocked(DataPageDraftClient.isCreatedLocally).mockImplementation(
      client.isCreatedLocally,
    );
    vi.mocked(DataPageDraftClient.hasDraft).mockImplementation(client.hasDraft);
    vi.mocked(DataPageDraftClient.getDraft).mockImplementation(client.getDraft);
    const { router } = await openSavedPage({ dataPageId: id });
    await screen.findByRole("textbox", { name: "Page title" });
    const before = db.prepare("select * from data_pages__drafts").all();
    await act(async () => {
      await router.navigate({
        to: "/$workspaceSlug/dashboards",
        params: { workspaceSlug: "acme" },
      });
    });
    mocks.canAccess.mockResolvedValue(false);
    await act(async () => {
      await router.navigate({
        to: "/$workspaceSlug/dashboards/edit/$dataPageId",
        params: { workspaceSlug: "acme", dataPageId: id },
      });
    });
    await screen.findByText("Viewer destination");
    mocks.canAccess.mockRejectedValue(new Error("Access unavailable"));
    vi.mocked(DataPageDraftClient.hasDraft).mockClear();
    vi.mocked(DataPageDraftClient.getDraft).mockClear();
    await act(async () => {
      await router.navigate({
        to: "/$workspaceSlug/dashboards/edit/$dataPageId",
        params: { workspaceSlug: "acme", dataPageId: id },
      });
    });
    expect(await screen.findByText("Viewer destination")).toBeTruthy();
    expect(DataPageDraftClient.hasDraft).not.toHaveBeenCalled();
    expect(DataPageDraftClient.getDraft).not.toHaveBeenCalled();
    expect(db.prepare("select * from data_pages__drafts").all()).toEqual(
      before,
    );
  } finally {
    cleanup();
    db.close();
  }
});

it("uses the draft grant for a desktop mirror, including reopening after a grant returns", async () => {
  const db = makeLocalDraftDatabase();
  document.documentElement.dataset.avaPlatform = "desktop";
  try {
    const client = makeLocalDraftClient(db);
    const id = await client.createPage({
      workspaceId: WORKSPACE_ID,
      name: "Mirrored page",
      document: {
        ...DataPageDocument.makeEmpty(),
        header: { title: "Synced words" },
      },
    });
    db.exec("delete from _data_pages_local");
    db.prepare("update data_pages set owner_id = ? where id = ?").run(
      OTHER_ACCOUNT_ID,
      id,
    );
    vi.mocked(DataPageDraftClient.isCreatedLocally).mockImplementation(
      client.isCreatedLocally,
    );
    vi.mocked(DataPageDraftClient.hasDraft).mockImplementation(client.hasDraft);
    vi.mocked(DataPageDraftClient.getDraft).mockImplementation(client.getDraft);
    mocks.canAccess.mockResolvedValue(true);
    serverDraftAccess.rpc.mockResolvedValue(false);
    const { router } = await openSavedPage({ dataPageId: id });
    const before = db.prepare("select * from data_pages__drafts").all();
    await screen.findByText("You need access");
    expect(screen.queryByDisplayValue("Synced words")).toBeNull();
    expect(serverDraftAccess.rpc).toHaveBeenCalledWith(
      "data_pages__auth_user_has_draft_grant",
      { p_data_page_id: id },
    );
    serverDraftAccess.rpc.mockRejectedValue(new Error("Connection unavailable"));
    await act(async () => {
      await router.invalidate();
    });
    await screen.findByText("You need access");
    expect(screen.queryByDisplayValue("Synced words")).toBeNull();
    serverDraftAccess.rpc.mockResolvedValue(true);
    await act(async () => {
      await router.invalidate();
    });
    await screen.findByDisplayValue("Synced words");
    serverDraftAccess.rpc.mockRejectedValue(new Error("Connection unavailable"));
    await act(async () => {
      await router.invalidate();
    });
    await screen.findByDisplayValue("Synced words");
    expect(db.prepare("select * from data_pages__drafts").all()).toEqual(before);
  } finally {
    cleanup();
    delete document.documentElement.dataset.avaPlatform;
    db.close();
  }
});

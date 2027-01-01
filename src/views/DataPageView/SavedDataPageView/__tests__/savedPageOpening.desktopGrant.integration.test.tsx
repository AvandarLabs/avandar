import { act, cleanup, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import {
  emitSavedPageAuth,
  makeLocalDraftClient,
  makeLocalDraftDatabase,
} from "./savedPageAccessFixture";
import {
  DataPageDocument,
  DataPageDraftClient,
  draftFixtureState,
  mocks,
  openSavedPage,
  OTHER_ACCOUNT_ID,
  USER_ID,
  WORKSPACE_ID,
} from "./savedPageOpeningFixture";

const serverDraftAccess = vi.hoisted(() => {
  return { rpc: vi.fn() };
});
vi.mock("$/ServerApiClient/createServerApiClient", () => {
  return {
    createServerApiClient: () => {
      return serverDraftAccess;
    },
  };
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
    serverDraftAccess.rpc.mockRejectedValue(
      new Error("Connection unavailable"),
    );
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
    serverDraftAccess.rpc.mockRejectedValue(
      new Error("Connection unavailable"),
    );
    await act(async () => {
      await router.invalidate();
    });
    await screen.findByDisplayValue("Synced words");
    expect(db.prepare("select * from data_pages__drafts").all()).toEqual(
      before,
    );
  } finally {
    cleanup();
    delete document.documentElement.dataset.avaPlatform;
    db.close();
  }
});

it("shows the notice for mixed saved page results", async () => {
  document.documentElement.dataset.avaPlatform = "desktop";
  try {
    const pageDocument = DataPageDocument.makeEmpty();
    pageDocument.header.title = "Meals";
    pageDocument.blocks = [
      {
        type: "paragraph",
        id: "paragraph",
        content: [{ type: "text", text: "Saved paragraph" }],
      },
    ];
    draftFixtureState.documentJson = pageDocument;
    vi.mocked(DataPageDraftClient.isCreatedLocally).mockResolvedValue(false);
    vi.mocked(DataPageDraftClient.hasDraft).mockResolvedValue(true);
    serverDraftAccess.rpc
      .mockResolvedValueOnce(false)
      .mockRejectedValueOnce(new Error("Connection unavailable"));
    await openSavedPage();
    await screen.findByText("You need access");
    expect(screen.queryByDisplayValue("Meals")).toBeNull();
    expect(screen.queryByText("Saved paragraph")).toBeNull();
    expect(mocks.session).toBeUndefined();
  } finally {
    cleanup();
    delete document.documentElement.dataset.avaPlatform;
  }
});

it.each([
  ["one lookup in the same session", false, false],
  ["two lookups in the same session", true, false],
  ["two lookups before a new session", true, true],
] as const)(
  "uses the later saved page result: %s",
  async (_case, secondLookupUnavailable, signInAgain) => {
    document.documentElement.dataset.avaPlatform = "desktop";
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    try {
      const laterCheck = Promise.withResolvers<boolean>();
      vi.mocked(DataPageDraftClient.isCreatedLocally).mockResolvedValue(false);
      vi.mocked(DataPageDraftClient.hasDraft).mockResolvedValue(true);
      serverDraftAccess.rpc
        .mockRejectedValueOnce(new Error("Connection unavailable"))
        .mockReturnValueOnce(laterCheck.promise);
      const opening = openSavedPage();
      await vi.advanceTimersByTimeAsync(0);
      await vi.advanceTimersByTimeAsync(4_000);
      await opening;
      await act(async () => {
        await vi.advanceTimersByTimeAsync(100);
      });
      vi.useRealTimers();
      await screen.findByDisplayValue("Meals");

      mocks.getCurrentSession.mockResolvedValueOnce(undefined);
      if (secondLookupUnavailable) {
        mocks.getCurrentSession.mockResolvedValueOnce(undefined);
      }
      await act(async () => {
        laterCheck.resolve(false);
      });

      cleanup();
      if (signInAgain) {
        emitSavedPageAuth({ event: "SIGNED_OUT", accountId: undefined });
        emitSavedPageAuth({ event: "SIGNED_IN", accountId: USER_ID });
      }
      draftFixtureState.offline = true;
      serverDraftAccess.rpc.mockRejectedValue(
        new Error("Connection unavailable"),
      );
      await openSavedPage();
      if (signInAgain) {
        await screen.findByDisplayValue("Meals");
      } else {
        await screen.findByText("You need access");
        expect(screen.queryByDisplayValue("Meals")).toBeNull();
      }
    } finally {
      vi.useRealTimers();
      cleanup();
      delete document.documentElement.dataset.avaPlatform;
    }
  },
);

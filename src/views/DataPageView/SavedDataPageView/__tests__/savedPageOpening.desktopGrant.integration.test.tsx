import { act, cleanup, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import {
  makeLocalDraftClient,
  makeLocalDraftDatabase,
} from "./savedPageAccessFixture";
import {
  DataPageDocument,
  DataPageDraftClient,
  mocks,
  openSavedPage,
  OTHER_ACCOUNT_ID,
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

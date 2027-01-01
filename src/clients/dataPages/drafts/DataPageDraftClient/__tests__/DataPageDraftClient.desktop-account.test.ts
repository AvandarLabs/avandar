import { describe, expect, it, vi } from "vitest";
import {
  DATA_PAGE_ID,
  DOCUMENT,
  makeSession,
  STORED,
  USER_ID,
  WORKSPACE_ID,
} from "./DataPageDraftClientTestFixtures";
import { getDesktopDraftFixture } from "./DataPageDraftDesktopFixture";
import type { User } from "$/models/User/User";

describe("DataPageDraftClient on desktop SQLite", () => {
  it("preserves a committed draft revision when the post-save session lookup is unavailable", async () => {
    const { db, harness, getCurrentSession, handoffTransaction } =
      getDesktopDraftFixture();
    db.prepare(
      "update data_pages set snapshot_transition_kind = 'publishing'",
    ).run();
    db.prepare(
      "insert into data_pages__drafts values (?, ?, 4, null, 'today', ?)",
    ).run(DATA_PAGE_ID, JSON.stringify(STORED), USER_ID);
    await harness.client.getDraft({ dataPageId: DATA_PAGE_ID });
    getCurrentSession
      .mockResolvedValueOnce(makeSession())
      .mockResolvedValueOnce(undefined);
    const save = {
      dataPageId: DATA_PAGE_ID,
      document: DOCUMENT,
      expectedRevision: 4,
      expectedAccountId: USER_ID as User.Id,
      pageType: "article" as const,
    };
    await expect(harness.client.saveDraft(save)).resolves.toEqual({
      status: "saved-awaiting-account",
      revision: 5,
    });
    expect(db.prepare("select page_type from data_pages").get()).toEqual({
      page_type: "dashboard",
    });
    expect(harness.client.saveDraftWhileClosing(save)).toBe(false);
    expect(handoffTransaction).not.toHaveBeenCalled();
  });

  it("does not deliver a committed revision after the account changes during the session check", async () => {
    const { harness, getCurrentSession, accountState } =
      getDesktopDraftFixture();
    getCurrentSession
      .mockResolvedValueOnce(makeSession())
      .mockImplementationOnce(async () => {
        accountState.sessionUserId = "account-b";
        const session = makeSession();
        harness.authChanged("SIGNED_IN", {
          ...session,
          user: { ...session.user, id: accountState.sessionUserId },
        });
        return undefined;
      });
    await expect(
      harness.client.saveDraft({
        dataPageId: DATA_PAGE_ID,
        document: DOCUMENT,
        expectedRevision: 0,
        expectedAccountId: USER_ID as User.Id,
      }),
    ).rejects.toThrow("account");
  });

  it("allows B's new read and save without reviving A's pending operation", async () => {
    const {
      db,
      harness,
      transaction,
      handoffTransaction,
      getCurrentSession,
      accountState,
    } = getDesktopDraftFixture();
    db.prepare(
      "insert into data_pages__drafts values (?, ?, 1, null, 'a-time', ?)",
    ).run(DATA_PAGE_ID, JSON.stringify(STORED), USER_ID);
    await harness.client.getDraft({ dataPageId: DATA_PAGE_ID });
    const pending =
      Promise.withResolvers<Awaited<ReturnType<typeof getCurrentSession>>>();
    getCurrentSession.mockClear();
    getCurrentSession.mockReturnValueOnce(pending.promise);
    const savingA = harness.client.saveDraft({
      dataPageId: DATA_PAGE_ID,
      document: DOCUMENT,
      expectedRevision: 1,
    });
    const rejected = expect(savingA).rejects.toThrow("account");
    await vi.waitFor(() => {
      return expect(getCurrentSession).toHaveBeenCalledOnce();
    });
    accountState.sessionUserId = "account-b";
    db.prepare("update _data_page_drafts_owner set account_id = ?").run(
      accountState.sessionUserId,
    );
    const documentB = { ...DOCUMENT, header: { title: "B's new title" } };
    db.prepare(
      "update data_pages__drafts set document = ?, updated_by = ?",
    ).run(JSON.stringify(documentB), accountState.sessionUserId);
    const session = makeSession();
    harness.authChanged("SIGNED_IN", {
      ...session,
      user: { ...session.user, id: accountState.sessionUserId },
    });
    await expect(
      harness.client.getDraft({ dataPageId: DATA_PAGE_ID }),
    ).resolves.toMatchObject({ document: documentB });
    pending.resolve(makeSession());
    await rejected;
    expect(transaction).not.toHaveBeenCalled();
    handoffTransaction.mockReturnValueOnce(true);
    expect(
      harness.client.saveDraftWhileClosing({
        dataPageId: DATA_PAGE_ID,
        document: documentB,
        expectedRevision: 1,
      }),
    ).toBe(true);
    await expect(
      harness.client.saveDraft({
        dataPageId: DATA_PAGE_ID,
        document: documentB,
        expectedRevision: 1,
      }),
    ).resolves.toEqual({ status: "saved", revision: 2 });
    expect(
      harness.client.saveDraftWhileClosing({
        dataPageId: DATA_PAGE_ID,
        document: documentB,
        expectedRevision: 2,
      }),
    ).toBe(true);
    expect(
      db.prepare("select revision, updated_by from data_pages__drafts").get(),
    ).toEqual({ revision: 3, updated_by: accountState.sessionUserId });
  });

  it("rejects a different resolved account even without an auth notification", async () => {
    const { db, harness, transaction, accountState } = getDesktopDraftFixture();
    db.prepare(
      "insert into data_pages__drafts values (?, ?, 1, null, 'a-time', ?)",
    ).run(DATA_PAGE_ID, JSON.stringify(STORED), USER_ID);
    await harness.client.getDraft({ dataPageId: DATA_PAGE_ID });
    accountState.sessionUserId = "account-b";
    db.prepare("update _data_page_drafts_owner set account_id = ?").run(
      accountState.sessionUserId,
    );
    await expect(
      harness.client.saveDraft({
        dataPageId: DATA_PAGE_ID,
        document: DOCUMENT,
        expectedRevision: 1,
      }),
    ).rejects.toThrow("account");
    expect(transaction).not.toHaveBeenCalled();
    await expect(
      harness.client.getDraft({ dataPageId: DATA_PAGE_ID }),
    ).resolves.toMatchObject({ revision: 1 });
  });

  it("rejects an old save after sign-out and sign-in by the same account", async () => {
    const { db, harness, transaction, getCurrentSession } =
      getDesktopDraftFixture();
    db.prepare(
      "insert into data_pages__drafts values (?, ?, 1, null, 'a-time', ?)",
    ).run(DATA_PAGE_ID, JSON.stringify(STORED), USER_ID);
    await harness.client.getDraft({ dataPageId: DATA_PAGE_ID });
    const pending =
      Promise.withResolvers<Awaited<ReturnType<typeof getCurrentSession>>>();
    getCurrentSession.mockClear();
    getCurrentSession.mockReturnValueOnce(pending.promise);
    const saving = harness.client.saveDraft({
      dataPageId: DATA_PAGE_ID,
      document: DOCUMENT,
      expectedRevision: 1,
    });
    const rejected = expect(saving).rejects.toThrow("account");
    await vi.waitFor(() => {
      return expect(getCurrentSession).toHaveBeenCalledOnce();
    });
    harness.authChanged("SIGNED_OUT", null);
    harness.authChanged("SIGNED_IN", makeSession());
    pending.resolve(makeSession());
    await rejected;
    expect(transaction).not.toHaveBeenCalled();
  });

  it.each([true, false])(
    "preserves a pending save when the same account refreshes its session (first request: %s)",
    async (firstRequest) => {
      const { db, harness, getCurrentSession } = getDesktopDraftFixture();
      db.prepare(
        "insert into data_pages__drafts values (?, ?, 1, null, 'a-time', ?)",
      ).run(DATA_PAGE_ID, JSON.stringify(STORED), USER_ID);
      if (!firstRequest) {
        await harness.client.getDraft({ dataPageId: DATA_PAGE_ID });
      }
      const pending =
        Promise.withResolvers<Awaited<ReturnType<typeof getCurrentSession>>>();
      getCurrentSession.mockClear();
      getCurrentSession.mockReturnValueOnce(pending.promise);
      const saving = harness.client.saveDraft({
        dataPageId: DATA_PAGE_ID,
        document: DOCUMENT,
        expectedRevision: 1,
      });
      await vi.waitFor(() => {
        return expect(getCurrentSession).toHaveBeenCalledOnce();
      });
      harness.authChanged("TOKEN_REFRESHED", makeSession("new-token"));
      pending.resolve(makeSession("new-token"));
      await expect(saving).resolves.toEqual({ status: "saved", revision: 2 });
      expect(
        db.prepare("select updated_by from data_pages__drafts").get(),
      ).toEqual({ updated_by: USER_ID });
    },
  );

  it.each(["draft", "presence", "local-creation", "summaries"])(
    "does not return B's %s to a read queued by A",
    async (kind) => {
      const { db, harness, query, accountState } = getDesktopDraftFixture();
      const execute = query.getMockImplementation()!;
      const gate = Promise.withResolvers<void>();
      query.mockImplementationOnce(async (request) => {
        await gate.promise;
        return execute(request);
      });
      const reading =
        kind === "draft"
          ? harness.client.getDraft({ dataPageId: DATA_PAGE_ID })
          : kind === "presence"
            ? harness.client.hasDraft({ dataPageId: DATA_PAGE_ID })
            : kind === "local-creation"
              ? harness.client.isCreatedLocally({
                  dataPageId: DATA_PAGE_ID,
                  expectedAccountId: USER_ID as User.Id,
                })
              : harness.client.getDraftSummaries({ workspaceId: WORKSPACE_ID });
      const rejected = expect(reading).rejects.toThrow("account");
      await vi.waitFor(() => {
        return expect(query).toHaveBeenCalled();
      });
      db.prepare(
        "update _data_page_drafts_owner set account_id = 'account-b'",
      ).run();
      db.prepare(
        "insert into data_pages__drafts values (?, ?, 1, null, 'b-time', 'account-b')",
      ).run(
        DATA_PAGE_ID,
        JSON.stringify({ header: { title: "B private draft" } }),
      );
      accountState.sessionUserId = "account-b";
      gate.resolve();
      await rejected;
      expect(
        harness.client.saveDraftWhileClosing({
          dataPageId: DATA_PAGE_ID,
          document: DOCUMENT,
          expectedRevision: 1,
        }),
      ).toBe(false);
    },
  );

  it("does not deliver A's read response after the current session switches to B", async () => {
    const { db, harness, query, handoffTransaction, accountState } =
      getDesktopDraftFixture();
    db.prepare(
      "insert into data_pages__drafts values (?, ?, 1, null, 'today', ?)",
    ).run(DATA_PAGE_ID, JSON.stringify(STORED), USER_ID);
    const execute = query.getMockImplementation()!;
    const gate = Promise.withResolvers<void>();
    query.mockImplementationOnce(async (request) => {
      const result = await execute(request);
      await gate.promise;
      return result;
    });
    const reading = harness.client.getDraft({ dataPageId: DATA_PAGE_ID });
    const rejected = expect(reading).rejects.toThrow("account");
    await vi.waitFor(() => {
      return expect(query).toHaveBeenCalled();
    });
    db.prepare(
      "update _data_page_drafts_owner set account_id = 'account-b'",
    ).run();
    accountState.sessionUserId = "account-b";
    gate.resolve();
    await rejected;
    expect(handoffTransaction).not.toHaveBeenCalled();
  });
});

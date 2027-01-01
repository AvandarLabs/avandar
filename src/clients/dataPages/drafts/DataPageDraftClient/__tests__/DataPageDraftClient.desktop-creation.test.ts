import { describe, expect, it, vi } from "vitest";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import {
  DATA_PAGE_ID,
  DOCUMENT,
  makeSession,
  PROFILE_ID,
  STORED,
  USER_ID,
  WORKSPACE_ID,
} from "./DataPageDraftClientTestFixtures";
import { getDesktopDraftFixture } from "./DataPageDraftDesktopFixture";
import type { User } from "$/models/User/User";

describe("DataPageDraftClient on desktop SQLite", () => {
  it("creates the page and first draft together under the workspace profile", async () => {
    const { db, harness, transaction } = getDesktopDraftFixture();
    const id = await harness.client.createPage({
      workspaceId: WORKSPACE_ID,
      name: "  New page  ",
      document: DOCUMENT,
    });
    expect(
      db
        .prepare(
          "select owner_id, owner_profile_id, name, config, is_public, page_type from data_pages where id = ?",
        )
        .get(id),
    ).toEqual({
      owner_id: USER_ID,
      owner_profile_id: PROFILE_ID,
      name: "New page",
      config: "{}",
      is_public: 0,
      page_type: "blank",
    });
    expect(
      db
        .prepare(
          "select document, revision from data_pages__drafts where data_page_id = ?",
        )
        .get(id),
    ).toEqual({
      document: JSON.stringify(DataPageDocument.toJson(DOCUMENT)),
      revision: 1,
    });
    expect(transaction).toHaveBeenCalledTimes(1);
    expect(
      db
        .prepare("select data_page_id, account_id from _data_pages_local")
        .all(),
    ).toEqual([{ data_page_id: id, account_id: USER_ID }]);
  });

  it("creates a page with the requested type", async () => {
    const { db, harness, transaction } = getDesktopDraftFixture();
    const id = await harness.client.createPage({
      workspaceId: WORKSPACE_ID,
      name: "New page",
      document: DOCUMENT,
      pageType: "article",
    });

    expect(
      db.prepare("select page_type from data_pages where id = ?").get(id),
    ).toEqual({ page_type: "article" });
    expect(transaction).toHaveBeenCalledOnce();
  });

  it("does not mistake an owned mirrored page for one created locally", async () => {
    const { db, harness } = getDesktopDraftFixture();
    db.prepare(
      "insert into data_pages__drafts values (?, ?, 1, null, 'today', ?)",
    ).run(DATA_PAGE_ID, JSON.stringify(STORED), USER_ID);
    await expect(
      harness.client.isCreatedLocally({
        dataPageId: DATA_PAGE_ID,
        expectedAccountId: USER_ID as User.Id,
      }),
    ).resolves.toBe(false);
  });

  it("does not authorize a local creation record belonging to another account", async () => {
    const { db, harness, accountState } = getDesktopDraftFixture();
    const id = await harness.client.createPage({
      workspaceId: WORKSPACE_ID,
      name: "A page",
      document: DOCUMENT,
    });
    await expect(
      harness.client.isCreatedLocally({
        dataPageId: id,
        expectedAccountId: USER_ID as User.Id,
      }),
    ).resolves.toBe(true);
    accountState.sessionUserId = "account-b";
    db.prepare("update _data_page_drafts_owner set account_id = ?").run(
      accountState.sessionUserId,
    );
    const session = makeSession();
    harness.authChanged("SIGNED_IN", {
      ...session,
      user: { ...session.user, id: accountState.sessionUserId },
    });
    await expect(
      harness.client.isCreatedLocally({
        dataPageId: id,
        expectedAccountId: accountState.sessionUserId as User.Id,
      }),
    ).resolves.toBe(false);
    await expect(
      harness.client.isCreatedLocally({
        dataPageId: id,
        expectedAccountId: USER_ID as User.Id,
      }),
    ).rejects.toThrow("account");
    expect(
      db
        .prepare(
          "select document from data_pages__drafts where data_page_id = ?",
        )
        .get(id),
    ).toEqual({ document: JSON.stringify(DataPageDocument.toJson(DOCUMENT)) });
  });

  it("rolls back the page when inserting its draft fails", async () => {
    const { db, harness } = getDesktopDraftFixture();
    db.exec(
      "create trigger reject_draft before insert on data_pages__drafts begin select raise(abort, 'draft rejected'); end;",
    );
    await expect(
      harness.client.createPage({
        workspaceId: WORKSPACE_ID,
        name: "New",
        document: DOCUMENT,
      }),
    ).rejects.toThrow("draft rejected");
    expect(
      db.prepare("select count(*) as count from data_pages").get(),
    ).toEqual({ count: 1 });
  });

  it("rolls back both page rows when the local creation record cannot be written", async () => {
    const { db, harness } = getDesktopDraftFixture();
    db.exec(
      "create trigger reject_local_page before insert on _data_pages_local begin select raise(abort, 'local record rejected'); end;",
    );
    await expect(
      harness.client.createPage({
        workspaceId: WORKSPACE_ID,
        name: "New",
        document: DOCUMENT,
      }),
    ).rejects.toThrow("local record rejected");
    expect(
      db.prepare("select count(*) as count from data_pages").get(),
    ).toEqual({ count: 1 });
    expect(db.prepare("select * from data_pages__drafts").all()).toEqual([]);
    expect(db.prepare("select * from _data_pages_local").all()).toEqual([]);
  });

  it("does not create anything without the caller's workspace profile", async () => {
    const { db, harness, transaction } = getDesktopDraftFixture();
    db.exec("delete from user_profiles");
    await expect(
      harness.client.createPage({
        workspaceId: WORKSPACE_ID,
        name: "New",
        document: DOCUMENT,
      }),
    ).rejects.toThrow();
    expect(transaction).not.toHaveBeenCalled();
  });

  it.each([2, 3])(
    "rejects a loaded draft when the account changes %i continuations after session validation",
    async (continuations) => {
      const { db, harness, getCurrentSession, accountState } =
        getDesktopDraftFixture();
      db.prepare(
        "insert into data_pages__drafts values (?, ?, 1, null, 'a-time', ?)",
      ).run(DATA_PAGE_ID, JSON.stringify(STORED), USER_ID);
      await harness.client.getDraft({ dataPageId: DATA_PAGE_ID });
      const switchAccount = () => {
        accountState.sessionUserId = "account-b";
        db.prepare("update _data_page_drafts_owner set account_id = ?").run(
          accountState.sessionUserId,
        );
        const session = makeSession();
        harness.authChanged("SIGNED_IN", {
          ...session,
          user: { ...session.user, id: accountState.sessionUserId },
        });
      };
      const afterContinuation = (remaining: number) => {
        queueMicrotask(() => {
          if (remaining === 1) {
            switchAccount();
          } else {
            afterContinuation(remaining - 1);
          }
        });
      };
      getCurrentSession
        .mockResolvedValueOnce(makeSession())
        .mockImplementationOnce(async () => {
          afterContinuation(continuations);
          return makeSession();
        });
      await expect(
        harness.client.getDraft({ dataPageId: DATA_PAGE_ID }),
      ).rejects.toThrow("account");
      expect(
        harness.client.saveDraftWhileClosing({
          dataPageId: DATA_PAGE_ID,
          document: DOCUMENT,
          expectedRevision: 1,
        }),
      ).toBe(false);
    },
  );

  it.each([0, 1])(
    "refuses a queued account A save at revision %i after the mirror belongs to B",
    async (expectedRevision) => {
      const { db, harness, transaction, accountState } =
        getDesktopDraftFixture();
      const execute = transaction.getMockImplementation()!;
      const gate = Promise.withResolvers<void>();
      transaction.mockImplementationOnce(async (request) => {
        await gate.promise;
        return execute(request);
      });
      const saving = harness.client.saveDraft({
        dataPageId: DATA_PAGE_ID,
        document: DOCUMENT,
        expectedRevision,
      });
      const rejected = expect(saving).rejects.toThrow("account");
      await vi.waitFor(() => {
        return expect(transaction).toHaveBeenCalled();
      });
      db.prepare(
        "update _data_page_drafts_owner set account_id = 'account-b'",
      ).run();
      accountState.sessionUserId = "account-b";
      if (expectedRevision === 1) {
        db.prepare(
          "insert into data_pages__drafts values (?, ?, 1, null, 'b-time', 'account-b')",
        ).run(
          DATA_PAGE_ID,
          JSON.stringify({ header: { title: "B private draft" } }),
        );
      }
      const pageBefore = db.prepare("select * from data_pages").all();
      const draftsBefore = db.prepare("select * from data_pages__drafts").all();
      gate.resolve();
      await rejected;
      expect(db.prepare("select * from data_pages").all()).toEqual(pageBefore);
      expect(db.prepare("select * from data_pages__drafts").all()).toEqual(
        draftsBefore,
      );
    },
  );

  it("does not create either row when ownership changes before the queued creation executes", async () => {
    const { db, harness, transaction, accountState } = getDesktopDraftFixture();
    const execute = transaction.getMockImplementation()!;
    const gate = Promise.withResolvers<void>();
    transaction.mockImplementationOnce(async (request) => {
      await gate.promise;
      return execute(request);
    });
    const creating = harness.client.createPage({
      workspaceId: WORKSPACE_ID,
      name: "A page",
      document: DOCUMENT,
    });
    const rejected = expect(creating).rejects.toThrow("account");
    await vi.waitFor(() => {
      return expect(transaction).toHaveBeenCalled();
    });
    db.prepare(
      "update _data_page_drafts_owner set account_id = 'account-b'",
    ).run();
    accountState.sessionUserId = "account-b";
    const pageBefore = db.prepare("select * from data_pages").all();
    gate.resolve();
    await rejected;
    expect(db.prepare("select * from data_pages").all()).toEqual(pageBefore);
    expect(db.prepare("select * from data_pages__drafts").all()).toEqual([]);
  });
});

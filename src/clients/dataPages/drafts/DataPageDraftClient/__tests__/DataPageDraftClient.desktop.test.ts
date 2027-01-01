import { describe, expect, it } from "vitest";
import { CopyNeedsWebError } from "../CopyNeedsWebError";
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
  it("refuses an old editor's save first invoked after B loads the same SQLite page", async () => {
    const { db, harness, transaction, handoffTransaction, accountState } =
      getDesktopDraftFixture();
    db.prepare(
      "insert into data_pages__drafts values (?, ?, 1, null, 'today', ?)",
    ).run(DATA_PAGE_ID, JSON.stringify(STORED), USER_ID);
    await harness.client.getDraft({ dataPageId: DATA_PAGE_ID });
    accountState.sessionUserId = "account-b";
    db.prepare("update _data_page_drafts_owner set account_id = ?").run(
      accountState.sessionUserId,
    );
    const session = makeSession();
    harness.authChanged("SIGNED_IN", {
      ...session,
      user: { ...session.user, id: accountState.sessionUserId },
    });
    await harness.client.getDraft({ dataPageId: DATA_PAGE_ID });
    const before = db.prepare("select * from data_pages__drafts").all();
    const save = {
      dataPageId: DATA_PAGE_ID,
      document: DOCUMENT,
      expectedRevision: 1,
      expectedAccountId: USER_ID as User.Id,
    };
    await expect(harness.client.saveDraft(save)).rejects.toThrow("account");
    expect(harness.client.saveDraftWhileClosing(save)).toBe(false);
    expect(transaction).not.toHaveBeenCalled();
    expect(handoffTransaction).not.toHaveBeenCalled();
    expect(db.prepare("select * from data_pages__drafts").all()).toEqual(
      before,
    );
  });

  it("saves the page type on handoff for the current SQLite account", async () => {
    const { db, harness } = getDesktopDraftFixture();
    const save = {
      dataPageId: DATA_PAGE_ID,
      document: DOCUMENT,
      expectedRevision: 0,
      expectedAccountId: USER_ID as User.Id,
    };
    await expect(harness.client.saveDraft(save)).resolves.toEqual({
      status: "saved",
      revision: 1,
    });
    expect(
      harness.client.saveDraftWhileClosing({
        ...save,
        expectedRevision: 1,
        pageType: "wrapup",
      }),
    ).toBe(true);
    expect(
      db.prepare("select revision, updated_by from data_pages__drafts").get(),
    ).toEqual({ revision: 2, updated_by: USER_ID });
    expect(db.prepare("select page_type from data_pages").get()).toEqual({
      page_type: "wrapup",
    });
  });

  it("reads stored JSON without renaming keys or removing nulls", async () => {
    const { db, harness } = getDesktopDraftFixture();
    db.prepare(
      "insert into data_pages__drafts values (?, ?, 1, null, 'today', null)",
    ).run(DATA_PAGE_ID, JSON.stringify(STORED));
    await expect(
      harness.client.getDraft({ dataPageId: DATA_PAGE_ID }),
    ).resolves.toEqual({
      dataPageId: DATA_PAGE_ID,
      document: STORED,
      revision: 1,
      updatedAt: "today",
      updatedBy: undefined,
    });
    await expect(
      harness.client.hasDraft({ dataPageId: DATA_PAGE_ID }),
    ).resolves.toBe(true);
  });

  it("answers undefined and false when the draft is absent", async () => {
    const { harness } = getDesktopDraftFixture();
    await expect(
      harness.client.getDraft({ dataPageId: DATA_PAGE_ID }),
    ).resolves.toBeUndefined();
    await expect(
      harness.client.hasDraft({ dataPageId: DATA_PAGE_ID }),
    ).resolves.toBe(false);
  });

  it("returns the page type alongside the revision from the owned SQLite draft", async () => {
    const { harness } = getDesktopDraftFixture();
    await harness.client.saveDraft({
      dataPageId: DATA_PAGE_ID,
      document: DOCUMENT,
      expectedRevision: 0,
      pageType: "article",
    });
    await expect(
      harness.client.getDraft({
        dataPageId: DATA_PAGE_ID,
        includePageType: true,
        expectedAccountId: USER_ID as User.Id,
      }),
    ).resolves.toMatchObject({ revision: 1, pageType: "article" });
  });

  it("saves the page type with the new draft even when the page is public", async () => {
    const { db, harness, transaction } = getDesktopDraftFixture();
    db.prepare("update data_pages set visibility = 'public'").run();

    await expect(
      harness.client.saveDraft({
        dataPageId: DATA_PAGE_ID,
        document: DOCUMENT,
        expectedRevision: 0,
        pageType: "article",
      }),
    ).resolves.toEqual({ status: "saved", revision: 1 });

    expect(db.prepare("select name, page_type from data_pages").get()).toEqual({
      name: "Stored title",
      page_type: "article",
    });
    expect(transaction).toHaveBeenCalledOnce();
  });

  it("keeps the stored page type when saving without a type", async () => {
    const { db, harness } = getDesktopDraftFixture();
    db.prepare("update data_pages set page_type = 'article'").run();

    await harness.client.saveDraft({
      dataPageId: DATA_PAGE_ID,
      document: DOCUMENT,
      expectedRevision: 0,
    });

    expect(db.prepare("select name, page_type from data_pages").get()).toEqual({
      name: "New title",
      page_type: "article",
    });
  });

  it("keeps the stored page type during a snapshot transition", async () => {
    const { db, harness } = getDesktopDraftFixture();
    db.prepare(
      "update data_pages set snapshot_transition_kind = 'publishing'",
    ).run();

    await harness.client.saveDraft({
      dataPageId: DATA_PAGE_ID,
      document: DOCUMENT,
      expectedRevision: 0,
      pageType: "wrapup",
    });

    expect(db.prepare("select page_type from data_pages").get()).toEqual({
      page_type: "dashboard",
    });
  });

  it.each([0, 1])(
    "leaves every field unchanged when stored revision is expected %i plus one",
    async (expectedRevision) => {
      const { db, harness, transaction } = getDesktopDraftFixture();
      db.prepare(
        "insert into data_pages__drafts values (?, ?, ?, ?, 'original-time', ?)",
      ).run(
        DATA_PAGE_ID,
        JSON.stringify(STORED),
        expectedRevision + 1,
        '{"content":[]}',
        USER_ID,
      );
      const pageBefore = db.prepare("select * from data_pages").get();
      const draftBefore = db.prepare("select * from data_pages__drafts").get();
      await expect(
        harness.client.saveDraft({
          dataPageId: DATA_PAGE_ID,
          document: DOCUMENT,
          expectedRevision,
          pageType: "donor_report",
        }),
      ).resolves.toEqual({ status: "stale" });
      expect(db.prepare("select * from data_pages").get()).toEqual(pageBefore);
      expect(db.prepare("select * from data_pages__drafts").get()).toEqual(
        draftBefore,
      );
      expect(transaction).toHaveBeenCalledTimes(1);
    },
  );

  it("saves the expected revision and follows the trimmed draft title", async () => {
    const { db, harness } = getDesktopDraftFixture();
    db.prepare(
      "insert into data_pages__drafts values (?, ?, 1, ?, 'original-time', ?)",
    ).run(DATA_PAGE_ID, JSON.stringify(STORED), '{"content":[]}', USER_ID);
    await expect(
      harness.client.saveDraft({
        dataPageId: DATA_PAGE_ID,
        document: { ...DOCUMENT, header: { title: "  New title  " } },
        expectedRevision: 1,
      }),
    ).resolves.toEqual({ status: "saved", revision: 2 });
    expect(db.prepare("select name from data_pages").get()).toEqual({
      name: "New title",
    });
    expect(
      db
        .prepare(
          "select revision, original_config, updated_by from data_pages__drafts",
        )
        .get(),
    ).toEqual({
      revision: 2,
      original_config: '{"content":[]}',
      updated_by: USER_ID,
    });
  });

  it.each([
    { visibility: "public", transition: null, title: "New title" },
    { visibility: "draft", transition: "publishing", title: "New title" },
    { visibility: "draft", transition: null, title: "   " },
    { visibility: "draft", transition: null, title: "Stored title" },
  ])(
    "does not change the page row for %j",
    async ({ visibility, transition, title }) => {
      const { db, harness } = getDesktopDraftFixture();
      db.prepare(
        "update data_pages set visibility = ?, snapshot_transition_kind = ?",
      ).run(visibility, transition);
      const before = db.prepare("select * from data_pages").get();
      await harness.client.saveDraft({
        dataPageId: DATA_PAGE_ID,
        document: { ...DOCUMENT, header: { title } },
        expectedRevision: 0,
      });
      expect(db.prepare("select * from data_pages").get()).toEqual(before);
    },
  );

  it.each([
    ["{}", null],
    ['{"content":[]}', '{"content":[]}'],
    ['"a legacy string"', '"a legacy string"'],
  ])(
    "preserves canonical original config %s on the first save",
    async (config, original) => {
      const { db, harness } = getDesktopDraftFixture();
      db.prepare("update data_pages set config = ?").run(config);
      await harness.client.saveDraft({
        dataPageId: DATA_PAGE_ID,
        document: DOCUMENT,
        expectedRevision: 0,
      });
      expect(
        db.prepare("select original_config from data_pages__drafts").get(),
      ).toEqual({ original_config: original });
      expect(db.prepare("select config from data_pages").get()).toEqual({
        config,
      });
    },
  );

  it("lists only summaries in the requested workspace", async () => {
    const { db, harness } = getDesktopDraftFixture();
    await harness.client.saveDraft({
      dataPageId: DATA_PAGE_ID,
      document: DOCUMENT,
      expectedRevision: 0,
    });
    const summaries = await harness.client.getDraftSummaries({
      workspaceId: WORKSPACE_ID,
    });
    expect(summaries).toEqual([
      {
        dataPageId: DATA_PAGE_ID,
        title: "New title",
        revision: 1,
        updatedAt: expect.any(String),
      },
    ]);
    db.prepare(
      "update data_pages set workspace_id = 'another-workspace'",
    ).run();
    await expect(
      harness.client.getDraftSummaries({ workspaceId: WORKSPACE_ID }),
    ).resolves.toEqual([]);
  });

  it("rejects a copy before changing anything", async () => {
    const { harness, transaction } = getDesktopDraftFixture();
    await expect(
      harness.client.createPageCopy({
        sourceDataPageId: DATA_PAGE_ID,
        name: "Copy",
        document: DOCUMENT,
      }),
    ).rejects.toBeInstanceOf(CopyNeedsWebError);
    expect(transaction).not.toHaveBeenCalled();
  });
});

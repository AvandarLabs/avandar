import { describe, expect, it, vi } from "vitest";
import {
  createTestClient,
  DATA_PAGE_ID,
  DOCUMENT,
  makeSession,
  STORED,
  USER_ID,
  WORKSPACE_ID,
} from "./DataPageDraftClientTestFixtures";
import { getDesktopDraftFixture } from "./DataPageDraftDesktopFixture";
import type { User } from "$/models/User/User";
import type { DataPageDraftClientDependencies } from "../DataPageDraftClient.types";

describe("DataPageDraftClient on desktop SQLite", () => {
  it("hands a closing save to IPC synchronously after loading the page", async () => {
    const { db, harness, handoffTransaction } = getDesktopDraftFixture();
    db.prepare(
      "insert into data_pages__drafts values (?, ?, 1, null, 'today', ?)",
    ).run(DATA_PAGE_ID, JSON.stringify(STORED), USER_ID);
    await harness.client.getDraft({ dataPageId: DATA_PAGE_ID });
    expect(
      harness.client.saveDraftWhileClosing({
        dataPageId: DATA_PAGE_ID,
        document: DOCUMENT,
        expectedRevision: 1,
      }),
    ).toBe(true);
    expect(handoffTransaction).toHaveBeenCalledTimes(1);
    expect(db.prepare("select revision from data_pages__drafts").get()).toEqual(
      { revision: 2 },
    );
  });

  it("does not claim a closing save was handed off without a known page account", () => {
    const { harness, transaction, handoffTransaction } =
      getDesktopDraftFixture();
    expect(
      harness.client.saveDraftWhileClosing({
        dataPageId: DATA_PAGE_ID,
        document: DOCUMENT,
        expectedRevision: 0,
      }),
    ).toBe(false);
    expect(handoffTransaction).not.toHaveBeenCalled();
    expect(transaction).not.toHaveBeenCalled();
  });

  it("returns false when the native bridge does not enqueue a closing save", async () => {
    const { db, harness, transaction, handoffTransaction } =
      getDesktopDraftFixture();
    db.prepare(
      "insert into data_pages__drafts values (?, ?, 1, null, 'today', ?)",
    ).run(DATA_PAGE_ID, JSON.stringify(STORED), USER_ID);
    await harness.client.getDraft({ dataPageId: DATA_PAGE_ID });
    handoffTransaction.mockReturnValueOnce(false);
    expect(
      harness.client.saveDraftWhileClosing({
        dataPageId: DATA_PAGE_ID,
        document: DOCUMENT,
        expectedRevision: 1,
      }),
    ).toBe(false);
    expect(transaction).not.toHaveBeenCalled();
  });

  it.each(
    [
      "save",
      "create",
      "draft",
      "presence",
      "local-creation",
      "summaries",
    ].flatMap((operation) => {
      return [
        { operation, firstRequest: true },
        { operation, firstRequest: false },
      ];
    }),
  )(
    "rejects A's $operation when B signs in during session lookup (first request: $firstRequest)",
    async ({ operation, firstRequest }) => {
      const {
        db,
        harness,
        transaction,
        query,
        getCurrentSession,
        accountState,
      } = getDesktopDraftFixture();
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
      query.mockClear();
      const result =
        operation === "save"
          ? harness.client.saveDraft({
              dataPageId: DATA_PAGE_ID,
              document: DOCUMENT,
              expectedRevision: 1,
            })
          : operation === "create"
            ? harness.client.createPage({
                workspaceId: WORKSPACE_ID,
                name: "A page",
                document: DOCUMENT,
              })
            : operation === "draft"
              ? harness.client.getDraft({ dataPageId: DATA_PAGE_ID })
              : operation === "presence"
                ? harness.client.hasDraft({ dataPageId: DATA_PAGE_ID })
                : operation === "local-creation"
                  ? harness.client.isCreatedLocally({
                      dataPageId: DATA_PAGE_ID,
                      expectedAccountId: USER_ID as User.Id,
                    })
                  : harness.client.getDraftSummaries({
                      workspaceId: WORKSPACE_ID,
                    });
      const rejected = expect(result).rejects.toThrow("account");
      await vi.waitFor(() => {
        return expect(getCurrentSession).toHaveBeenCalledOnce();
      });
      accountState.sessionUserId = "account-b";
      const documentB = { header: { title: "B private draft" } };
      db.prepare("update _data_page_drafts_owner set account_id = ?").run(
        accountState.sessionUserId,
      );
      db.prepare(
        "update data_pages__drafts set document = ?, updated_by = ?",
      ).run(JSON.stringify(documentB), accountState.sessionUserId);
      db.prepare("insert into user_profiles values ('b-profile', ?, ?)").run(
        WORKSPACE_ID,
        accountState.sessionUserId,
      );
      const session = makeSession();
      const sessionB = {
        ...session,
        user: { ...session.user, id: accountState.sessionUserId },
      };
      harness.authChanged("SIGNED_IN", sessionB);
      const pagesBefore = db.prepare("select * from data_pages").all();
      const draftsBefore = db.prepare("select * from data_pages__drafts").all();
      pending.resolve(sessionB);
      await rejected;
      expect(query).not.toHaveBeenCalled();
      expect(transaction).not.toHaveBeenCalled();
      expect(db.prepare("select * from data_pages").all()).toEqual(pagesBefore);
      expect(db.prepare("select * from data_pages__drafts").all()).toEqual(
        draftsBefore,
      );
      expect(
        harness.client.saveDraftWhileClosing({
          dataPageId: DATA_PAGE_ID,
          document: DOCUMENT,
          expectedRevision: 1,
        }),
      ).toBe(false);
      await expect(
        harness.client.getDraft({ dataPageId: DATA_PAGE_ID }),
      ).resolves.toMatchObject({
        document: documentB,
        updatedBy: accountState.sessionUserId,
      });
    },
  );

  it.each([true, false])(
    "rejects A's save when B signs in during platform readiness (first request: %s)",
    async (firstRequest) => {
      const { db, harness, transaction, waitForPlatform, accountState } =
        getDesktopDraftFixture();
      db.prepare(
        "insert into data_pages__drafts values (?, ?, 1, null, 'a-time', ?)",
      ).run(DATA_PAGE_ID, JSON.stringify(STORED), USER_ID);
      if (!firstRequest) {
        await harness.client.getDraft({ dataPageId: DATA_PAGE_ID });
      }
      const ready = Promise.withResolvers<"desktop">();
      waitForPlatform.mockReturnValueOnce(ready.promise);
      const save = {
        dataPageId: DATA_PAGE_ID,
        document: DOCUMENT,
        expectedRevision: 1,
      };
      const saving = harness.client.saveDraft(save);
      const rejected = expect(saving).rejects.toThrow("account");
      accountState.sessionUserId = "account-b";
      db.prepare("update _data_page_drafts_owner set account_id = ?").run(
        accountState.sessionUserId,
      );
      db.prepare(
        "update data_pages__drafts set document = ?, updated_by = ?",
      ).run(
        JSON.stringify({ header: { title: "B private draft" } }),
        accountState.sessionUserId,
      );
      const draftBefore = db.prepare("select * from data_pages__drafts").get();
      const pageBefore = db.prepare("select * from data_pages").get();
      const session = makeSession();
      harness.authChanged("SIGNED_IN", {
        ...session,
        user: { ...session.user, id: accountState.sessionUserId },
      });
      ready.resolve("desktop");
      await rejected;
      expect(transaction).not.toHaveBeenCalled();
      expect(db.prepare("select * from data_pages__drafts").get()).toEqual(
        draftBefore,
      );
      expect(db.prepare("select * from data_pages").get()).toEqual(pageBefore);
      expect(harness.client.saveDraftWhileClosing(save)).toBe(false);
      await expect(harness.client.saveDraft(save)).resolves.toEqual({
        status: "saved",
        revision: 2,
      });
      expect(
        db.prepare("select updated_by from data_pages__drafts").get(),
      ).toEqual({ updated_by: accountState.sessionUserId });
    },
  );

  it.each([
    { marker: false, bridge: false },
    { marker: false, bridge: true },
    { marker: true, bridge: false },
  ])(
    "refuses an unbound save during desktop startup (marker: $marker, bridge: $bridge)",
    async ({ marker, bridge }) => {
      const {
        db,
        transaction,
        getCurrentSession,
        waitForPlatform,
        accountState,
      } = getDesktopDraftFixture();
      const ready = Promise.withResolvers<"desktop">();
      waitForPlatform.mockReturnValueOnce(ready.promise);
      const isDesktop = vi.fn(() => {
        return marker;
      });
      const isDesktopAuthReady = vi.fn(() => {
        return bridge;
      });
      const getDbClient =
        vi.fn<DataPageDraftClientDependencies["getDbClient"]>();
      const onAuthStateChange =
        vi.fn<DataPageDraftClientDependencies["onAuthStateChange"]>();
      const { client } = createTestClient({
        waitForPlatform,
        isDesktop,
        isElectrobunPage: () => {
          return true;
        },
        isDesktopAuthReady,
        getDbClient,
        onAuthStateChange,
        getCurrentSession,
        transaction,
      });
      const save = {
        dataPageId: DATA_PAGE_ID,
        document: DOCUMENT,
        expectedRevision: 0,
      };
      const saving = client.saveDraft(save);
      const rejected = expect(saving).rejects.toThrow("account");
      expect(waitForPlatform).toHaveBeenCalledOnce();
      expect(getCurrentSession).not.toHaveBeenCalled();
      expect(onAuthStateChange).not.toHaveBeenCalled();
      accountState.sessionUserId = "account-b";
      db.prepare("update _data_page_drafts_owner set account_id = ?").run(
        accountState.sessionUserId,
      );
      isDesktop.mockReturnValue(true);
      isDesktopAuthReady.mockReturnValue(true);
      ready.resolve("desktop");
      await rejected;
      expect(getDbClient).not.toHaveBeenCalled();
      expect(getCurrentSession).not.toHaveBeenCalled();
      expect(transaction).not.toHaveBeenCalled();
      await expect(client.saveDraft(save)).resolves.toEqual({
        status: "saved",
        revision: 1,
      });
      expect(
        db.prepare("select updated_by from data_pages__drafts").get(),
      ).toEqual({ updated_by: accountState.sessionUserId });
    },
  );

  it("cannot overwrite B's draft with a closing save associated with A", async () => {
    const { db, harness, transaction, accountState } = getDesktopDraftFixture();
    db.prepare(
      "insert into data_pages__drafts values (?, ?, 1, null, 'today', ?)",
    ).run(DATA_PAGE_ID, JSON.stringify(STORED), USER_ID);
    await harness.client.getDraft({ dataPageId: DATA_PAGE_ID });
    db.prepare(
      "update _data_page_drafts_owner set account_id = 'account-b'",
    ).run();
    db.prepare(
      "update data_pages__drafts set document = ?, updated_by = 'account-b'",
    ).run(JSON.stringify({ header: { title: "B private draft" } }));
    accountState.sessionUserId = "account-b";
    const before = db.prepare("select * from data_pages__drafts").all();
    harness.client.saveDraftWhileClosing({
      dataPageId: DATA_PAGE_ID,
      document: DOCUMENT,
      expectedRevision: 1,
    });
    await vi.waitFor(() => {
      return expect(transaction).toHaveBeenCalled();
    });
    expect(db.prepare("select * from data_pages__drafts").all()).toEqual(
      before,
    );
  });
});

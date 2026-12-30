import { describe, expect, it, vi } from "vitest";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import {
  createTestClient,
  DATA_PAGE_ID,
  DOCUMENT,
  makeSession,
  STORED,
  WORKSPACE_ID,
} from "./DataPageDraftClientTestFixtures";
import type { Session } from "@supabase/supabase-js";

const SAVE = {
  dataPageId: DATA_PAGE_ID,
  document: DOCUMENT,
  expectedRevision: 3,
};

describe("DataPageDraftClient on the web", () => {
  it("does not use a transport before the platform is ready", async () => {
    const ready = Promise.withResolvers<"web">();
    const { client, queryOps } = createTestClient({
      waitForPlatform: () => {
        return ready.promise;
      },
    });
    const result = client.getDraft({ dataPageId: DATA_PAGE_ID });
    expect(queryOps).toEqual([]);
    ready.resolve("web");
    await result;
    expect(queryOps.length).toBeGreaterThan(0);
  });

  it.each([true, false])(
    "rejects A's save when B signs in during platform readiness (first request: %s)",
    async (firstRequest) => {
      const {
        client,
        response,
        waitForPlatform,
        getSession,
        authChanged,
        rpc,
        requestHeaders,
      } = createTestClient();
      if (!firstRequest) {
        response.data = {
          data_page_id: DATA_PAGE_ID,
          document: STORED,
          revision: 3,
          updated_at: "today",
          updated_by: null,
        };
        await client.getDraft({ dataPageId: DATA_PAGE_ID });
      }
      const ready = Promise.withResolvers<"web">();
      waitForPlatform.mockReturnValueOnce(ready.promise);
      const saving = client.saveDraft(SAVE);
      const rejected = expect(saving).rejects.toThrow("account");
      const sessionB = createPartialDoubleForTest<Session>({
        access_token: "b-token",
        user: { id: "account-b" },
      });
      authChanged("SIGNED_IN", sessionB);
      getSession.mockResolvedValue({
        data: { session: sessionB },
        error: null,
      });
      ready.resolve("web");
      await rejected;
      expect(rpc).not.toHaveBeenCalled();
      expect(client.saveDraftWhileClosing(SAVE)).toBe(false);
      response.data = 4;
      await expect(client.saveDraft(SAVE)).resolves.toEqual({
        status: "saved",
        revision: 4,
      });
      expect(requestHeaders.at(-1)).toEqual([
        "Authorization",
        "Bearer b-token",
      ]);
    },
  );

  it("accepts the initial web session and its same-account refresh during platform readiness", async () => {
    const {
      client,
      response,
      waitForPlatform,
      authChanged,
      requestHeaders,
      getSession,
    } = createTestClient();
    const ready = Promise.withResolvers<"web">();
    waitForPlatform.mockReturnValueOnce(ready.promise);
    response.data = 4;
    const saving = client.saveDraft(SAVE);
    authChanged("INITIAL_SESSION", makeSession());
    authChanged("SIGNED_IN", makeSession());
    const refreshed = makeSession("refreshed-token");
    authChanged("TOKEN_REFRESHED", refreshed);
    getSession.mockResolvedValue({ data: { session: refreshed }, error: null });
    ready.resolve("web");
    await expect(saving).resolves.toEqual({ status: "saved", revision: 4 });
    expect(requestHeaders).toEqual([
      ["Authorization", "Bearer refreshed-token"],
    ]);
  });

  it.each(["load", "create", "copy"])(
    "does not restore a page association when %s completes after an account switch",
    async (operation) => {
      const { client, completeRequest, authChanged, fetch } =
        createTestClient();
      const pending =
        Promise.withResolvers<Awaited<ReturnType<typeof completeRequest>>>();
      completeRequest.mockReturnValueOnce(pending.promise);
      const request =
        operation === "load"
          ? client.getDraft({ dataPageId: DATA_PAGE_ID })
          : operation === "create"
            ? client.createPage({
                workspaceId: WORKSPACE_ID,
                name: "New",
                document: DOCUMENT,
              })
            : client.createPageCopy({
                sourceDataPageId: DATA_PAGE_ID,
                name: "Copy",
                document: DOCUMENT,
              });
      const rejected = expect(request).rejects.toThrow("account changed");
      await vi.waitFor(() => {
        return expect(completeRequest).toHaveBeenCalled();
      });
      authChanged(
        "SIGNED_IN",
        createPartialDoubleForTest<Session>({
          access_token: "other-token",
          user: { id: "other-user" },
        }),
      );
      pending.resolve({
        data:
          operation === "load"
            ? {
                data_page_id: DATA_PAGE_ID,
                document: STORED,
                revision: 3,
                updated_at: "today",
                updated_by: null,
              }
            : DATA_PAGE_ID,
        error: null,
      });
      await rejected;
      expect(client.saveDraftWhileClosing(SAVE)).toBe(false);
      expect(fetch).not.toHaveBeenCalled();
    },
  );

  it("keeps a loaded page's association when its own account refreshes during the request", async () => {
    const { client, completeRequest, authChanged, fetch } = createTestClient();
    const pending =
      Promise.withResolvers<Awaited<ReturnType<typeof completeRequest>>>();
    completeRequest.mockReturnValueOnce(pending.promise);
    const loading = client.getDraft({ dataPageId: DATA_PAGE_ID });
    await vi.waitFor(() => {
      return expect(completeRequest).toHaveBeenCalled();
    });
    authChanged("TOKEN_REFRESHED", makeSession("refreshed-token"));
    pending.resolve({
      data: {
        data_page_id: DATA_PAGE_ID,
        document: STORED,
        revision: 3,
        updated_at: "today",
        updated_by: null,
      },
      error: null,
    });
    await loading;
    expect(client.saveDraftWhileClosing(SAVE)).toBe(true);
    expect(fetch).toHaveBeenLastCalledWith(
      expect.any(String),
      expect.objectContaining({
        headers: expect.objectContaining({
          authorization: "Bearer refreshed-token",
        }),
      }),
    );
  });

  it.each(["previous", "next"])(
    "does not launch an old document's RPC when session setup resolves the %s account after a switch",
    async (resolvedAccount) => {
      const { client, response, getSession, authChanged, rpc } =
        createTestClient();
      response.data = {
        data_page_id: DATA_PAGE_ID,
        document: STORED,
        revision: 3,
        updated_at: "today",
        updated_by: null,
      };
      await client.getDraft({ dataPageId: DATA_PAGE_ID });
      getSession.mockClear();
      const nextSession = createPartialDoubleForTest<Session>({
        access_token: "other-token",
        user: { id: "other-user" },
      });
      const pending =
        Promise.withResolvers<Awaited<ReturnType<typeof getSession>>>();
      getSession.mockReturnValueOnce(pending.promise);
      const saving = client.saveDraft(SAVE);
      const rejected = expect(saving).rejects.toThrow("account changed");
      await vi.waitFor(() => {
        return expect(getSession).toHaveBeenCalled();
      });
      authChanged("SIGNED_IN", nextSession);
      pending.resolve({
        data: {
          session: resolvedAccount === "previous" ? makeSession() : nextSession,
        },
        error: null,
      });
      await rejected;
      expect(rpc).not.toHaveBeenCalled();
    },
  );

  it("uses the same account's refreshed token when request setup is pending", async () => {
    const { client, getSession, authChanged, rpc, requestHeaders } =
      createTestClient();
    const pending =
      Promise.withResolvers<Awaited<ReturnType<typeof getSession>>>();
    getSession.mockReturnValueOnce(pending.promise);
    const saving = client.saveDraft(SAVE);
    await vi.waitFor(() => {
      return expect(getSession).toHaveBeenCalled();
    });
    authChanged("TOKEN_REFRESHED", makeSession("refreshed-token"));
    pending.resolve({ data: { session: makeSession() }, error: null });
    await saving;
    expect(rpc).toHaveBeenCalledOnce();
    expect(requestHeaders).toEqual([
      ["Authorization", "Bearer refreshed-token"],
    ]);
  });

  it("rejects the first request if initial session A is followed by sign-out and session B", async () => {
    const { client, getSession, authChanged, rpc } = createTestClient();
    const pending =
      Promise.withResolvers<Awaited<ReturnType<typeof getSession>>>();
    getSession.mockReturnValueOnce(pending.promise);
    const saving = client.saveDraft(SAVE);
    const rejected = expect(saving).rejects.toThrow("account changed");
    await vi.waitFor(() => {
      return expect(getSession).toHaveBeenCalled();
    });
    authChanged("INITIAL_SESSION", makeSession());
    authChanged("SIGNED_OUT", null);
    const nextSession = createPartialDoubleForTest<Session>({
      access_token: "other-token",
      user: { id: "other-user" },
    });
    authChanged("SIGNED_IN", nextSession);
    pending.resolve({ data: { session: nextSession }, error: null });
    await rejected;
    expect(rpc).not.toHaveBeenCalled();
    expect(client.saveDraftWhileClosing(SAVE)).toBe(false);
  });

  it("does not restore an unload token from a session read completed after sign-out", async () => {
    const { client, getSession, authChanged, fetch } = createTestClient();
    const pending =
      Promise.withResolvers<Awaited<ReturnType<typeof getSession>>>();
    getSession.mockReturnValueOnce(pending.promise);
    const saving = client.saveDraft(SAVE);
    const rejected = expect(saving).rejects.toThrow("account changed");
    await vi.waitFor(() => {
      return expect(getSession).toHaveBeenCalled();
    });
    authChanged("SIGNED_OUT", null);
    pending.resolve({ data: { session: makeSession() }, error: null });
    await rejected;
    expect(client.saveDraftWhileClosing(SAVE)).toBe(false);
    expect(fetch).not.toHaveBeenCalled();
  });
});

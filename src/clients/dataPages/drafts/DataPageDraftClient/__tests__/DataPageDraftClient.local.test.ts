import { afterEach, describe, expect, it, vi } from "vitest";
import { createTestClient, DATA_PAGE_ID, USER_ID } from "./DataPageDraftClientTestFixtures";

afterEach(() => { vi.unstubAllGlobals(); });

describe("local drafts", () => {
  it("reads only the signed-in account's newest cached document", async () => {
    const url = (id: string, account: string, projection: string) => `https://example.test/data_pages__drafts?data_page_id=eq.${id}&__avandar_draft_account=${account}&select=${projection}`;
    const entries = [
      [url(DATA_PAGE_ID, USER_ID, "old"), { document: { value: "old" }, revision: 1 }],
      [url(DATA_PAGE_ID, USER_ID, "new"), { document: { value: "new" }, revision: 2 }],
      [url("other", "another-account", "new"), { document: { value: "secret" }, revision: 3 }],
      [url("refusal", USER_ID, "new"), { code: "denied" }],
      [url("empty", USER_ID, "new"), []],
      [`https://example.test/data_pages__drafts?__avandar_draft_account=${USER_ID}`, [{ title: "summary" }]],
    ] as const;
    const cache = { keys: async () => entries.map(([key]) => new Request(key)), match: async (request: Request) => {
      const found = entries.find(([key]) => key === request.url);
      return found ? new Response(JSON.stringify(found[1])) : undefined;
    } };
    vi.stubGlobal("caches", { has: async () => true, open: async () => cache });
    const { client } = createTestClient();
    expect(await client.getLocalDrafts()).toEqual(new Map([[DATA_PAGE_ID, { value: "new" }]]));
  });
  it("returns an empty map when cache storage is unavailable or throws", async () => {
    const { client } = createTestClient();
    vi.stubGlobal("caches", undefined);
    expect(await client.getLocalDrafts()).toEqual(new Map());
    vi.stubGlobal("caches", { has: async () => { throw new Error("blocked"); } });
    expect(await client.getLocalDrafts()).toEqual(new Map());
  });
});

it("reads desktop documents only for the local mirror owner", async () => {
  const { getDesktopDraftFixture } = await import("./DataPageDraftDesktopFixture");
  const { db, harness, accountState } = getDesktopDraftFixture();
  db.prepare('insert into data_pages__drafts (data_page_id, document, revision, updated_at) values (?, ?, ?, ?)').run(DATA_PAGE_ID, JSON.stringify({ title: "local" }), 1, "today");
  expect(await harness.client.getLocalDrafts()).toEqual(new Map([[DATA_PAGE_ID, { title: "local" }]]));
  accountState.sessionUserId = "other";
  await expect(harness.client.getLocalDrafts()).rejects.toThrow();
});

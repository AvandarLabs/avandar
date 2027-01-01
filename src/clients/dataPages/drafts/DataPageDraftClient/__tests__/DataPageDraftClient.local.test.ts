import { afterEach, describe, expect, it, vi } from "vitest";
import { createTestClient, DATA_PAGE_ID, USER_ID } from "./DataPageDraftClientTestFixtures";

const BASE = "data_page_id,document,revision,updated_at,updated_by";
const ENRICHED = `${BASE},data_pages(page_type)`;

afterEach(() => { vi.unstubAllGlobals(); });

describe("local drafts", () => {
  it("reads only the signed-in account's newest cached document", async () => {
    const url = (id: string, account: string, projection: string) => `https://example.test/data_pages__drafts?data_page_id=eq.${id}&__avandar_draft_account=${account}&select=${projection}`;
    const entries = [
      [url(DATA_PAGE_ID, USER_ID, BASE), { document: { value: "old" }, revision: 1 }],
      [url(DATA_PAGE_ID, USER_ID, ENRICHED), { document: { value: "new" }, revision: 2 }],
      [url("other", "another-account", ENRICHED), { document: { value: "secret" }, revision: 3 }],
      [url("refusal", USER_ID, ENRICHED), { code: "denied" }],
      [url("empty", USER_ID, ENRICHED), []],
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

it.each([false, true])("chooses the newest revision regardless of entry order (%s)", async (reverse) => {
  const entries = [1, 2].map((revision) => ({ request: new Request(`https://example.test/data_pages__drafts?data_page_id=eq.${DATA_PAGE_ID}&__avandar_draft_account=${USER_ID}&select=${revision === 1 ? BASE : ENRICHED}`), revision }));
  if (reverse) { entries.reverse(); }
  vi.stubGlobal("caches", { has: async () => true, open: async () => ({ keys: async () => entries.map(({ request }) => request), match: async (request: Request) => new Response(JSON.stringify([{ document: { revision: entries.find((entry) => entry.request.url === request.url)?.revision }, revision: entries.find((entry) => entry.request.url === request.url)?.revision }])) }) });
  expect(await createTestClient().client.getLocalDrafts()).toEqual(new Map([[DATA_PAGE_ID, { revision: 2 }]]));
});

it("skips malformed JSON, HTTP refusals and an absent session", async () => {
  const requests = ["broken", "401", "403", "404"].map((id) => new Request(`https://example.test/data_pages__drafts?data_page_id=eq.${id}&__avandar_draft_account=${USER_ID}&select=${ENRICHED}`));
  vi.stubGlobal("caches", { has: async () => true, open: async () => ({ keys: async () => requests, match: async (request: Request) => {
    const id = new URL(request.url).searchParams.get("data_page_id")?.slice(3);
    return id === "broken" ? new Response("not json") : new Response(JSON.stringify({ document: {}, revision: 99 }), { status: Number(id) });
  } }) });
  expect(await createTestClient().client.getLocalDrafts()).toEqual(new Map());
  const { client, getSession } = createTestClient();
  getSession.mockResolvedValueOnce({ data: { session: null }, error: null } as never);
  expect(await client.getLocalDrafts()).toEqual(new Map());
});


it.each([401, 403, 404, 200])("only counts an available preferred draft response (%s)", async (status) => {
  for (const reverse of [false, true]) {
    const base = new Request(`https://example.test/data_pages__drafts?data_page_id=eq.${DATA_PAGE_ID}&__avandar_draft_account=${USER_ID}&select=${BASE}`);
    const preferred = new Request(`https://example.test/data_pages__drafts?data_page_id=eq.${DATA_PAGE_ID}&__avandar_draft_account=${USER_ID}&select=${ENRICHED}`);
    const requests = reverse ? [preferred, base] : [base, preferred];
    vi.stubGlobal("caches", { has: async () => true, open: async () => ({ keys: async () => requests, match: async (request: Request) => request.url === base.url ? new Response(JSON.stringify({ document: { old: true }, revision: 5 })) : new Response(JSON.stringify(status === 200 ? [] : { code: "denied" }), { status }) }) });
    expect(await createTestClient().client.getLocalDrafts()).toEqual(new Map());
  }
});

it("ignores non-document projections for a page", async () => {
  const request = new Request(`https://example.test/data_pages__drafts?data_page_id=eq.${DATA_PAGE_ID}&__avandar_draft_account=${USER_ID}&select=title,revision`);
  vi.stubGlobal("caches", { has: async () => true, open: async () => ({ keys: async () => [request], match: async () => new Response(JSON.stringify({ document: {}, revision: 5 })) }) });
  expect(await createTestClient().client.getLocalDrafts()).toEqual(new Map());
});

it.each([
  ["expired", new Date(Date.now() - 8 * 24 * 60 * 60 * 1000).toUTCString(), false],
  ["recent", new Date(Date.now() - 6 * 24 * 60 * 60 * 1000).toUTCString(), true],
  ["missing", undefined, true],
  ["invalid", "invalid", true],
])("matches the draft cache freshness rule for a %s Date", async (_label, date, available) => {
  const request = new Request(`https://example.test/data_pages__drafts?data_page_id=eq.${DATA_PAGE_ID}&__avandar_draft_account=${USER_ID}&select=${ENRICHED}`);
  vi.stubGlobal("caches", { has: async () => true, open: async () => ({ keys: async () => [request], match: async () => new Response(JSON.stringify({ document: { local: true }, revision: 1 }), { headers: date ? { Date: date } : {} }) }) });
  expect(await createTestClient().client.getLocalDrafts()).toEqual(available ? new Map([[DATA_PAGE_ID, { local: true }]]) : new Map());
});

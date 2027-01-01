import "fake-indexeddb/auto";
import { get } from "idb-keyval";
import { afterEach, describe, expect, it, vi } from "vitest";
import { OfflineDraftRevisions } from "../../OfflineDraftRevisions/OfflineDraftRevisions";
import { createTestClient, DATA_PAGE_ID, USER_ID } from "./DataPageDraftClientTestFixtures";
import type { DataPage } from "$/models/DataPage/DataPage";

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

  it("lists only cached copies at or above the latest confirmed save", async () => {
    const dataPageId = "34000000-0000-4000-8000-000000000012" as DataPage.Id;
    const saved = { dataPageId, accountId: USER_ID };
    await Promise.all([
      OfflineDraftRevisions.record({ ...saved, revision: 3 }),
      OfflineDraftRevisions.record({ ...saved, revision: 2 }),
    ]);
    expect(await get(`avandar:data-page-saved-revision:${USER_ID}:${dataPageId}`)).toBe(3);
    const key = new URL("https://example.test/rest/v1/data_pages__drafts");
    key.searchParams.set("data_page_id", `eq.${dataPageId}`);
    key.searchParams.set("__avandar_draft_account", USER_ID);
    key.searchParams.set("select", ENRICHED);
    const cache = {
      keys: async () => [new Request(key)],
      match: vi.fn().mockImplementation((request: Request) => {
        return request.url === key.href
          ? new Response(JSON.stringify({ document: { revision: 2 }, revision: 2 }))
          : undefined;
      }),
    };
    vi.stubGlobal("caches", { has: async () => true, open: async () => cache });
    const { client } = createTestClient();
    expect(await client.getLocalDrafts()).toEqual(new Map());
    cache.match.mockResolvedValueOnce(
      new Response(JSON.stringify({ document: { revision: 3 }, revision: 3 })),
    );
    expect(await client.getLocalDrafts()).toEqual(
      new Map([[dataPageId, { revision: 3 }]]),
    );
  });

  it.each(["write", "read"] as const)("rejects a stale cached draft in a fresh context when the IndexedDB %s fails", async (failure) => {
    const dataPageId = crypto.randomUUID() as DataPage.Id;
    const saved = { dataPageId, accountId: USER_ID };
    const cacheEntries = new Map<string, Map<string, Response>>();
    const draftKey = new URL("https://example.test/rest/v1/data_pages__drafts");
    draftKey.searchParams.set("data_page_id", `eq.${dataPageId}`);
    draftKey.searchParams.set("__avandar_draft_account", USER_ID);
    draftKey.searchParams.set("select", ENRICHED);
    const draft = (revision: number) => {
      return new Response(JSON.stringify({ document: { revision }, revision }));
    };
    const draftEntries = new Map([[draftKey.href, draft(1)]]);
    cacheEntries.set("supabase-drafts", draftEntries);
    vi.stubGlobal("caches", {
      has: async (name: string) => cacheEntries.has(name),
      open: async (name: string) => {
        const entries = cacheEntries.get(name) ?? new Map<string, Response>();
        cacheEntries.set(name, entries);
        return {
          put: async (url: string | URL, response: Response) => {
            entries.set(String(url), response);
          },
          keys: async (url?: string | URL) => {
            return Array.from(entries.keys(), (key) => new Request(key)).filter(
              (key) => url === undefined || key.url.split("?")[0] === String(url),
            );
          },
          match: async (request: Request) => entries.get(request.url)?.clone(),
          delete: async (request: Request) => entries.delete(request.url),
        };
      },
    });
    const write = failure === "write"
      ? vi.spyOn(IDBObjectStore.prototype, "put").mockImplementation(() => {
          throw new DOMException("IndexedDB write blocked", "QuotaExceededError");
        })
      : undefined;
    try {
      await OfflineDraftRevisions.record({ ...saved, revision: 3 });
      await OfflineDraftRevisions.record({ ...saved, revision: 2 });
    } finally {
      write?.mockRestore();
    }
    if (failure === "read") {
      expect(await get(`avandar:data-page-saved-revision:${USER_ID}:${dataPageId}`)).toBe(3);
    }
    vi.resetModules();
    const fresh = await import("./DataPageDraftClientTestFixtures");
    const { client } = fresh.createTestClient();
    const readFromStore = IDBObjectStore.prototype.get;
    const read = failure === "read"
      ? vi.spyOn(IDBObjectStore.prototype, "get").mockImplementation(
          function (this: IDBObjectStore, key) {
            const request = readFromStore.call(this, key);
            this.transaction.abort();
            return request;
          },
        )
      : undefined;
    try {
      expect(draftEntries.has(draftKey.href)).toBe(true);
      expect(await client.getLocalDrafts()).toEqual(new Map());
      draftEntries.set(draftKey.href, draft(2));
      expect(await client.getLocalDrafts()).toEqual(new Map());
      draftEntries.set(draftKey.href, draft(3));
      expect(await client.getLocalDrafts()).toEqual(
        new Map([[dataPageId, { revision: 3 }]]),
      );
    } finally {
      read?.mockRestore();
    }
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

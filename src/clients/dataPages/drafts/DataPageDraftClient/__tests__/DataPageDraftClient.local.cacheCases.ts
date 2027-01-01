import "fake-indexeddb/auto";
import { expect, it, vi } from "vitest";
import {
  createTestClient,
  DATA_PAGE_ID,
  USER_ID,
} from "./DataPageDraftClientTestFixtures";

const BASE = "data_page_id,document,revision,updated_at,updated_by";

const ENRICHED = `${BASE},data_pages(page_type)`;
const EXISTS_URL = `https://example.test/data_pages__drafts?data_page_id=eq.${DATA_PAGE_ID}&__avandar_draft_account=${USER_ID}&select=data_page_id`;

function _makeExistenceResponse(): Response {
  return new Response(JSON.stringify([{ data_page_id: DATA_PAGE_ID }]));
}

it.each([false, true])(
  "chooses the newest revision regardless of entry order (%s)",
  async (reverse) => {
    const entries = [1, 2].map((revision) => {
      return {
        request: new Request(
          `https://example.test/data_pages__drafts?data_page_id=eq.${DATA_PAGE_ID}&__avandar_draft_account=${USER_ID}&select=${revision === 1 ? BASE : ENRICHED}`,
        ),
        revision,
      };
    });
    if (reverse) {
      entries.reverse();
    }
    vi.stubGlobal("caches", {
      has: async () => {
        return true;
      },
      open: async () => {
        return {
          keys: async () => {
            return [
              ...entries.map(({ request }) => {
                return request;
              }),
              new Request(EXISTS_URL),
            ];
          },
          match: async (request: Request) => {
            if (request.url === EXISTS_URL) {
              return _makeExistenceResponse();
            }
            return new Response(
              JSON.stringify([
                {
                  document: {
                    revision: entries.find((entry) => {
                      return entry.request.url === request.url;
                    })?.revision,
                  },
                  revision: entries.find((entry) => {
                    return entry.request.url === request.url;
                  })?.revision,
                },
              ]),
            );
          },
        };
      },
    });
    expect(await createTestClient().client.getLocalDrafts()).toEqual(
      new Map([[DATA_PAGE_ID, { revision: 2 }]]),
    );
  },
);

it("skips malformed JSON, HTTP refusals and an absent session", async () => {
  const requests = ["broken", "401", "403", "404"].map((id) => {
    return new Request(
      `https://example.test/data_pages__drafts?data_page_id=eq.${id}&__avandar_draft_account=${USER_ID}&select=${ENRICHED}`,
    );
  });
  vi.stubGlobal("caches", {
    has: async () => {
      return true;
    },
    open: async () => {
      return {
        keys: async () => {
          return requests;
        },
        match: async (request: Request) => {
          const id = new URL(request.url).searchParams
            .get("data_page_id")
            ?.slice(3);
          return id === "broken"
            ? new Response("not json")
            : new Response(JSON.stringify({ document: {}, revision: 99 }), {
                status: Number(id),
              });
        },
      };
    },
  });
  expect(await createTestClient().client.getLocalDrafts()).toEqual(new Map());
  const { client, getSession } = createTestClient();
  getSession.mockResolvedValueOnce({
    data: { session: null },
    error: null,
  } as never);
  expect(await client.getLocalDrafts()).toEqual(new Map());
});

it.each([401, 403, 404, 200])(
  "only counts an available preferred draft response (%s)",
  async (status) => {
    for (const reverse of [false, true]) {
      const base = new Request(
        `https://example.test/data_pages__drafts?data_page_id=eq.${DATA_PAGE_ID}&__avandar_draft_account=${USER_ID}&select=${BASE}`,
      );
      const preferred = new Request(
        `https://example.test/data_pages__drafts?data_page_id=eq.${DATA_PAGE_ID}&__avandar_draft_account=${USER_ID}&select=${ENRICHED}`,
      );
      const exists = new Request(EXISTS_URL);
      const requests = reverse
        ? [preferred, base, exists]
        : [exists, base, preferred];
      vi.stubGlobal("caches", {
        has: async () => {
          return true;
        },
        open: async () => {
          return {
            keys: async () => {
              return requests;
            },
            match: async (request: Request) => {
              if (request.url === EXISTS_URL) {
                return _makeExistenceResponse();
              }
              return request.url === base.url
                ? new Response(
                    JSON.stringify({ document: { old: true }, revision: 5 }),
                  )
                : new Response(
                    JSON.stringify(status === 200 ? [] : { code: "denied" }),
                    { status },
                  );
            },
          };
        },
      });
      expect(await createTestClient().client.getLocalDrafts()).toEqual(
        new Map(),
      );
    }
  },
);

it("ignores non-document projections for a page", async () => {
  const request = new Request(
    `https://example.test/data_pages__drafts?data_page_id=eq.${DATA_PAGE_ID}&__avandar_draft_account=${USER_ID}&select=title,revision`,
  );
  vi.stubGlobal("caches", {
    has: async () => {
      return true;
    },
    open: async () => {
      return {
        keys: async () => {
          return [request];
        },
        match: async () => {
          return new Response(JSON.stringify({ document: {}, revision: 5 }));
        },
      };
    },
  });
  expect(await createTestClient().client.getLocalDrafts()).toEqual(new Map());
});

it.each([
  [
    "expired",
    new Date(Date.now() - 8 * 24 * 60 * 60 * 1000).toUTCString(),
    false,
  ],
  [
    "recent",
    new Date(Date.now() - 6 * 24 * 60 * 60 * 1000).toUTCString(),
    true,
  ],
  ["missing", undefined, true],
  ["invalid", "invalid", true],
])(
  "matches the draft cache freshness rule for a %s Date",
  async (_label, date, available) => {
    const request = new Request(
      `https://example.test/data_pages__drafts?data_page_id=eq.${DATA_PAGE_ID}&__avandar_draft_account=${USER_ID}&select=${ENRICHED}`,
    );
    vi.stubGlobal("caches", {
      has: async () => {
        return true;
      },
      open: async () => {
        return {
          keys: async () => {
            return [request, new Request(EXISTS_URL)];
          },
          match: async (entry: Request) => {
            if (entry.url === EXISTS_URL) {
              return _makeExistenceResponse();
            }
            return new Response(
              JSON.stringify({ document: { local: true }, revision: 1 }),
              { headers: date ? { Date: date } : {} },
            );
          },
        };
      },
    });
    expect(await createTestClient().client.getLocalDrafts()).toEqual(
      available ? new Map([[DATA_PAGE_ID, { local: true }]]) : new Map(),
    );
  },
);

it.each([
  { label: "a copy-only cache", exists: undefined },
  { label: "an empty existence response", exists: [] },
  { label: "another page's row", exists: [{ data_page_id: "other" }] },
  {
    label: "another account's existence response",
    exists: [{ data_page_id: DATA_PAGE_ID }],
    account: "another-account",
  },
  {
    label: "an expired existence response",
    exists: [{ data_page_id: DATA_PAGE_ID }],
    date: new Date(Date.now() - 8 * 24 * 60 * 60 * 1000).toUTCString(),
  },
  {
    label: "a refused existence response",
    exists: [{ data_page_id: DATA_PAGE_ID }],
    status: 403,
  },
])(
  "does not list a draft as available offline with $label",
  async ({ exists, account, date, status }) => {
    const documentKey = new URL(EXISTS_URL);
    documentKey.searchParams.set("select", ENRICHED);
    const existenceKey = new URL(EXISTS_URL);
    if (account) {
      existenceKey.searchParams.set("__avandar_draft_account", account);
    }
    const entries = new Map([
      [
        documentKey.href,
        new Response(JSON.stringify({ document: {}, revision: 1 })),
      ],
    ]);
    if (exists !== undefined) {
      entries.set(
        existenceKey.href,
        new Response(JSON.stringify(exists), {
          status,
          headers: date ? { Date: date } : {},
        }),
      );
    }
    vi.stubGlobal("caches", {
      has: async () => {
        return true;
      },
      open: async () => {
        return {
          keys: async () => {
            return Array.from(entries.keys(), (key) => {
              return new Request(key);
            });
          },
          match: async (entry: Request) => {
            return entries.get(entry.url);
          },
        };
      },
    });
    expect(await createTestClient().client.getLocalDrafts()).toEqual(new Map());
  },
);

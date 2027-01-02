/**
 * Checks the draft preview's uncached authorization against the opening
 * account.
 */
import { expect, it, vi } from "vitest";
import {
  DATA_PAGE_ID,
  USER_ID,
  createTestClient,
  makeSession,
} from "./DataPageDraftClientTestFixtures";
import type { User } from "$/models/User/User";

const PROOF = {
  target: "draft",
  dataPageId: DATA_PAGE_ID,
  expectedAccountId: USER_ID as User.Id,
  version: { revision: 4, updatedAt: "2026-12-30T00:00:00+00:00" },
} as const;

it("requests live RLS for the exact draft version using the opening token", async () => {
  const fetch = vi
    .fn<typeof globalThis.fetch>()
    .mockResolvedValue(
      new Response(null, { headers: { "content-range": "0-0/1" } }),
    );
  const { client } = createTestClient({ fetch });

  await expect(client.hasLivePreviewRow(PROOF)).resolves.toBe(true);

  const [input, init] = fetch.mock.calls[0]!;
  const url = new URL(String(input));
  expect(url.pathname).toBe("/rest/v1/data_pages__drafts");
  expect(Object.fromEntries(url.searchParams)).toEqual({
    select: "data_page_id",
    data_page_id: `eq.${DATA_PAGE_ID}`,
    revision: "eq.4",
    updated_at: `eq.${PROOF.version.updatedAt}`,
  });
  expect(init).toMatchObject({
    method: "HEAD",
    cache: "no-store",
    headers: {
      apikey: "test-api-key",
      authorization: "Bearer test-token",
      prefer: "count=exact",
    },
  });
});

it("distinguishes an empty live result from an unavailable authorization check", async () => {
  const fetch = vi
    .fn<typeof globalThis.fetch>()
    .mockResolvedValueOnce(
      new Response(null, { headers: { "content-range": "*/0" } }),
    )
    .mockResolvedValueOnce(new Response(null, { status: 503 }));
  const { client } = createTestClient({ fetch });

  await expect(client.hasLivePreviewRow(PROOF)).resolves.toBe(false);
  await expect(client.hasLivePreviewRow(PROOF)).rejects.toThrow();
});

it("discards an in-flight proof after an account sign-out and sign-in", async () => {
  const reply = Promise.withResolvers<Response>();
  const fetch = vi.fn<typeof globalThis.fetch>().mockReturnValue(reply.promise);
  const { authChanged, client } = createTestClient({ fetch });
  const pending = client.hasLivePreviewRow(PROOF);
  await vi.waitFor(() => {
    expect(fetch).toHaveBeenCalledOnce();
  });

  authChanged("SIGNED_OUT", null);
  authChanged("SIGNED_IN", makeSession());
  reply.resolve(new Response(null, { headers: { "content-range": "0-0/1" } }));

  await expect(pending).rejects.toThrow(
    "The account changed during the draft request",
  );
});

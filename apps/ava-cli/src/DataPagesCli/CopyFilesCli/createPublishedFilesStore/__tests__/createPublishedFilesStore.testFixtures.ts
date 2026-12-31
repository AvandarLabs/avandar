import { createPublishedFilesStore } from "@ava-cli/DataPagesCli/CopyFilesCli/createPublishedFilesStore/createPublishedFilesStore";
import { vi } from "vitest";
import type { PublishedFilesStore } from "@ava-cli/DataPagesCli/CopyFilesCli/runCopyFiles/runCopyFiles";

/** Recorded HTTP call made by `createPublishedFilesStore`. */
export type StoreCall = {
  method: string;
  url: URL;
  body: Record<string, unknown>;
};

/** Minimal published page row returned by the Data API. */
export const PAGE_ROW = {
  /** Page identifier. */
  id: "page-1",
  /** Page visibility level. */
  visibility: "public",
  /** Current snapshot revision. */
  snapshot_revision: "r1",
  /** Active snapshot transition kind, if any. */
  snapshot_transition_kind: null,
  /** Serialized page configuration. */
  config: {},
};

/** A store whose Supabase project answers every request with `answer`. */
export function setUpStore(
  answer: (call: StoreCall) => Response | Promise<Response>,
): { calls: StoreCall[]; store: PublishedFilesStore } {
  const calls: StoreCall[] = [];
  vi.stubGlobal(
    "fetch",
    async (input: string | URL, init: RequestInit = {}) => {
      const call: StoreCall = {
        method: init.method ?? "GET",
        url: new URL(String(input)),
        body: typeof init.body === "string" ? JSON.parse(init.body) : {},
      };
      calls.push(call);
      return await answer(call);
    },
  );
  return {
    calls,
    store: createPublishedFilesStore({
      apiUrl: "http://localhost:1",
      adminKey: "admin-key",
      visitorKey: "visitor-key",
    }),
  };
}

/** Builds a JSON HTTP response for mock fetch handlers. */
export function jsonResponse(
  options: Readonly<{ body: unknown; status?: number }>,
): Response {
  const { body, status = 200 } = options;
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

/** An answer that starts to arrive and then breaks off. */
export function brokenOffResponse(): Response {
  return new Response(
    new ReadableStream({
      start: (controller) => {
        controller.error(new Error("connection lost"));
      },
    }),
  );
}

/** What the Data API answers, with one reply per table. */
export function databaseResponder(
  tables: Readonly<
    Record<string, { rows: unknown[]; count?: number } | Response>
  >,
): (call: StoreCall) => Response {
  return ({ method, url }: StoreCall): Response => {
    const reply = tables[url.pathname.split("/").at(-1) ?? ""];
    if (reply === undefined) {
      return jsonResponse({ body: {}, status: 400 });
    }
    if (reply instanceof Response) {
      return reply.clone();
    }
    return method === "HEAD"
      ? new Response(null, {
          headers: {
            "content-range": `*/${reply.count ?? reply.rows.length}`,
          },
        })
      : jsonResponse({ body: reply.rows });
  };
}

/** PostgREST 404 response for a table that does not exist. */
export function unknownTableResponse(): Response {
  return jsonResponse({
    body: { code: "PGRST205", message: "Could not find the table" },
    status: 404,
  });
}

/** The Storage API's answer when a rule keeps a file from a visitor. */
export function refusalResponse(): Response {
  return jsonResponse({
    body: {
      statusCode: "404",
      error: "not_found",
      message: "Object not found",
      code: "NoSuchKey",
    },
    status: 400,
  });
}

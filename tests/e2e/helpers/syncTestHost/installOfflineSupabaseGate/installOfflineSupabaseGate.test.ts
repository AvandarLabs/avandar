/** Covers which requests of an offline page the gate reports as escaped. */
import { describe, expect, it, vi } from "vitest";
import { installOfflineSupabaseGate } from "./installOfflineSupabaseGate";
import type {
  OfflineGateRouteLike,
  OfflineSupabaseGate,
} from "../syncTestHost.types";

const SUPABASE_ORIGIN = "http://127.0.0.1:54321";
const SAVE_PATH = "/rest/v1/rpc/sync_apply";

type SentRequest = Readonly<{
  method: string;
  path: string;
  body?: unknown;
}>;

/** Blocks a page, lets it send one request, and returns what was seen. */
async function _sendWhileBlocked(request: SentRequest): Promise<{
  gate: OfflineSupabaseGate;
  abort: OfflineGateRouteLike["abort"];
}> {
  const handlers: Array<(route: OfflineGateRouteLike) => Promise<void>> = [];
  const gate = await installOfflineSupabaseGate({
    supabaseOrigin: SUPABASE_ORIGIN,
    context: {
      route: async (_url, handler) => {
        handlers.push(handler);
      },
    },
  });
  gate.block();
  const abort = vi.fn(async () => {});
  await handlers[0]?.({
    request: () => {
      return {
        method: () => {
          return request.method;
        },
        url: () => {
          return `${SUPABASE_ORIGIN}${request.path}`;
        },
        postData: () => {
          return request.body === undefined
            ? null
            : JSON.stringify(request.body);
        },
      };
    },
    fetch: () => {
      return Promise.reject(new Error("The request reached Supabase"));
    },
    fulfill: async () => {},
    abort,
  });
  return { gate, abort };
}

function _makeSaveBody(tables: readonly string[]): unknown {
  return {
    p_request: {
      contract: 1,
      changes: tables.map((table) => {
        return { table, key: "1", kind: "update" };
      }),
    },
  };
}

describe("installOfflineSupabaseGate", () => {
  it.each([
    { what: "a comment", tables: ["comments"] },
    { what: "a reaction", tables: ["comment_reactions"] },
    {
      what: "a comment with another record",
      tables: ["individuals", "comments"],
    },
  ])("reports a save of $what as an escaped comment", async ({ tables }) => {
    const { gate, abort } = await _sendWhileBlocked({
      method: "POST",
      path: SAVE_PATH,
      body: _makeSaveBody(tables),
    });

    expect(gate.escapedComments).toEqual([`POST ${SAVE_PATH}`]);
    expect(abort).toHaveBeenCalledTimes(1);
  });

  it.each([
    { what: "a save of another table", body: _makeSaveBody(["dashboards"]) },
    { what: "a save without a body", body: undefined },
  ])("blocks $what and does not report it", async ({ body }) => {
    const { gate, abort } = await _sendWhileBlocked({
      method: "POST",
      path: SAVE_PATH,
      body,
    });

    expect(gate.escapedComments).toEqual([]);
    expect(gate.escapedActivity).toEqual([]);
    expect(abort).toHaveBeenCalledTimes(1);
  });

  it("reports a read of comments as an escaped comment", async () => {
    const { gate } = await _sendWhileBlocked({
      method: "GET",
      path: "/rest/v1/comments?select=*",
    });

    expect(gate.escapedComments).toEqual(["GET /rest/v1/comments"]);
  });
});

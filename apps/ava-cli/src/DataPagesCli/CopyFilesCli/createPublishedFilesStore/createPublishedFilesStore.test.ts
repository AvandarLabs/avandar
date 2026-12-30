import { createPublishedFilesStore } from "@ava-cli/DataPagesCli/CopyFilesCli/createPublishedFilesStore/createPublishedFilesStore";
import { afterEach, describe, expect, it, vi } from "vitest";

const ROW = {
  id: "page-1",
  visibility: "public",
  snapshot_revision: "r1",
  snapshot_transition_kind: null,
  config: {},
};

/** Answers for the database: one reply per table name. */
function _setUp(
  replies: Readonly<Record<string, { status: number; body: unknown }>>,
) {
  vi.stubGlobal("fetch", async (input: string | URL) => {
    const table = new URL(String(input)).pathname.split("/").at(-1) ?? "";
    const reply = replies[table] ?? { status: 500, body: {} };
    return new Response(JSON.stringify(reply.body), {
      status: reply.status,
      headers: { "content-type": "application/json" },
    });
  });
  return createPublishedFilesStore({
    apiUrl: "http://localhost:1",
    adminKey: "admin-key",
    visitorKey: "visitor-key",
  });
}

const UNKNOWN_TABLE = {
  status: 404,
  body: { code: "PGRST205", message: "Could not find the table" },
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("createPublishedFilesStore, which table holds the pages", () => {
  it("reads data_pages once the database uses the new names", async () => {
    const store = _setUp({ data_pages: { status: 200, body: [ROW] } });

    await expect(store.readPages()).resolves.toMatchObject({
      openFolder: "data-pages",
      pages: [{ id: "page-1", snapshotRevision: "r1" }],
    });
  });

  it("reads dashboards while data_pages does not exist", async () => {
    const store = _setUp({
      data_pages: UNKNOWN_TABLE,
      dashboards: { status: 200, body: [ROW] },
    });

    await expect(store.readPages()).resolves.toMatchObject({
      openFolder: "dashboards",
      pages: [{ id: "page-1" }],
    });
  });

  it("says why when the database does not answer the question", async () => {
    const store = _setUp({
      data_pages: {
        status: 403,
        body: { code: "42501", message: "permission denied" },
      },
    });

    await expect(store.readPages()).rejects.toThrow(
      "Could not read the published pages: permission denied",
    );
  });
});

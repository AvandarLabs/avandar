import { createPublishedFilesStore } from "@ava-cli/DataPagesCli/CopyFilesCli/createPublishedFilesStore/createPublishedFilesStore";
import { afterEach, describe, expect, it, vi } from "vitest";

type Call = Readonly<{
  method: string;
  url: URL;
  body: Record<string, unknown>;
}>;

const ROW = {
  id: "page-1",
  visibility: "public",
  snapshot_revision: "r1",
  snapshot_transition_kind: null,
  config: {},
};

/** A store whose Supabase project answers every request with `answer`. */
function _setUp(answer: (call: Call) => Response | Promise<Response>) {
  const calls: Call[] = [];
  vi.stubGlobal(
    "fetch",
    async (input: string | URL, init: RequestInit = {}) => {
      const call: Call = {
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

function _json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

/** An answer that starts to arrive and then breaks off. */
function _brokenOff(): Response {
  return new Response(
    new ReadableStream({
      start: (controller) => {
        controller.error(new Error("connection lost"));
      },
    }),
  );
}

/** What the Data API answers, with one reply per table. */
function _database(
  tables: Readonly<
    Record<string, { rows: unknown[]; count?: number } | Response>
  >,
) {
  return ({ method, url }: Call): Response => {
    const reply = tables[url.pathname.split("/").at(-1) ?? ""];
    if (reply === undefined) {
      return _json({}, 400);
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
      : _json(reply.rows);
  };
}

function _unknownTable(): Response {
  return _json(
    { code: "PGRST205", message: "Could not find the table" },
    404,
  );
}

/** The Storage API's answer when a rule keeps a file from a visitor. */
function _refusal(): Response {
  return _json(
    {
      statusCode: "404",
      error: "not_found",
      message: "Object not found",
      code: "NoSuchKey",
    },
    400,
  );
}

const FILE = {
  bucket: "published",
  folder: "data-pages",
  path: "page-1/revisions/r1/datasets/x.parquet",
} as const;
const FILE_NAME = `published/data-pages/${FILE.path}`;

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("createPublishedFilesStore, the pages", () => {
  it("reads data_pages once the database uses the new names", async () => {
    const { store } = _setUp(_database({ data_pages: { rows: [ROW] } }));

    await expect(store.readPages()).resolves.toMatchObject({
      openFolder: "data-pages",
      pages: [{ id: "page-1", snapshotRevision: "r1" }],
    });
  });

  it("reads dashboards while data_pages does not exist", async () => {
    const { store } = _setUp(
      _database({
        data_pages: _unknownTable(),
        dashboards: { rows: [ROW] },
      }),
    );

    await expect(store.readPages()).resolves.toMatchObject({
      openFolder: "dashboards",
      pages: [{ id: "page-1" }],
    });
  });

  it("says why when the database does not answer the question", async () => {
    const { store } = _setUp(
      _database({
        data_pages: _json(
          { code: "42501", message: "permission denied" },
          403,
        ),
      }),
    );

    await expect(store.readPages()).rejects.toThrow(
      "Could not read the published pages: permission denied",
    );
  });

  it("names the pages when reading them fails", async () => {
    const { store } = _setUp(({ method, url }) => {
      return method === "GET" && url.searchParams.get("limit") === "1"
        ? _json([ROW])
        : _json({ code: "XX000", message: "connection lost" }, 500);
    });

    await expect(store.readPages()).rejects.toThrow(
      "Could not read the published pages: ",
    );
  });

  it("stops when it read fewer pages than the database counts", async () => {
    const { store } = _setUp(
      _database({ data_pages: { rows: [ROW], count: 2 } }),
    );

    await expect(store.readPages()).rejects.toThrow(
      "Could not read every published page: read 1 of 2.",
    );
  });
});

describe("createPublishedFilesStore, opening a file as a visitor", () => {
  it("answers yes when the file arrives", async () => {
    const { store } = _setUp(() => {
      return new Response("x", { status: 206 });
    });

    await expect(store.canVisitorOpen(FILE)).resolves.toBe(true);
  });

  it("answers no when the storage rules refuse it", async () => {
    const { store } = _setUp(_refusal);

    await expect(store.canVisitorOpen(FILE)).resolves.toBe(false);
  });

  it.each([
    ["a network failure", undefined],
    ["too many requests", _json({ message: "Too many requests" }, 429)],
    ["a server error", _json({ message: "Internal error" }, 500)],
    [
      "a wrong key",
      _json(
        {
          statusCode: "404",
          message: "Bucket not found",
          code: "NoSuchBucket",
        },
        400,
      ),
    ],
  ])("fails, naming the file, for %s", async (_name, reply) => {
    const { store } = _setUp(() => {
      if (reply === undefined) {
        throw new TypeError("fetch failed");
      }
      return reply.clone();
    });

    await expect(store.canVisitorOpen(FILE)).rejects.toThrow(
      `Could not check ${FILE_NAME} as a visitor: `,
    );
  });

  it("fails, naming the file, for an answer that breaks off", async () => {
    const { store } = _setUp(_brokenOff);

    await expect(store.canVisitorOpen(FILE)).rejects.toThrow(
      `Could not check ${FILE_NAME} as a visitor: connection lost`,
    );
  });

  it("asks past any cache, with another nonce every time", async () => {
    const { calls, store } = _setUp(_refusal);

    await store.canVisitorOpen(FILE);
    await store.canVisitorOpen(FILE);

    const nonces = calls.map((call) => {
      return call.url.searchParams.get("cacheNonce");
    });
    expect(nonces.every(Boolean)).toBe(true);
    expect(new Set(nonces).size).toBe(2);
  });
});

describe("createPublishedFilesStore, files", () => {
  it("compares content that it reads past any cache", async () => {
    const { calls, store } = _setUp(() => {
      return new Response("x");
    });

    await store.readHash(FILE);

    expect(calls[0]?.url.searchParams.get("cacheNonce")).toBeTruthy();
  });

  it("names the file it could not download", async () => {
    const { store } = _setUp(_refusal);

    await expect(store.readHash(FILE)).rejects.toThrow(
      `Could not download ${FILE_NAME} to compare it: Object not found`,
    );
  });

  it("names the file whose content stops arriving", async () => {
    const { store } = _setUp(_brokenOff);

    await expect(store.readHash(FILE)).rejects.toThrow(
      `Could not download ${FILE_NAME} to compare it: connection lost`,
    );
  });

  it("names both places of a copy that fails", async () => {
    const { store } = _setUp(() => {
      return _json({ message: "Internal error" }, 500);
    });

    await expect(
      store.copyFile({ bucket: "published", from: "a/x", to: "b/x" }),
    ).rejects.toThrow(
      "Could not copy published/a/x to published/b/x: Internal error",
    );
  });

  it("names the folder it could not list", async () => {
    const { store } = _setUp(() => {
      return _json({ message: "Internal error" }, 500);
    });

    await expect(
      store.listFiles({ bucket: "published", folder: "dashboards" }),
    ).rejects.toThrow("Could not list published/dashboards/: Internal error");
  });

  it("lists more than one batch of files", async () => {
    const names = Array.from({ length: 1005 }, (_value, index) => {
      return `file-${index}`;
    });
    const { store } = _setUp(({ body }) => {
      const offset = Number(body["offset"]);
      return _json(
        names.slice(offset, offset + Number(body["limit"])).map((name) => {
          return { id: name, name, metadata: { size: 1, eTag: name } };
        }),
      );
    });

    const files = await store.listFiles({
      bucket: "published",
      folder: "dashboards",
    });

    expect(files).toHaveLength(1005);
    expect(files.at(-1)).toEqual({
      path: "file-1004",
      size: 1,
      eTag: "file-1004",
    });
  });

  it("lists folders inside folders, a few at a time", async () => {
    let numRunning = 0;
    let maxRunning = 0;
    const { store } = _setUp(async ({ body }) => {
      numRunning += 1;
      maxRunning = Math.max(maxRunning, numRunning);
      await new Promise((resolve) => {
        setTimeout(resolve, 1);
      });
      numRunning -= 1;
      const prefix = String(body["prefix"]);
      const depth = prefix.split("/").length;
      // 30 pages, each with one folder, each with one file
      if (depth === 1) {
        return _json(
          Array.from({ length: 30 }, (_value, index) => {
            return { id: null, name: `page-${index}` };
          }),
        );
      }
      return _json(
        depth === 2
          ? [{ id: null, name: "datasets" }]
          : [{ id: prefix, name: "x", metadata: { size: 1, eTag: "e" } }],
      );
    });

    const files = await store.listFiles({
      bucket: "published",
      folder: "dashboards",
    });

    expect(files).toHaveLength(30);
    expect(files[0]?.path).toBe("page-0/datasets/x");
    expect(maxRunning).toBe(8);
  });

  const PATHS = Array.from({ length: 2500 }, (_value, index) => {
    return `dashboards/file-${index}`;
  });

  it("deletes in groups and returns what storage removed", async () => {
    const { calls, store } = _setUp(({ body }) => {
      const prefixes = body["prefixes"] as string[];
      // Storage leaves out what it did not remove
      return _json(
        prefixes
          .filter((name) => {
            return name !== "dashboards/file-7";
          })
          .map((name) => {
            return { name };
          }),
      );
    });

    const result = await store.deleteFiles({
      bucket: "published",
      paths: PATHS,
    });

    expect(
      calls.map((call) => {
        return (call.body["prefixes"] as string[]).length;
      }),
    ).toEqual([1000, 1000, 500]);
    expect(result.removedPaths).toHaveLength(2499);
    expect(result.failure).toBeUndefined();
  });

  it("stops at a group that fails, and keeps what was removed", async () => {
    let numCalls = 0;
    const { calls, store } = _setUp(({ body }) => {
      numCalls += 1;
      return numCalls === 2
        ? _json({ message: "Internal error" }, 500)
        : _json(
            (body["prefixes"] as string[]).map((name) => {
              return { name };
            }),
          );
    });

    const result = await store.deleteFiles({
      bucket: "published",
      paths: PATHS,
    });

    expect(calls).toHaveLength(2);
    expect(result.removedPaths).toHaveLength(1000);
    expect(result.failure).toBe(
      "Could not delete 1000 files from published, starting at " +
        "dashboards/file-1000: Internal error",
    );
  });
});

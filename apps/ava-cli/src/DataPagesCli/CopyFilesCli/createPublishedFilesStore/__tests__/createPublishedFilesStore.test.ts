import {
  brokenOffResponse,
  databaseResponder,
  jsonResponse,
  PAGE_ROW,
  refusalResponse,
  setUpStore,
  unknownTableResponse,
} from "@ava-cli/DataPagesCli/CopyFilesCli/createPublishedFilesStore/__tests__/createPublishedFilesStore.testFixtures";
import { afterEach, describe, expect, it, vi } from "vitest";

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
    const { store } = setUpStore(
      databaseResponder({ data_pages: { rows: [PAGE_ROW] } }),
    );

    await expect(store.readPages()).resolves.toMatchObject({
      openFolder: "data-pages",
      pages: [{ id: "page-1", snapshotRevision: "r1" }],
    });
  });

  it("reads dashboards while data_pages does not exist", async () => {
    const { store } = setUpStore(
      databaseResponder({
        data_pages: unknownTableResponse(),
        dashboards: { rows: [PAGE_ROW] },
      }),
    );

    await expect(store.readPages()).resolves.toMatchObject({
      openFolder: "dashboards",
      pages: [{ id: "page-1" }],
    });
  });

  it("says why when the database does not answer the question", async () => {
    const { store } = setUpStore(
      databaseResponder({
        data_pages: jsonResponse({
          body: { code: "42501", message: "permission denied" },
          status: 403,
        }),
      }),
    );

    await expect(store.readPages()).rejects.toThrow(
      "Could not read the published pages: permission denied",
    );
  });

  it("names the pages when reading them fails", async () => {
    const { store } = setUpStore(({ method, url }) => {
      return method === "GET" && url.searchParams.get("limit") === "1"
        ? jsonResponse({ body: [PAGE_ROW] })
        : jsonResponse({
            body: { code: "XX000", message: "connection lost" },
            status: 500,
          });
    });

    await expect(store.readPages()).rejects.toThrow(
      "Could not read the published pages: ",
    );
  });

  it("stops when it read fewer pages than the database counts", async () => {
    const { store } = setUpStore(
      databaseResponder({ data_pages: { rows: [PAGE_ROW], count: 2 } }),
    );

    await expect(store.readPages()).rejects.toThrow(
      "Could not read every published page: read 1 of 2.",
    );
  });
});

describe("createPublishedFilesStore, opening a file as a visitor", () => {
  it("answers yes when the file arrives", async () => {
    const { store } = setUpStore(() => {
      return new Response("x", { status: 206 });
    });

    await expect(store.canVisitorOpen(FILE)).resolves.toBe(true);
  });

  it("answers no when the storage rules refuse it", async () => {
    const { store } = setUpStore(refusalResponse);

    await expect(store.canVisitorOpen(FILE)).resolves.toBe(false);
  });

  it.each([
    ["a network failure", undefined],
    [
      "too many requests",
      jsonResponse({ body: { message: "Too many requests" }, status: 429 }),
    ],
    [
      "a server error",
      jsonResponse({ body: { message: "Internal error" }, status: 500 }),
    ],
    [
      "a wrong key",
      jsonResponse({
        body: {
          statusCode: "404",
          message: "Bucket not found",
          code: "NoSuchBucket",
        },
        status: 400,
      }),
    ],
  ])("fails, naming the file, for %s", async (_name, reply) => {
    const { store } = setUpStore(() => {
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
    const { store } = setUpStore(brokenOffResponse);

    await expect(store.canVisitorOpen(FILE)).rejects.toThrow(
      `Could not check ${FILE_NAME} as a visitor: connection lost`,
    );
  });

  it("asks past any cache, with another nonce every time", async () => {
    const { calls, store } = setUpStore(refusalResponse);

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
  it("passes a cacheNonce when downloading a file to hash", async () => {
    const { calls, store } = setUpStore(() => {
      return new Response("x");
    });

    await store.readHash(FILE);

    expect(calls[0]?.url.searchParams.get("cacheNonce")).toBeTruthy();
  });

  it("names the file it could not download", async () => {
    const { store } = setUpStore(refusalResponse);

    await expect(store.readHash(FILE)).rejects.toThrow(
      `Could not download ${FILE_NAME} to compare it: Object not found`,
    );
  });

  it("names the file whose content stops arriving", async () => {
    const { store } = setUpStore(brokenOffResponse);

    await expect(store.readHash(FILE)).rejects.toThrow(
      `Could not download ${FILE_NAME} to compare it: connection lost`,
    );
  });

  it("names both places of a copy that fails", async () => {
    const { store } = setUpStore(() => {
      return jsonResponse({
        body: { message: "Internal error" },
        status: 500,
      });
    });

    await expect(
      store.copyFile({ bucket: "published", from: "a/x", to: "b/x" }),
    ).rejects.toThrow(
      "Could not copy published/a/x to published/b/x: Internal error",
    );
  });

  it("names the folder it could not list", async () => {
    const { store } = setUpStore(() => {
      return jsonResponse({
        body: { message: "Internal error" },
        status: 500,
      });
    });

    await expect(
      store.listFiles({ bucket: "published", folder: "dashboards" }),
    ).rejects.toThrow("Could not list published/dashboards/: Internal error");
  });

  it("lists more than one batch of files", async () => {
    const names = Array.from({ length: 1005 }, (_value, index) => {
      return `file-${index}`;
    });
    const { store } = setUpStore(({ body }) => {
      const offset = Number(body["offset"]);
      return jsonResponse({
        body: names
          .slice(offset, offset + Number(body["limit"]))
          .map((name) => {
            return { id: name, name, metadata: { size: 1, eTag: name } };
          }),
      });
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
    const { store } = setUpStore(async ({ body }) => {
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
        return jsonResponse({
          body: Array.from({ length: 30 }, (_value, index) => {
            return { id: null, name: `page-${index}` };
          }),
        });
      }
      return jsonResponse({
        body:
          depth === 2
            ? [{ id: null, name: "datasets" }]
            : [{ id: prefix, name: "x", metadata: { size: 1, eTag: "e" } }],
      });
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
    const { calls, store } = setUpStore(({ body }) => {
      const prefixes = body["prefixes"] as string[];
      // Storage leaves out what it did not remove
      return jsonResponse({
        body: prefixes
          .filter((name) => {
            return name !== "dashboards/file-7";
          })
          .map((name) => {
            return { name };
          }),
      });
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
    const { calls, store } = setUpStore(({ body }) => {
      numCalls += 1;
      return numCalls === 2
        ? jsonResponse({ body: { message: "Internal error" }, status: 500 })
        : jsonResponse({
            body: (body["prefixes"] as string[]).map((name) => {
              return { name };
            }),
          });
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

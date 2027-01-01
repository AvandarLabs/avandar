// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { __setIpcBridgeForTests } from "$/platform/ipc/client";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import {
  DATASET_ID,
  FICTION,
  MODELS,
  R0,
  R1,
  R2,
  spyConsole,
  SQL_FIRST,
  SQL_NEXT,
} from "@/clients/datasets/GeocodedAddressClient/__tests__/GeocodedAddressClient.fixtures";
import { isTransientFoundLocationTransportError } from "@/clients/datasets/GeocodedAddressClient/awaitSanitizedFoundLocationWebCall";
import { createGeocodedAddressClient } from "@/clients/datasets/GeocodedAddressClient/GeocodedAddressClient";
import type { AvaSupabaseDBClient } from "$/types/AvaSupabaseDbClient.types";
import type { WebQueryOps } from "@/clients/datasets/GeocodedAddressClient/__tests__/GeocodedAddressClient.fixtures";
import type { SqliteTransport } from "@avandar/clients";

const FAKE_IPC_BRIDGE = { send: vi.fn(), once: vi.fn() };

function _createWebDbBuilder(
  options: Readonly<{
    ops: WebQueryOps;
    queue: unknown[];
    webError?: unknown;
  }>,
) {
  const pushOp = (methodName: string) => {
    return (...args: unknown[]) => {
      options.ops.push([methodName, ...args]);
      return builder;
    };
  };
  const execute = (): Promise<unknown> => {
    if (options.webError !== undefined) {
      return Promise.reject(options.webError);
    }
    return Promise.resolve({ data: options.queue.shift() ?? [] });
  };
  const builder = {
    select: pushOp("select"),
    eq: pushOp("eq"),
    order: pushOp("order"),
    gt: pushOp("gt"),
    limit: pushOp("limit"),
    throwOnError: () => {
      options.ops.push(["throwOnError"]);
      return execute();
    },
    then: <TResult1 = unknown, TResult2 = never>(
      onFulfilled?:
        | ((value: unknown) => TResult1 | PromiseLike<TResult1>)
        | null,
      onRejected?:
        | ((reason: unknown) => TResult2 | PromiseLike<TResult2>)
        | null,
    ): Promise<TResult1 | TResult2> => {
      return execute().then(onFulfilled, onRejected);
    },
  };
  return builder;
}

function _createWebDbDouble(
  options: Readonly<{
    queue: unknown[];
    webQueries: WebQueryOps[];
    webError?: unknown;
  }>,
) {
  const from = vi.fn((table: string) => {
    const ops: WebQueryOps = [["from", table]];
    options.webQueries.push(ops);
    return _createWebDbBuilder({
      ops,
      queue: options.queue,
      webError: options.webError,
    });
  });
  return createPartialDoubleForTest<AvaSupabaseDBClient>({ from });
}

function _createRealPlatformHarness(
  options: Readonly<{
    pages?: readonly unknown[];
    webError?: unknown;
    pageSize?: number;
  }> = {},
) {
  const queue = [...(options.pages ?? [[R0, R1], [R2]])];
  const webQueries: WebQueryOps[] = [];
  const sqliteCalls: Array<{ sql: string; params: unknown[] }> = [];
  const dbClient = _createWebDbDouble({
    queue,
    webQueries,
    webError: options.webError,
  });
  const getDbClient = vi.fn(() => {
    return dbClient;
  });
  const sqliteTransport: SqliteTransport = {
    query: (request) => {
      sqliteCalls.push(request);
      return Promise.resolve({
        rows: (queue.shift() ?? []) as Array<Record<string, unknown>>,
      });
    },
    run: vi.fn(),
  };
  const client = createGeocodedAddressClient({
    getDbClient,
    sqliteTransport,
    pageSize: options.pageSize ?? 2,
  });
  return { client, webQueries, sqliteCalls, getDbClient };
}

describe("GeocodedAddressClient platform readiness", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    __setIpcBridgeForTests(undefined);
    delete document.documentElement.dataset.avaPlatform;
  });

  it("holds desktop reads without calling web until marker then IPC appear", async () => {
    vi.stubGlobal("__electrobunWebviewId", 1);
    const { client, webQueries, sqliteCalls } = _createRealPlatformHarness();
    const onSettled = vi.fn();
    const readPromise = client.getAllByDatasetId({ datasetId: DATASET_ID });
    void readPromise.then(onSettled, onSettled);

    await vi.advanceTimersByTimeAsync(1_000);
    expect(onSettled).not.toHaveBeenCalled();
    expect(webQueries).toHaveLength(0);
    expect(sqliteCalls).toHaveLength(0);

    document.documentElement.dataset.avaPlatform = "desktop";
    await vi.advanceTimersByTimeAsync(1_000);
    expect(onSettled).not.toHaveBeenCalled();
    expect(webQueries).toHaveLength(0);
    expect(sqliteCalls).toHaveLength(0);

    __setIpcBridgeForTests(FAKE_IPC_BRIDGE);
    await vi.advanceTimersByTimeAsync(1_000);
    await expect(readPromise).resolves.toEqual(MODELS.slice(0, 3));
    expect(webQueries).toHaveLength(0);
    expect(sqliteCalls).toEqual([
      { sql: SQL_FIRST, params: [DATASET_ID, 2] },
      { sql: SQL_NEXT, params: [DATASET_ID, R1.id, 2] },
    ]);
  });

  it("holds desktop reads without calling web until IPC then marker appear", async () => {
    vi.stubGlobal("__electrobunWebviewId", 1);
    const { client, webQueries, sqliteCalls } = _createRealPlatformHarness();
    const onSettled = vi.fn();
    const readPromise = client.getAllByDatasetId({ datasetId: DATASET_ID });
    void readPromise.then(onSettled, onSettled);

    __setIpcBridgeForTests(FAKE_IPC_BRIDGE);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(onSettled).not.toHaveBeenCalled();
    expect(webQueries).toHaveLength(0);
    expect(sqliteCalls).toHaveLength(0);

    document.documentElement.dataset.avaPlatform = "desktop";
    await vi.advanceTimersByTimeAsync(1_000);
    await expect(readPromise).resolves.toEqual(MODELS.slice(0, 3));
    expect(webQueries).toHaveLength(0);
    expect(sqliteCalls).toHaveLength(2);
  });

  it.each([
    { label: "neither marker nor IPC appears", publish: () => {} },
    {
      label: "only the desktop marker appears",
      publish: () => {
        document.documentElement.dataset.avaPlatform = "desktop";
      },
    },
    {
      label: "only the IPC bridge appears",
      publish: () => {
        __setIpcBridgeForTests(FAKE_IPC_BRIDGE);
      },
    },
  ])(
    "rejects without calling web after timeout when $label",
    async ({ publish }) => {
      vi.stubGlobal("__electrobunWebviewId", 1);
      publish();
      const { client, webQueries, sqliteCalls } = _createRealPlatformHarness();
      const rejection = client
        .getAllByDatasetId({ datasetId: DATASET_ID })
        .catch((error: unknown) => {
          return error;
        });

      await vi.advanceTimersByTimeAsync(35_000);
      const thrown = await rejection;
      expect(thrown).toBeInstanceOf(Error);
      expect((thrown as Error).message).toMatch(
        /desktop app did not finish starting/i,
      );
      expect(isTransientFoundLocationTransportError(thrown)).toBe(false);
      expect(webQueries).toHaveLength(0);
      expect(sqliteCalls).toHaveLength(0);
    },
  );

  it("pins desktop backend across pages when desktop marker disappears mid-read", async () => {
    vi.stubGlobal("__electrobunWebviewId", 1);
    document.documentElement.dataset.avaPlatform = "desktop";
    __setIpcBridgeForTests(FAKE_IPC_BRIDGE);
    const webQueries: WebQueryOps[] = [];
    const sqliteCalls: Array<{ sql: string; params: unknown[] }> = [];
    const dbClient = createPartialDoubleForTest<AvaSupabaseDBClient>({
      from: vi.fn((table: string) => {
        webQueries.push([["from", table]]);
        throw new Error("Unexpected web fallback");
      }),
    });
    let pageCount = 0;
    const client = createGeocodedAddressClient({
      getDbClient: () => {
        return dbClient;
      },
      sqliteTransport: {
        query: (request) => {
          sqliteCalls.push(request);
          pageCount += 1;
          if (pageCount === 1) {
            delete document.documentElement.dataset.avaPlatform;
            vi.unstubAllGlobals();
            return Promise.resolve({ rows: [R0, R1] });
          }
          return Promise.resolve({ rows: [R2] });
        },
        run: vi.fn(),
      },
      pageSize: 2,
    });

    await expect(
      client.getAllByDatasetId({ datasetId: DATASET_ID }),
    ).resolves.toEqual(MODELS.slice(0, 3));
    expect(sqliteCalls).toHaveLength(2);
    expect(webQueries).toHaveLength(0);
  });

  it("marks initial browser offline fetch TypeError as transient using navigator.onLine", async () => {
    const spies = spyConsole();
    vi.spyOn(window.navigator, "onLine", "get").mockReturnValue(false);
    const fetchError = new TypeError(`Failed to fetch: ${FICTION.addressText}`);
    const { client } = _createRealPlatformHarness({ webError: fetchError });

    const thrown = await client
      .withLogger()
      .getAllByDatasetId({ datasetId: DATASET_ID })
      .catch((error: unknown) => {
        return error;
      });

    expect(isTransientFoundLocationTransportError(thrown)).toBe(true);
    expect(thrown).toMatchObject({
      name: "FoundLocationTransientTransportError",
      message: "Failed to read found locations",
      reason: "offline",
    });
    expect(thrown).not.toHaveProperty("cause");
    spies.assertNoMarkers(`${String(thrown)}\n${JSON.stringify(thrown)}`);
  });
});

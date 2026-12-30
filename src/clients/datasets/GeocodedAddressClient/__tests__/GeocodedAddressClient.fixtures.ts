import { expect, vi } from "vitest";
import { GeocodedAddressParsers } from "$/models/datasets/GeocodedAddress/GeocodedAddress";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { createGeocodedAddressClient } from "@/clients/datasets/GeocodedAddressClient/GeocodedAddressClient";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { GeocodedAddress } from "$/models/datasets/GeocodedAddress/GeocodedAddress";
import type { AvaSupabaseDBClient } from "$/types/AvaSupabaseDbClient.types";
import type { SqliteTransport } from "@avandar/clients";

/** Test dataset ID shared across `GeocodedAddressClient` tests. */
export const DATASET_ID = "c2400001-0000-4000-8000-000000000001" as Dataset.Id;

/** Test workspace ID shared across `GeocodedAddressClient` tests. */
export const WORKSPACE_ID = "c2100001-0000-4000-8000-000000000001";

/** SQL emitted on the first desktop SQLite page read. */
export const SQL_FIRST =
  'select * from "datasets__geocoded_addresses" where "dataset_id" = ? order by "id" asc limit ?';

/** SQL emitted on subsequent desktop SQLite keyset page reads. */
export const SQL_NEXT =
  'select * from "datasets__geocoded_addresses" where "dataset_id" = ? and "id" > ? order by "id" asc limit ?';

/** Fictitious location payload used to check zero-PII logging and errors. */
export const FICTION = {
  /** Fictitious display address text. */
  addressText: "221B Fiction Lane",
  /** Fictitious normalized address key. */
  addressKey: "221b fiction lane",
  /** Fictitious matched place label. */
  matchedLabel: "Fiction Label",
  /** Fictitious latitude coordinate. */
  latitude: 51.5237,
  /** Fictitious longitude coordinate. */
  longitude: -0.1585,
} as const;

/** Stringified fictitious markers that must never appear in logs or errors. */
export const MARKERS: readonly string[] = Object.values(FICTION).map(String);

/** Manual location mutation parameters populated with fictitious markers. */
export const MANUAL_PARAMS: Parameters<
  ReturnType<typeof createGeocodedAddressClient>["setManualLocation"]
>[0] = {
  datasetId: DATASET_ID,
  ...FICTION,
};

/** Base RPC arguments shared by `rpc_datasets__set_manual_location` calls. */
export const MANUAL_RPC_BASE = {
  /** Target dataset ID RPC argument. */
  p_dataset_id: DATASET_ID,
  /** Normalized address key RPC argument. */
  p_address_key: FICTION.addressKey,
  /** Original address text RPC argument. */
  p_address_text: FICTION.addressText,
  /** Latitude coordinate RPC argument. */
  p_latitude: FICTION.latitude,
  /** Longitude coordinate RPC argument. */
  p_longitude: FICTION.longitude,
} as const;

/** Recorded PostgREST query operations for one web page read. */
export type WebQueryOps = Array<[string, ...unknown[]]>;

/** Recorded SQLite transport query call. */
export type SqliteCall = { sql: string; params: unknown[] };

/** Configuration accepted by `createTestClient` in unit tests. */
export type TestClientOptions = {
  desktop?: boolean;
  pages?: readonly unknown[];
  onPage?: (lastId: string | undefined) => unknown;
  webError?: unknown;
  webResponse?: Readonly<{
    data: unknown;
    error: unknown;
    status?: number;
  }>;
  sqliteError?: unknown;
  rpcResult?: unknown;
  rpcError?: unknown;
  isOnline?: () => boolean;
  pageSize?: number;
};

/** Test client handle and spies returned by `createTestClient`. */
export type TestClientHarness = {
  client: ReturnType<typeof createGeocodedAddressClient>;
  webQueries: WebQueryOps[];
  sqliteCalls: SqliteCall[];
  rpc: ReturnType<typeof vi.fn>;
  getDbClient: ReturnType<typeof vi.fn>;
  readAll: () => Promise<GeocodedAddress.T[]>;
  setDesktop: (isDesktopMode: boolean) => void;
};

/** Console spy handle returned by `spyConsole` for PII assertions. */
export type ConsoleSpyHarness = {
  log: ReturnType<typeof vi.spyOn>;
  warn: ReturnType<typeof vi.spyOn>;
  error: ReturnType<typeof vi.spyOn>;
  assertNoMarkers: (extraText?: string) => void;
  logPayloads: () => Array<Record<string, unknown>>;
};

/** Builds a valid `DBRead` row for `datasets__geocoded_addresses`. */
export function makeDbRow(id: string): GeocodedAddress.T<"DBRead"> {
  return {
    address_key: `address ${id}`,
    address_text: `Address ${id}`,
    confidence: null,
    created_at: "2026-12-20T10:00:00+00:00",
    dataset_id: DATASET_ID,
    id,
    latitude: FICTION.latitude,
    longitude: FICTION.longitude,
    matched_label: null,
    matched_level: null,
    precision: null,
    source: "manual",
    status: "found",
    updated_at: "2026-12-20T10:00:00+00:00",
    workspace_id: WORKSPACE_ID,
  };
}

/** Builds `rowCount` DB rows with strictly ascending canonical UUID IDs. */
export function makeSequentialDbRows(
  rowCount: number,
): Array<GeocodedAddress.T<"DBRead">> {
  return Array.from({ length: rowCount }, (_, index) => {
    const suffix = String(index + 1).padStart(12, "0");
    return makeDbRow(`c2700000-0000-4000-8000-${suffix}`);
  });
}

/** First ordered fixture DB row. */
export const R0 = makeDbRow("c2700001-0000-4000-8000-000000000001");

/** Second ordered fixture DB row. */
export const R1 = makeDbRow("c2700002-0000-4000-8000-000000000002");

/** Third ordered fixture DB row. */
export const R2 = makeDbRow("c2700003-0000-4000-8000-000000000003");

/** Fourth ordered fixture DB row. */
export const R3 = makeDbRow("c2700004-0000-4000-8000-000000000004");

/** Parsed model fixtures matching `[R0, R1, R2, R3]`. */
export const MODELS: GeocodedAddress.T[] = [R0, R1, R2, R3].map(
  GeocodedAddressParsers.fromDBReadToModelRead,
);

/** Manual location fixture row containing all fictitious PII markers. */
export const MANUAL_ROW: GeocodedAddress.T<"DBRead"> = {
  ...makeDbRow("c2700009-0000-4000-8000-000000000009"),
  address_key: FICTION.addressKey,
  address_text: FICTION.addressText,
  matched_label: FICTION.matchedLabel,
};

type PageProvider = (lastId: string | undefined) => unknown;

type ExecuteWebBuilderOptions = {
  ops: WebQueryOps;
  nextPage: PageProvider;
  webError: unknown;
  webResponse: TestClientOptions["webResponse"];
  throwOnError: boolean;
};

function _executeWebBuilder(
  options: Readonly<ExecuteWebBuilderOptions>,
): Promise<unknown> {
  if (options.webError !== undefined) {
    return Promise.reject(options.webError);
  }
  if (options.webResponse !== undefined) {
    const hasError =
      options.webResponse.error !== null &&
      options.webResponse.error !== undefined;
    if (options.throwOnError && hasError) {
      return Promise.reject(options.webResponse.error);
    }
    return Promise.resolve(options.webResponse);
  }
  const gtOp = options.ops.find((op) => {
    return op[0] === "gt";
  });
  try {
    return Promise.resolve({
      data: options.nextPage(gtOp?.[2] as string | undefined),
    });
  } catch (error) {
    return Promise.reject(error);
  }
}

function _createWebBuilder(options: {
  ops: WebQueryOps;
  nextPage: PageProvider;
  webError: unknown;
  webResponse: TestClientOptions["webResponse"];
}) {
  const pushOp = (methodName: string) => {
    return (...args: unknown[]) => {
      options.ops.push([methodName, ...args]);
      return builder;
    };
  };
  const builder = {
    select: pushOp("select"),
    eq: pushOp("eq"),
    order: pushOp("order"),
    gt: pushOp("gt"),
    limit: pushOp("limit"),
    throwOnError: () => {
      options.ops.push(["throwOnError"]);
      return _executeWebBuilder({ ...options, throwOnError: true });
    },
    then: <TResult1 = unknown, TResult2 = never>(
      onFulfilled?:
        | ((value: unknown) => TResult1 | PromiseLike<TResult1>)
        | null,
      onRejected?:
        | ((reason: unknown) => TResult2 | PromiseLike<TResult2>)
        | null,
    ): Promise<TResult1 | TResult2> => {
      return _executeWebBuilder({ ...options, throwOnError: false }).then(
        onFulfilled,
        onRejected,
      );
    },
  };
  return builder;
}

type CreateWebDbOptions = {
  nextPage: PageProvider;
  webError: unknown;
  webResponse: TestClientOptions["webResponse"];
  rpcResult: unknown;
  rpcError: unknown;
};

function _createWebDb(options: Readonly<CreateWebDbOptions>) {
  const webQueries: WebQueryOps[] = [];
  const rpc = vi.fn(() => {
    return {
      throwOnError: () => {
        if (options.rpcError !== undefined) {
          return Promise.reject(options.rpcError);
        }
        return Promise.resolve({ data: options.rpcResult });
      },
    };
  });
  const from = vi.fn((table: string) => {
    const ops: WebQueryOps = [["from", table]];
    webQueries.push(ops);
    return _createWebBuilder({
      ops,
      nextPage: options.nextPage,
      webError: options.webError,
      webResponse: options.webResponse,
    });
  });
  return {
    dbClient: createPartialDoubleForTest<AvaSupabaseDBClient>({ from, rpc }),
    webQueries,
    rpc,
  };
}

function _createSqliteHarness(options: {
  nextPage: PageProvider;
  sqliteError: unknown;
}) {
  const sqliteCalls: SqliteCall[] = [];
  const sqliteTransport: SqliteTransport = {
    query: (request) => {
      sqliteCalls.push(request);
      if (options.sqliteError !== undefined) {
        return Promise.reject(options.sqliteError);
      }
      const lastId =
        request.params.length === 3 ? (request.params[1] as string) : undefined;
      try {
        const page = options.nextPage(lastId);
        return Promise.resolve({
          rows: page as Array<Record<string, unknown>>,
        });
      } catch (error) {
        return Promise.reject(error);
      }
    },
    run: vi.fn(),
  };
  return { sqliteTransport, sqliteCalls };
}

function _createPageProvider(
  options: Readonly<TestClientOptions>,
): PageProvider {
  const pageQueue = [...(options.pages ?? [])];
  return (lastId) => {
    if (options.onPage) {
      return options.onPage(lastId);
    }
    if (pageQueue.length === 0) {
      return [];
    }
    const page = pageQueue.shift();
    return Array.isArray(page) ? [...page] : page;
  };
}

/** Creates an isolated `GeocodedAddressClient` backed by in-memory spies. */
export function createTestClient(
  options: Readonly<TestClientOptions> = {},
): TestClientHarness {
  let desktop = options.desktop ?? false;
  const nextPage = _createPageProvider(options);
  const web = _createWebDb({
    nextPage,
    webError: options.webError,
    webResponse: options.webResponse,
    rpcResult: options.rpcResult ?? null,
    rpcError: options.rpcError,
  });
  const sqlite = _createSqliteHarness({
    nextPage,
    sqliteError: options.sqliteError,
  });
  const getDbClient = vi.fn(() => {
    return web.dbClient;
  });
  const client = createGeocodedAddressClient({
    getDbClient,
    isDesktop: () => {
      return desktop;
    },
    isOnline: options.isOnline,
    sqliteTransport: sqlite.sqliteTransport,
    pageSize: options.pageSize,
  });
  return {
    client,
    webQueries: web.webQueries,
    sqliteCalls: sqlite.sqliteCalls,
    rpc: web.rpc,
    getDbClient,
    readAll: () => {
      return client.getAllByDatasetId({ datasetId: DATASET_ID });
    },
    setDesktop: (isDesktopMode: boolean) => {
      desktop = isDesktopMode;
    },
  };
}

/** Spies on `console` output and provides marker-leak and payload checks. */
export function spyConsole(): ConsoleSpyHarness {
  const log = vi.spyOn(console, "log").mockImplementation(() => {});
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  const error = vi.spyOn(console, "error").mockImplementation(() => {});
  return {
    log,
    warn,
    error,
    assertNoMarkers: (extraText = "") => {
      const entries = [log, warn, error].flatMap((spy) => {
        return spy.mock.calls.flat();
      });
      const text = `${extraText}\n${JSON.stringify(entries)}`;
      MARKERS.forEach((marker) => {
        expect(text).not.toContain(marker);
      });
    },
    logPayloads: () => {
      return log.mock.calls
        .flat()
        .filter((entry): entry is Record<string, unknown> => {
          return typeof entry === "object" && entry !== null;
        });
    },
  };
}

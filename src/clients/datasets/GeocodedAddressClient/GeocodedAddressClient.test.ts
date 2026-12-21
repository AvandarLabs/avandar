import { afterEach, describe, expect, it, vi } from "vitest";
import { GeocodedAddressParsers } from "$/models/datasets/GeocodedAddress/GeocodedAddress";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import {
  createGeocodedAddressClient,
  GeocodedAddressClient,
} from "@/clients/datasets/GeocodedAddressClient/GeocodedAddressClient";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { GeocodedAddress } from "$/models/datasets/GeocodedAddress/GeocodedAddress";
import type { AvaSupabaseDBClient } from "$/types/AvaSupabaseDbClient.types";
import type { SqliteTransport } from "@avandar/clients";

const DATASET_ID = "c2400001-0000-4000-8000-000000000001" as Dataset.Id;
const WORKSPACE_ID = "c2100001-0000-4000-8000-000000000001";
const SQL_FIRST =
  'select * from "datasets__geocoded_addresses" where "dataset_id" = ? order by "id" asc limit ?';
const SQL_NEXT =
  'select * from "datasets__geocoded_addresses" where "dataset_id" = ? and "id" > ? order by "id" asc limit ?';
const FICTION = {
  addressText: "221B Fiction Lane",
  addressKey: "221b fiction lane",
  matchedLabel: "Fiction Label",
  latitude: 51.5237,
  longitude: -0.1585,
} as const;
const MARKERS = Object.values(FICTION).map(String);
const MANUAL_PARAMS = { datasetId: DATASET_ID, ...FICTION };

type WebQueryOps = Array<[string, ...unknown[]]>;
type SqliteCall = { sql: string; params: unknown[] };
type ClientOpts = {
  desktop?: boolean;
  pages?: ReadonlyArray<ReadonlyArray<Record<string, unknown>>>;
  onPage?: (lastId: string | undefined) => Array<Record<string, unknown>>;
  rpcResult?: unknown;
  pageSize?: number;
};

function _row(id: string): GeocodedAddress.T<"DBRead"> {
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

const R0 = _row("c2700001-0000-4000-8000-000000000001");
const R1 = _row("c2700002-0000-4000-8000-000000000002");
const R2 = _row("c2700003-0000-4000-8000-000000000003");
const R3 = _row("c2700004-0000-4000-8000-000000000004");
const MODELS = [R0, R1, R2, R3].map(
  GeocodedAddressParsers.fromDBReadToModelRead,
);
const MANUAL_ROW: GeocodedAddress.T<"DBRead"> = {
  ..._row("c2700009-0000-4000-8000-000000000009"),
  address_key: FICTION.addressKey,
  address_text: FICTION.addressText,
  matched_label: FICTION.matchedLabel,
};

function _createWebDb(options: {
  nextPage: (lastId: string | undefined) => Array<Record<string, unknown>>;
  rpcResult: unknown;
}) {
  const webQueries: WebQueryOps[] = [];
  const rpc = vi.fn(() => {
    return {
      throwOnError: () => {
        return Promise.resolve({ data: options.rpcResult });
      },
    };
  });
  const from = vi.fn((table: string) => {
    const ops: WebQueryOps = [["from", table]];
    webQueries.push(ops);
    const pushOp = (methodName: string) => {
      return (...args: unknown[]) => {
        ops.push([methodName, ...args]);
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
        ops.push(["throwOnError"]);
        const gtOp = ops.find((op) => {
          return op[0] === "gt";
        });
        return Promise.resolve({
          data: options.nextPage(gtOp?.[2] as string | undefined),
        });
      },
    };
    return builder;
  });
  return {
    dbClient: createPartialDoubleForTest<AvaSupabaseDBClient>({ from, rpc }),
    webQueries,
    rpc,
  };
}

function _makeClient(options: ClientOpts = {}) {
  let desktop = options.desktop ?? false;
  const pageQueue = [...(options.pages ?? [])];
  const nextPage = (lastId: string | undefined) => {
    return options.onPage
      ? options.onPage(lastId)
      : [...(pageQueue.shift() ?? [])];
  };
  const web = _createWebDb({ nextPage, rpcResult: options.rpcResult ?? null });
  const sqliteCalls: SqliteCall[] = [];
  const getDbClient = vi.fn(() => {
    return web.dbClient;
  });
  const sqliteTransport: SqliteTransport = {
    query: (req) => {
      sqliteCalls.push(req);
      const lastId =
        req.params.length === 3 ? (req.params[1] as string) : undefined;
      return Promise.resolve({ rows: nextPage(lastId) });
    },
    run: vi.fn(),
  };
  const client = createGeocodedAddressClient({
    getDbClient,
    isDesktop: () => {
      return desktop;
    },
    sqliteTransport,
    pageSize: options.pageSize,
  });
  return {
    client,
    webQueries: web.webQueries,
    sqliteCalls,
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

function _spyConsole() {
  const log = vi.spyOn(console, "log").mockImplementation(() => {});
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  const error = vi.spyOn(console, "error").mockImplementation(() => {});
  return {
    log,
    warn,
    error,
    assertNoMarkers: (extra = "") => {
      const entries = [log, warn, error].flatMap((spy) => {
        return spy.mock.calls.flat();
      });
      const text = `${extra}\n${JSON.stringify(entries)}`;
      MARKERS.forEach((marker) => {
        expect(text).not.toContain(marker);
      });
    },
  };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("createGeocodedAddressClient", () => {
  it.each([0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY])(
    "throws upfront when pageSize is %s",
    (pageSize) => {
      expect(() => {
        return createGeocodedAddressClient({ pageSize });
      }).toThrow("pageSize must be a positive integer");
    },
  );

  it("exposes only domain hooks and omits inherited CRUD methods", () => {
    "getById getOne getAll getPage getCount insert bulkInsert update delete bulkDelete"
      .split(" ")
      .forEach((methodName) => {
        const hookName = `use${methodName[0]!.toUpperCase()}${methodName.slice(1)}`;
        expect(methodName in GeocodedAddressClient).toBe(false);
        expect(hookName in GeocodedAddressClient).toBe(false);
      });
    expect([
      "useGetAllByDatasetId" in GeocodedAddressClient,
      "useSetManualLocation" in GeocodedAddressClient,
      "useClearManualLocation" in GeocodedAddressClient,
    ]).toEqual([true, true, true]);
    const key = GeocodedAddressClient.QueryKeys.getAllByDatasetId({
      datasetId: DATASET_ID,
    });
    expect(key).toEqual([
      "GeocodedAddressClient",
      "getAllByDatasetId",
      { datasetId: DATASET_ID },
    ]);
  });
});

describe.each([
  { mode: "web", desktop: false },
  { mode: "desktop", desktop: true },
])("GeocodedAddressClient.getAllByDatasetId ($mode)", ({ desktop }) => {
  it("reads empty and short pages in one count-free id-ordered query", async () => {
    const empty = _makeClient({ desktop, pages: [[]] });
    expect(await empty.readAll()).toEqual([]);
    if (desktop) {
      expect(empty.getDbClient).not.toHaveBeenCalled();
      expect(empty.sqliteCalls).toEqual([
        { sql: SQL_FIRST, params: [DATASET_ID, 500] },
      ]);
    } else {
      expect(empty.sqliteCalls).toHaveLength(0);
      expect(empty.webQueries[0]).toEqual([
        ["from", "datasets__geocoded_addresses"],
        ["select", "*"],
        ["eq", "dataset_id", DATASET_ID],
        ["order", "id", { ascending: true }],
        ["limit", 500],
        ["throwOnError"],
      ]);
    }
    const short = _makeClient({ desktop, pages: [[R0]], pageSize: 3 });
    expect(await short.readAll()).toEqual([MODELS[0]]);
    expect(desktop ? short.sqliteCalls : short.webQueries).toHaveLength(1);
  });

  it("paginates non-multiples, exact multiples, and duplicate boundaries via keyset", async () => {
    const nonMult = _makeClient({
      desktop,
      pages: [[R0, R1], [R2]],
      pageSize: 2,
    });
    expect(await nonMult.readAll()).toEqual(MODELS.slice(0, 3));
    if (desktop) {
      expect(nonMult.sqliteCalls).toEqual([
        { sql: SQL_FIRST, params: [DATASET_ID, 2] },
        { sql: SQL_NEXT, params: [DATASET_ID, R1.id, 2] },
      ]);
    } else {
      expect(nonMult.webQueries[1]).toContainEqual(["gt", "id", R1.id]);
    }
    const exact = _makeClient({ desktop, pages: [[R0, R1], []], pageSize: 2 });
    expect(await exact.readAll()).toEqual(MODELS.slice(0, 2));
    expect(desktop ? exact.sqliteCalls : exact.webQueries).toHaveLength(2);
    const duped = _makeClient({
      desktop,
      pages: [[R0, R1], [R1, R2], []],
      pageSize: 2,
    });
    expect(await duped.readAll()).toEqual(MODELS.slice(0, 3));
  });

  it("survives mid-read deletes, rejects stuck cursors, and sanitizes invalid rows", async () => {
    const store = [R0, R1, R2, R3];
    let pageNum = 0;
    const mutated = _makeClient({
      desktop,
      onPage: (lastId) => {
        pageNum += 1;
        const slice = store
          .filter((row) => {
            return lastId === undefined || row.id > lastId;
          })
          .slice(0, 2);
        if (pageNum === 1) {
          store.shift();
        }
        return slice;
      },
      pageSize: 2,
    });
    expect(await mutated.readAll()).toEqual(MODELS);
    const pair = [R0, R1];
    const stuck = _makeClient({ desktop, pages: [pair, pair], pageSize: 2 });
    await expect(stuck.readAll()).rejects.toThrow(
      "Found location pagination cursor did not advance",
    );
    const spies = _spyConsole();
    const invalid = _makeClient({
      desktop,
      pages: [[{ ...MANUAL_ROW, status: "bad" }]],
    });
    const parseError = String(
      await invalid.client
        .withLogger()
        .getAllByDatasetId({ datasetId: DATASET_ID })
        .catch(String),
    );
    expect(parseError).toContain("GeocodedAddress");
    spies.assertNoMarkers(parseError);
  });
});

describe("GeocodedAddressClient platform switching, mutations, and logging", () => {
  it("evaluates isDesktop on each read instead of freezing it at creation", async () => {
    const dynamic = _makeClient({ pages: [[R0], [R1]] });
    expect(await dynamic.readAll()).toEqual([MODELS[0]]);
    dynamic.setDesktop(true);
    expect(await dynamic.readAll()).toEqual([MODELS[1]]);
    expect([dynamic.webQueries.length, dynamic.sqliteCalls.length]).toEqual([
      1, 1,
    ]);
  });

  it("calls set and clear manual location RPCs and parses the saved model", async () => {
    const { client, rpc } = _makeClient({ rpcResult: MANUAL_ROW });
    const rpcBase = {
      p_dataset_id: DATASET_ID,
      p_address_key: FICTION.addressKey,
      p_address_text: FICTION.addressText,
      p_latitude: FICTION.latitude,
      p_longitude: FICTION.longitude,
    };
    const saved = await client.setManualLocation({
      ...MANUAL_PARAMS,
      matchedLabel: undefined,
    });
    await client.setManualLocation(MANUAL_PARAMS);
    await client.clearManualLocation({
      datasetId: DATASET_ID,
      addressKey: FICTION.addressKey,
    });
    expect([saved.source, saved.precision, saved.matchedLabel]).toEqual([
      "manual",
      undefined,
      FICTION.matchedLabel,
    ]);
    expect(rpc.mock.calls).toEqual([
      [
        "rpc_datasets__set_manual_location",
        { ...rpcBase, p_matched_label: "" },
      ],
      [
        "rpc_datasets__set_manual_location",
        { ...rpcBase, p_matched_label: FICTION.matchedLabel },
      ],
      [
        "rpc_datasets__clear_manual_location",
        { p_dataset_id: DATASET_ID, p_address_key: FICTION.addressKey },
      ],
    ]);
  });

  it("logs only datasetId and counts when enabled across reads and mutations", async () => {
    const spies = _spyConsole();
    const { client, setDesktop } = _makeClient({
      pages: [[MANUAL_ROW], [MANUAL_ROW]],
      rpcResult: MANUAL_ROW,
    });
    const logged = client.withLogger();
    await logged.getAllByDatasetId({ datasetId: DATASET_ID });
    setDesktop(true);
    await logged.getAllByDatasetId({ datasetId: DATASET_ID });
    await logged.setManualLocation(MANUAL_PARAMS);
    await logged.clearManualLocation({
      datasetId: DATASET_ID,
      addressKey: FICTION.addressKey,
    });
    expect(spies.log).toHaveBeenCalled();
    expect(spies.warn).not.toHaveBeenCalled();
    expect(spies.error).not.toHaveBeenCalled();
    spies.assertNoMarkers();
    const payloads = spies.log.mock.calls
      .flat()
      .filter((entry): entry is Record<string, unknown> => {
        return typeof entry === "object" && entry !== null;
      });
    expect(payloads.length).toBeGreaterThan(0);
    payloads.forEach((payload) => {
      expect(payload.datasetId).toBe(DATASET_ID);
      Object.keys(payload).forEach((key) => {
        expect(["datasetId", "count"]).toContain(key);
      });
    });
  });
});

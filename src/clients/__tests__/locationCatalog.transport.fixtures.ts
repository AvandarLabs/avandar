/**
 * Async-capable paged `createGeocodedAddressClient` transport test double for
 * `locationCatalog` integration suites.
 */

import { vi } from "vitest";
import {
  LOCATED_CITY_COLUMN_ID,
  LOCATED_DATASET_ID,
  LOCATED_LATITUDE_COLUMN_ID,
  LOCATED_LONGITUDE_COLUMN_ID,
  LOCATED_MATCH_COLUMN_ID,
  LOCATED_STREET_COLUMN_ID,
  LOCATED_USER_ID,
  LOCATED_WORKSPACE_ID,
  LOCATION_SETTINGS_ID,
  makeLocationSettingsForTest,
} from "@/clients/qetl/QueryMediator/__tests__/datasetLocations.fixtures";
import { GeocodedAddressParsers } from "$/models/datasets/GeocodedAddress/GeocodedAddress";
import {
  FICTION,
  makeDbRow,
} from "@/clients/datasets/GeocodedAddressClient/__tests__/GeocodedAddressClient.fixtures";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { createGeocodedAddressClient } from "@/clients/datasets/GeocodedAddressClient/GeocodedAddressClient";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetGeocodingBinding } from "$/models/datasets/DatasetGeocodingBinding/DatasetGeocodingBinding";
import type { GeocodedAddress } from "$/models/datasets/GeocodedAddress/GeocodedAddress";
import type { User } from "$/models/User/User";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { Platform } from "$/platform/types/Platform.types";
import type { AvaSupabaseDBClient } from "$/types/AvaSupabaseDbClient.types";
import type {
  SqliteCall,
  WebQueryOps,
} from "@/clients/datasets/GeocodedAddressClient/__tests__/GeocodedAddressClient.fixtures";
import type { SqliteTransport } from "@avandar/clients";

/** Primary dataset ID shared across location catalog integration suites. */
export const CATALOG_DATASET_1 = LOCATED_DATASET_ID;
/** Secondary dataset ID for multi-dataset isolation scenarios. */
export const CATALOG_DATASET_2 =
  "22222222-2222-4222-8222-222222222202" as Dataset.Id;
/** Primary workspace ID shared across location catalog integration suites. */
export const CATALOG_WORKSPACE_1 = LOCATED_WORKSPACE_ID;
/** Primary user ID shared across location catalog integration suites. */
export const CATALOG_USER_A = LOCATED_USER_ID;
/** Secondary user ID for account-switch scenarios. */
export const CATALOG_USER_B =
  "00000000-0000-4000-8000-000000000002" as User.Id;

/** Entry point mode used to parameterize runner vs component tests. */
export type CatalogEntryMode = "runner" | "component";

/** Deferred promise handle for deterministic concurrency ordering. */
export type Deferred<T> = {
  promise: Promise<T>;
  resolve: (value: T) => void;
  reject: (reason?: unknown) => void;
};

/** Creates a deferred promise for coordinating async races in tests. */
export function createDeferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

/** Builds a valid DB found-location row scoped to the catalog harness IDs. */
export function makeCatalogDbRow(
  options: Readonly<{
    id: string;
    datasetId?: Dataset.Id;
    workspaceId?: Workspace.Id;
    addressKey?: string;
  }>,
): GeocodedAddress.T<"DBRead"> {
  return {
    ...makeDbRow(options.id),
    dataset_id: options.datasetId ?? CATALOG_DATASET_1,
    workspace_id: options.workspaceId ?? CATALOG_WORKSPACE_1,
    address_key: options.addressKey ?? `key-${options.id}`,
    address_text: FICTION.addressText,
    matched_label: FICTION.matchedLabel,
  };
}

/** Builds valid location settings aligned with the harness workspace. */
export function makeCatalogBinding(
  overrides: Readonly<Partial<DatasetGeocodingBinding.T>> = {},
): DatasetGeocodingBinding.T {
  return makeLocationSettingsForTest({
    id: LOCATION_SETTINGS_ID,
    workspaceId: CATALOG_WORKSPACE_1,
    datasetId: CATALOG_DATASET_1,
    addressColumnIds: [LOCATED_STREET_COLUMN_ID, LOCATED_CITY_COLUMN_ID],
    latitudeColumnId: LOCATED_LATITUDE_COLUMN_ID,
    longitudeColumnId: LOCATED_LONGITUDE_COLUMN_ID,
    matchColumnId: LOCATED_MATCH_COLUMN_ID,
    ...overrides,
  });
}

/** Parses an array of DB found-location rows into expected model objects. */
export function parseDbRows(
  rows: ReadonlyArray<GeocodedAddress.T<"DBRead">>,
): GeocodedAddress.T[] {
  return rows.map(GeocodedAddressParsers.fromDBReadToModelRead);
}

/** Catches a rejected promise and returns the thrown value for assertions. */
export function catchRejection(promise: Promise<unknown>): Promise<unknown> {
  return promise.catch((error: unknown) => {
    return error;
  });
}

/** Options accepted when configuring the paged found-location transport. */
export type FoundClientTestOptions = Readonly<{
  pages?: readonly unknown[];
  onPage?: (lastId: string | undefined) => unknown | Promise<unknown>;
  webError?: unknown;
  sqliteError?: unknown;
  pageSize?: number;
}>;

/** Handle returned by `createAsyncPagedFoundClient`. */
export type AsyncPagedFoundClientHarness = Readonly<{
  client: ReturnType<typeof createGeocodedAddressClient>;
  webQueries: WebQueryOps[];
  sqliteCalls: SqliteCall[];
}>;

function _createPagedWebDb(
  options: Readonly<{
    nextPage: (lastId: string | undefined) => Promise<unknown>;
    webError: unknown;
  }>,
) {
  const webQueries: WebQueryOps[] = [];
  const from = vi.fn((table: string) => {
    const ops: WebQueryOps = [["from", table]];
    webQueries.push(ops);
    const pushOp = (name: string) => {
      return (...args: unknown[]) => {
        ops.push([name, ...args]);
        return builder;
      };
    };
    const builder = {
      select: pushOp("select"),
      eq: pushOp("eq"),
      order: pushOp("order"),
      gt: pushOp("gt"),
      limit: pushOp("limit"),
      throwOnError: async () => {
        ops.push(["throwOnError"]);
        if (options.webError !== undefined) {
          throw options.webError;
        }
        const gtOp = ops.find((op) => {
          return op[0] === "gt";
        });
        const lastId = gtOp?.[2] as string | undefined;
        return { data: await options.nextPage(lastId) };
      },
    };
    return builder;
  });
  return {
    dbClient: createPartialDoubleForTest<AvaSupabaseDBClient>({ from }),
    webQueries,
  };
}

/** Builds a `createGeocodedAddressClient` with async web and SQLite spies. */
export function createAsyncPagedFoundClient(
  options: FoundClientTestOptions &
    Readonly<{ getPlatform: () => Platform; getOnline: () => boolean }>,
): AsyncPagedFoundClientHarness {
  const pageQueue = [...(options.pages ?? [])];
  const sqliteCalls: SqliteCall[] = [];
  const nextPage = async (lastId: string | undefined) => {
    if (options.onPage !== undefined) {
      return await options.onPage(lastId);
    }
    const page = pageQueue.length === 0 ? [] : pageQueue.shift();
    return Array.isArray(page) ? [...page] : page;
  };
  const web = _createPagedWebDb({ nextPage, webError: options.webError });
  const sqliteTransport: SqliteTransport = {
    query: async (request) => {
      sqliteCalls.push(request);
      if (options.sqliteError !== undefined) {
        throw options.sqliteError;
      }
      const lastId =
        request.params.length === 3 ? (request.params[1] as string) : undefined;
      return {
        rows: (await nextPage(lastId)) as Array<Record<string, unknown>>,
      };
    },
    run: vi.fn(),
  };
  const client = createGeocodedAddressClient({
    getDbClient: () => {
      return web.dbClient;
    },
    waitForPlatform: async () => {
      return options.getPlatform();
    },
    isOnline: options.getOnline,
    sqliteTransport,
    pageSize: options.pageSize ?? 2,
  });
  return { client, webQueries: web.webQueries, sqliteCalls };
}

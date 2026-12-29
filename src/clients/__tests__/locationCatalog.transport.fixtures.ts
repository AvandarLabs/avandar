/**
 * Async-capable paged `createGeocodedAddressClient` transport test double for
 * `locationCatalog` integration suites.
 */

import { vi } from "vitest";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { createGeocodedAddressClient } from "@/clients/datasets/GeocodedAddressClient/GeocodedAddressClient";
import type { Platform } from "$/platform/types/Platform.types";
import type { AvaSupabaseDBClient } from "$/types/AvaSupabaseDbClient.types";
import type {
  SqliteCall,
  WebQueryOps,
} from "@/clients/datasets/GeocodedAddressClient/__tests__/GeocodedAddressClient.fixtures";
import type { SqliteTransport } from "@avandar/clients";

/** Options accepted when configuring the paged found-location transport. */
export type FoundClientTestOptions = Readonly<{
  pages?: readonly unknown[];
  onPage?: (lastId: string | undefined) => unknown | Promise<unknown>;
  webError?: unknown;
  sqliteError?: unknown;
  pageSize?: number;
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
        return { data: await options.nextPage(gtOp?.[2] as string | undefined) };
      },
    };
    return builder;
  });
  return {
    dbClient: createPartialDoubleForTest<AvaSupabaseDBClient>({ from }),
    webQueries,
  };
}

/** Builds a real `createGeocodedAddressClient` with async web & SQLite spies. */
export function createAsyncPagedFoundClient(
  options: FoundClientTestOptions &
    Readonly<{ getPlatform: () => Platform; getOnline: () => boolean }>,
) {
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

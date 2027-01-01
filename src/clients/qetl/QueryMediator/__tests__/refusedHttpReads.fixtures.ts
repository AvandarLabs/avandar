/**
 * Server answers for tests that send every read through a real Supabase client
 * and the app's own query client, and stub only the network and the session.
 */

import { vi } from "vitest";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { AuthClient } from "@/clients/AuthClient/AuthClient";
import {
  LOCATED_DATASET_ID,
  LOCATED_USER_ID,
  LOCATED_WORKSPACE_ID,
} from "@/clients/qetl/QueryMediator/__tests__/datasetLocations.fixtures";
import {
  catchRejection,
  createCatalogReadsTestHarness,
  makeCatalogTestDataset,
  teardownCatalogReadsTestHarness,
} from "@/clients/qetl/QueryMediator/CatalogReads/__tests__/catalogReadsTestHarness";
import { CatalogReads } from "@/clients/qetl/QueryMediator/CatalogReads/CatalogReads";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { OTHER_DATASET_ID } from "@/clients/qetl/QueryMediator/datasetLocations/collectAddressChains/__tests__/collectAddressChains.fixtures";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import type { Session, User } from "@supabase/supabase-js";

/** One HTTP answer: its status and its JSON body. */
export type HttpAnswer = Readonly<{ status: number; body: unknown }>;

/** The rows each table answers with. A table left out answers with none. */
export type RowsByTable = Readonly<Record<string, readonly unknown[]>>;

/** The stored Parquet download, as `getRequestedResource` names it. */
export const STORED_PARQUET = "stored parquet";

/** An edge function that reads a live source, as named by the same helper. */
export const LIVE_SOURCE = "live source";

/** When every stubbed row was created and updated. */
export const ROW_TIMESTAMP = "2026-12-20T10:00:00.000Z";

const LONGER_THAN_ALL_RETRIES_MS = 60 * 1000;
const PROFILE_ID = "00000000-0000-4000-8000-000000000010";

/** Builds a `datasets` row the located workspace owns. */
export function makeDatasetRow(
  overrides: Readonly<Record<string, unknown>> = {},
): Readonly<Record<string, unknown>> {
  return {
    id: LOCATED_DATASET_ID,
    workspace_id: LOCATED_WORKSPACE_ID,
    owner_id: LOCATED_USER_ID,
    owner_profile_id: PROFILE_ID,
    name: "Dataset",
    description: null,
    source_type: "csv_file",
    is_restricted: false,
    date_of_last_sync: null,
    created_at: ROW_TIMESTAMP,
    updated_at: ROW_TIMESTAMP,
    ...overrides,
  };
}

/** The workspace list and dataset list of a member of the workspace. */
export const MEMBER_ROWS: RowsByTable = {
  workspace_memberships: [
    {
      workspace: {
        id: LOCATED_WORKSPACE_ID,
        name: "Workspace",
        owner_id: LOCATED_USER_ID,
        slug: "workspace",
        created_at: ROW_TIMESTAMP,
        updated_at: ROW_TIMESTAMP,
        subscription: null,
      },
    },
  ],
  datasets: [makeDatasetRow(), makeDatasetRow({ id: OTHER_DATASET_ID })],
};

/** Builds a JSON response. */
export function makeJsonResponse({ status, body }: HttpAnswer): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

/** Names what a request asks for: a table, the stored Parquet, or live rows. */
export function getRequestedResource(
  request: Parameters<typeof fetch>[0],
): string {
  const url = request instanceof Request ? request.url : String(request);
  const { pathname } = new URL(url);
  if (pathname.startsWith("/storage/")) {
    return STORED_PARQUET;
  }
  return pathname.startsWith("/functions/")
    ? LIVE_SOURCE
    : pathname.split("/").at(-1)!;
}

function _hasAskedForOneRow(init: RequestInit | undefined): boolean {
  const accept = new Headers(init?.headers).get("accept");
  return accept?.includes("application/vnd.pgrst.object") === true;
}

/** Answers every table from `rowsByTable`, except the refused resource. */
export function makeRefusingFetch(
  options: Readonly<{
    resource: string;
    answer: HttpAnswer;
    rowsByTable: RowsByTable;
  }>,
): (...args: Parameters<typeof fetch>) => Promise<Response> {
  return async (request, init) => {
    const resource = getRequestedResource(request);
    if (resource === options.resource) {
      return makeJsonResponse(options.answer);
    }
    const rows = options.rowsByTable[resource] ?? [];
    return makeJsonResponse({
      status: 200,
      body: _hasAskedForOneRow(init) ? rows[0] : rows,
    });
  };
}

/** Lets every retry and back-off delay of `read` pass, then settles it. */
export async function settleWithRetries(
  read: Promise<unknown>,
): Promise<unknown> {
  const outcome = catchRejection(read);
  await vi.advanceTimersByTimeAsync(LONGER_THAN_ALL_RETRIES_MS);
  return await outcome;
}

/** Signs the located user in and sends reads through `AvaQueryClient`. */
export function installRefusedHttpReadsHarness(): void {
  vi.stubGlobal("navigator", { onLine: true });
  createCatalogReadsTestHarness();
  AvaQueryClient.clear();
  LocationReadScope.setDependenciesForTest({ queryClient: AvaQueryClient });
  CatalogReads.setDependenciesForTest({
    queryClient: AvaQueryClient,
    getDatasetById: async ({ id }) => {
      return makeCatalogTestDataset({ id });
    },
    assertMembershipFn: undefined,
    assertRelationsFn: undefined,
  });
  LocationReadScope.onAuthChange("SIGNED_IN", LOCATED_USER_ID);
  vi.spyOn(AuthClient, "getCurrentSession").mockResolvedValue(
    createPartialDoubleForTest<Session>({
      user: createPartialDoubleForTest<User>({ id: LOCATED_USER_ID }),
    }),
  );
  vi.useFakeTimers();
}

/** Restores the timers, globals, and location state between tests. */
export async function teardownRefusedHttpReadsHarness(): Promise<void> {
  vi.useRealTimers();
  await teardownCatalogReadsTestHarness(AvaQueryClient);
  vi.unstubAllGlobals();
}

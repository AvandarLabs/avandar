/**
 * Integration tests for which access ends when the server refuses one of the
 * lists a workspace query or address collection is authorized against. Every
 * request is sent by a real Supabase client through the app's own query
 * client and its retry rule. Only the network and the session are stubbed.
 */

import { createClient } from "@supabase/supabase-js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LocationAuthDeniedError } from "@/clients/datasets/GeocodedAddressClient/LocationAuthDeniedError";
import {
  LOCATED_DATASET_ID,
  LOCATED_WORKSPACE_ID,
} from "@/clients/qetl/QueryMediator/__tests__/datasetLocations.fixtures";
import {
  getRequestedResource,
  installRefusedHttpReadsHarness,
  makeRefusingFetch,
  MEMBER_ROWS,
  settleWithRetries,
  teardownRefusedHttpReadsHarness,
} from "@/clients/qetl/QueryMediator/__tests__/refusedHttpReads.fixtures";
import { captureCatalogTestTicket } from "@/clients/qetl/QueryMediator/CatalogReads/__tests__/catalogReadsTestHarness";
import { CatalogReads } from "@/clients/qetl/QueryMediator/CatalogReads/CatalogReads";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { OTHER_DATASET_ID } from "@/clients/qetl/QueryMediator/datasetLocations/collectAddressChains/__tests__/collectAddressChains.fixtures";
import { WorkspaceQuerySession } from "@/clients/qetl/WorkspaceQuerySession/WorkspaceQuerySession";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import type { HttpAnswer } from "@/clients/qetl/QueryMediator/__tests__/refusedHttpReads.fixtures";

const { fetchMock } = vi.hoisted(() => {
  return { fetchMock: vi.fn<typeof fetch>() };
});

vi.mock("$/db/supabase/AvaSupabase", () => {
  const dbClient = createClient("http://localhost:54321", "test-anon-key", {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      fetch: (...args: Parameters<typeof fetch>) => {
        return fetchMock(...args);
      },
    },
  });
  return {
    AvaSupabase: {
      db: () => {
        return dbClient;
      },
    },
  };
});

const CONCEPT_ID = "77777777-7777-4777-8777-777777777777";

const REFUSALS = [
  {
    refusal: "a 401 with no code",
    answer: { status: 401, body: { message: "Invalid API key" } },
    hasEndedSession: true,
  },
  {
    refusal: "a 401 whose code alone would read as a 403",
    answer: { status: 401, body: { code: "42501", message: "denied" } },
    hasEndedSession: true,
  },
  {
    refusal: "a 403 with no code",
    answer: { status: 403, body: { message: "Forbidden" } },
    hasEndedSession: false,
  },
  {
    refusal: "a 403 with a code",
    answer: { status: 403, body: { code: "42501", message: "denied" } },
    hasEndedSession: false,
  },
] as const;

const LISTS = [
  { list: "workspace list", table: "workspace_memberships" },
  { list: "dataset list", table: "datasets" },
] as const;

const ENTRY_POINTS = [
  {
    entryPoint: "a query",
    run: (): Promise<unknown> => {
      return WorkspaceQuerySession.runQuery({
        workspaceId: LOCATED_WORKSPACE_ID,
        rawSql: `SELECT * FROM "${LOCATED_DATASET_ID}"`,
      });
    },
  },
  {
    entryPoint: "address collection",
    run: (): Promise<unknown> => {
      return WorkspaceQuerySession.collectAddressChains({
        workspaceId: LOCATED_WORKSPACE_ID,
        datasetId: LOCATED_DATASET_ID,
        addressColumnOriginalNames: ["street"],
        countryName: "United Kingdom",
        onlyMissing: false,
      });
    },
  },
] as const;

const REFUSED_LIST_CASES = ENTRY_POINTS.flatMap((entryPointCase) => {
  return LISTS.flatMap((listCase) => {
    return REFUSALS.map((refusalCase) => {
      return { ...entryPointCase, ...listCase, ...refusalCase };
    });
  });
});

const CONCEPT_QUERIES = [
  {
    query: "a query that joins a dataset to a concept",
    rawSql: `SELECT * FROM "${LOCATED_DATASET_ID}", "concept_${CONCEPT_ID}"`,
  },
  {
    query: "a query that names only a concept",
    rawSql: `SELECT * FROM "concept_${CONCEPT_ID}"`,
  },
] as const;

/** Answers every table for a member, except the refused one. */
function _refuseTable(
  options: Readonly<{ table: string; answer: HttpAnswer }>,
): void {
  fetchMock.mockImplementation(
    makeRefusingFetch({
      resource: options.table,
      answer: options.answer,
      rowsByTable: MEMBER_ROWS,
    }),
  );
}

function _countRequests(table: string): number {
  return fetchMock.mock.calls.filter(([request]) => {
    return getRequestedResource(request) === table;
  }).length;
}

beforeEach(() => {
  fetchMock.mockReset();
  installRefusedHttpReadsHarness();
});

afterEach(teardownRefusedHttpReadsHarness);

describe("a list request refused by the server", () => {
  it.each(REFUSED_LIST_CASES)(
    "ends access once when $entryPoint is answered with $refusal for the $list",
    async ({ run, table, answer, hasEndedSession }) => {
      const ticket = captureCatalogTestTicket();
      const siblingTicket = captureCatalogTestTicket(OTHER_DATASET_ID);
      const generation = LocationReadScope.getSessionGeneration();
      const epoch = LocationReadScope.getDatasetEpoch(LOCATED_DATASET_ID);
      _refuseTable({ table, answer });

      const error = await settleWithRetries(run());

      expect(error).toMatchObject({ status: answer.status });
      expect({
        dataset: LocationReadScope.isCurrent(ticket),
        sibling: LocationReadScope.isCurrent(siblingTicket),
        sessionsEnded: LocationReadScope.getSessionGeneration() - generation,
        datasetsEnded:
          LocationReadScope.getDatasetEpoch(LOCATED_DATASET_ID) - epoch,
        requests: _countRequests(table),
      }).toEqual({
        dataset: false,
        sibling: !hasEndedSession,
        sessionsEnded: hasEndedSession ? 1 : 0,
        datasetsEnded: hasEndedSession ? 0 : 1,
        requests: 1,
      });
    },
  );

  it.each(
    CONCEPT_QUERIES.flatMap((queryCase) => {
      return ["concepts", "workspace_memberships"].flatMap((table) => {
        return ([401, 403] as const).map((status) => {
          return { ...queryCase, table, status };
        });
      });
    }),
  )(
    "ends access when $query is answered with $status for $table",
    async ({ rawSql, table, status }) => {
      const ticket = captureCatalogTestTicket();
      _refuseTable({ table, answer: { status, body: { message: "Refused" } } });

      const error = await settleWithRetries(
        WorkspaceQuerySession.runQuery({
          workspaceId: LOCATED_WORKSPACE_ID,
          rawSql,
        }),
      );

      expect(error).toMatchObject({ status });
      expect(LocationReadScope.isCurrent(ticket)).toBe(false);
    },
  );
});

describe("settings opened while the workspace list is refused", () => {
  it.each(REFUSALS)(
    "report $refusal once as a refusal and end access",
    async ({ answer, hasEndedSession }) => {
      const ticket = captureCatalogTestTicket();
      const siblingTicket = captureCatalogTestTicket(OTHER_DATASET_ID);
      _refuseTable({ table: "workspace_memberships", answer });

      const error = await settleWithRetries(
        AvaQueryClient.fetchQuery(
          CatalogReads.getGeocodingBindingQuery(LOCATED_DATASET_ID),
        ),
      );

      expect(error).toBeInstanceOf(LocationAuthDeniedError);
      expect(error).toMatchObject({ status: answer.status });
      expect({
        dataset: LocationReadScope.isCurrent(ticket),
        sibling: LocationReadScope.isCurrent(siblingTicket),
        requests: _countRequests("workspace_memberships"),
      }).toEqual({ dataset: false, sibling: !hasEndedSession, requests: 1 });
    },
  );
});

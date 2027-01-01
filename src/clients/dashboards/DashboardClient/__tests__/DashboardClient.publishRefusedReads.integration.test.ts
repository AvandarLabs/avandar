/**
 * Integration tests for which access ends when the server refuses a read that
 * plans a publish. Every request is sent by a real Supabase client. Only the
 * network and the session are stubbed.
 */

import { createClient } from "@supabase/supabase-js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DASHBOARD_ID } from "@/clients/dashboards/DashboardClient/__tests__/dashboardTransitionConstants";
import { DashboardClient } from "@/clients/dashboards/DashboardClient/DashboardClient";
import {
  LOCATED_DATASET_ID,
  LOCATED_USER_ID,
  LOCATED_WORKSPACE_ID,
} from "@/clients/qetl/QueryMediator/__tests__/datasetLocations.fixtures";
import {
  installRefusedHttpReadsHarness,
  makeDatasetRow,
  makeRefusingFetch,
  ROW_TIMESTAMP,
  settleWithRetries,
  teardownRefusedHttpReadsHarness,
} from "@/clients/qetl/QueryMediator/__tests__/refusedHttpReads.fixtures";
import { captureCatalogTestTicket } from "@/clients/qetl/QueryMediator/CatalogReads/__tests__/catalogReadsTestHarness";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { OTHER_DATASET_ID } from "@/clients/qetl/QueryMediator/datasetLocations/collectAddressChains/__tests__/collectAddressChains.fixtures";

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

const DASHBOARD_ROW = {
  id: DASHBOARD_ID,
  workspace_id: LOCATED_WORKSPACE_ID,
  owner_id: LOCATED_USER_ID,
  owner_profile_id: "00000000-0000-4000-8000-000000000010",
  name: "Dashboard",
  description: null,
  slug: null,
  is_public: false,
  is_restricted: false,
  visibility: "draft",
  snapshot_revision: null,
  snapshot_transition_kind: null,
  snapshot_transition_prior_revision: null,
  snapshot_transition_prior_visibility: null,
  snapshot_transition_revision: null,
  snapshot_transition_target_visibility: null,
  created_at: ROW_TIMESTAMP,
  updated_at: ROW_TIMESTAMP,
  config: {
    root: {},
    content: [
      {
        type: "DataViz",
        props: {
          id: "tile",
          nlQuery: { rawSql: `SELECT * FROM "${LOCATED_DATASET_ID}"` },
        },
      },
    ],
  },
} as const;

/** Limits what is published, which plans from the workspace's whole catalog. */
const PUBLISH_SETTINGS_ROW = {
  settings: {
    version: 1,
    slices: {
      [LOCATED_DATASET_ID]: { mode: "custom", columns: [], rowFilters: [] },
    },
  },
  updated_at: ROW_TIMESTAMP,
} as const;

/**
 * Publishes a dashboard whose reads of `table` are refused, and tells which
 * access is left.
 */
async function _publishRefusing(
  options: Readonly<{ table: string; status: 401 | 403 }>,
) {
  const ticket = captureCatalogTestTicket();
  const siblingTicket = captureCatalogTestTicket(OTHER_DATASET_ID);
  fetchMock.mockImplementation(
    makeRefusingFetch({
      resource: options.table,
      answer: { status: options.status, body: { message: "Refused" } },
      rowsByTable: {
        dashboards: [DASHBOARD_ROW],
        data_pages__publish_settings: [PUBLISH_SETTINGS_ROW],
        datasets: [makeDatasetRow()],
      },
    }),
  );
  const error = await settleWithRetries(
    DashboardClient.publishDashboard({
      dashboardId: DASHBOARD_ID,
      visibility: "workspace",
    }),
  );
  return {
    error,
    access: {
      dataset: LocationReadScope.isCurrent(ticket),
      sibling: LocationReadScope.isCurrent(siblingTicket),
    },
  };
}

beforeEach(() => {
  fetchMock.mockReset();
  installRefusedHttpReadsHarness();
});

afterEach(teardownRefusedHttpReadsHarness);

describe("a publish planning read refused by the server", () => {
  it.each(["dashboards", "data_pages__publish_settings"])(
    "ends the session for a 401 and no dataset's access for a 403 on %s",
    async (table) => {
      const forbidden = await _publishRefusing({ table, status: 403 });
      const unauthorized = await _publishRefusing({ table, status: 401 });

      expect(forbidden.error).toMatchObject({ status: 403 });
      expect(forbidden.access).toEqual({ dataset: true, sibling: true });
      expect(unauthorized.error).toMatchObject({ status: 401 });
      expect(unauthorized.access).toEqual({ dataset: false, sibling: false });
    },
  );

  it.each(
    [
      "datasets",
      "dataset_columns",
      "concept_attributes",
      "datasets__virtual",
    ].flatMap((table) => {
      return ([401, 403] as const).map((status) => {
        return { table, status };
      });
    }),
  )(
    "ends access to every dataset when $status answers the workspace's $table",
    async ({ table, status }) => {
      const { access } = await _publishRefusing({ table, status });

      expect(access).toEqual({ dataset: false, sibling: false });
    },
  );
});

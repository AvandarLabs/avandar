/**
 * Integration tests for which access ends when the server refuses a read that
 * plans a publish. Every request is sent by a real Supabase client. Only the
 * network, the session, and the queries of a map's layers are stubbed.
 */

import { createClient } from "@supabase/supabase-js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GoogleDriveError } from "$/connectors/googleSheets/GoogleDriveClient/GoogleDriveError";
import { AvaMapConfig } from "$/models/AvaMap/AvaMapConfig/AvaMapConfig";
import { AvaMapConfigSchema } from "$/models/AvaMap/AvaMapConfig/AvaMapConfigSchema/AvaMapConfigSchema";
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
import { createQueryableLayer } from "@/views/GisApp/layers/useMapLayersData/useMapLayersData.fixtures";

const { fetchMock, runQueryMock } = vi.hoisted(() => {
  return { fetchMock: vi.fn<typeof fetch>(), runQueryMock: vi.fn() };
});

vi.mock("@/clients/qetl/WorkspaceQuerySession/WorkspaceQuerySession", () => {
  return { WorkspaceQuerySession: { runQuery: runQueryMock } };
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

/** A public map of the located dataset, whose one layer queries its rows. */
const MAP_ROW = {
  id: "00000000-0000-4000-8000-0000000000f5",
  workspace_id: LOCATED_WORKSPACE_ID,
  owner_id: LOCATED_USER_ID,
  owner_profile_id: "00000000-0000-4000-8000-000000000010",
  name: "Coverage",
  description: null,
  slug: null,
  is_public: false,
  is_restricted: false,
  created_at: ROW_TIMESTAMP,
  updated_at: ROW_TIMESTAMP,
  config: AvaMapConfigSchema.toJson({
    ...AvaMapConfig.makeEmpty(),
    layers: [createQueryableLayer()],
  }),
};

const MAP_DASHBOARD_ROW = {
  ...DASHBOARD_ROW,
  config: {
    root: {},
    content: [{ type: "Map", props: { id: "map", mapId: MAP_ROW.id } }],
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

/**
 * Publishes a dashboard that shows one map with no limits, and tells how many
 * sessions it ended and whether access to another dataset is left. Every
 * request is answered, except to the refused table.
 */
async function _publishMap(
  refusal: Readonly<{ table: string; status: 401 | 403 }> = {
    table: "no table",
    status: 401,
  },
) {
  const siblingTicket = captureCatalogTestTicket(OTHER_DATASET_ID);
  const generation = LocationReadScope.getSessionGeneration();
  fetchMock.mockImplementation(
    makeRefusingFetch({
      resource: refusal.table,
      answer: { status: refusal.status, body: { message: "Refused" } },
      rowsByTable: {
        dashboards: [MAP_DASHBOARD_ROW],
        maps: [MAP_ROW],
        rpc_maps__get_or_create_jitter_salt: ["salt"],
      },
    }),
  );
  const error = await settleWithRetries(
    DashboardClient.publishDashboard({
      dashboardId: DASHBOARD_ID,
      visibility: "public",
    }),
  );
  return {
    error,
    sessionsEnded: LocationReadScope.getSessionGeneration() - generation,
    isSiblingAccessCurrent: LocationReadScope.isCurrent(siblingTicket),
  };
}

beforeEach(() => {
  fetchMock.mockReset();
  runQueryMock.mockReset();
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

describe("a published map", () => {
  it("keeps the session when Google refuses its own grant to a layer's query", async () => {
    const googleError = new GoogleDriveError({
      code: "google-auth-expired",
      status: 401,
    });
    runQueryMock.mockRejectedValue(googleError);

    const { error, sessionsEnded } = await _publishMap();

    expect(runQueryMock).toHaveBeenCalledTimes(1);
    expect(error).toBe(googleError);
    expect(sessionsEnded).toBe(0);
  });

  it.each(["maps", "datasets", "dataset_columns"])(
    "ends the session once when its read of %s is answered 401",
    async (table) => {
      const { error, sessionsEnded } = await _publishMap({
        table,
        status: 401,
      });

      expect(error).toMatchObject({ cause: { status: 401 } });
      expect(sessionsEnded).toBe(1);
    },
  );

  it.each([
    "datasets",
    "dataset_columns",
    "concept_attributes",
    "datasets__virtual",
  ])(
    "ends access to every dataset when the workspace's %s is answered 403",
    async (table) => {
      const { error, sessionsEnded, isSiblingAccessCurrent } =
        await _publishMap({ table, status: 403 });

      expect(error).toMatchObject({ cause: { status: 403 } });
      expect(sessionsEnded).toBe(0);
      expect(isSiblingAccessCurrent).toBe(false);
    },
  );
});

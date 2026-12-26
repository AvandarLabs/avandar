import {
  createWebLogger,
} from "@avandar/logger";
import {
  afterEach,
  beforeEach,
  vi,
} from "vitest";
import {
  AvaSupabase,
} from "$/db/supabase/AvaSupabase";
import {
  DashboardParsers,
} from "$/models/Dashboard/DashboardParsers";
import {
  QueryColumn,
} from "$/models/queries/QueryColumn/QueryColumn";
import {
  createMapPublicationFixture,
} from "./mapPublication.fixtures";
import type {
  AvaMap,
} from "$/models/AvaMap/AvaMap";
import type {
  Dashboard,
} from "$/models/Dashboard/Dashboard";
import type {
  PublishSettings,
} from "$/models/DataPage/publishing/PublishSettings/PublishSettings";
import type {
  DashboardMutationContext,
} from "@/clients/dashboards/DashboardClient/DashboardClient.types";
import {
  getMapMock,
  getSaltMock,
  getDatasetsMock,
  getColumnsMock,
  getAttributesMock,
  getMappingsMock,
  getVirtualDatasetsMock,
  uploadMock,
  claimMock,
  commitMock,
  operations,
} from "./dashboardMapPublicationMocks";




/** Shared values and setup for publication tests. */
export const fixture = createMapPublicationFixture();
/** Shared values and setup for publication tests. */
export const { dataset, dashboard } = fixture;
/** Shared values and setup for publication tests. */
export const columns = fixture.datasetColumns.map(QueryColumn.makeFromDatasetColumn);
/** Shared values and setup for publication tests. */
export const savedMap: AvaMap.T = {
  ...fixture.map,
  config: {
    ...fixture.map.config,
    view: { ...fixture.map.config.view, zoom: 7.6, center: [-97.5, 33.2] },
    layers: [
      {
        ...fixture.layer,
        geoBinding: {
          type: "latLngColumns",
          latitude: columns[0]!.id,
          longitude: columns[1]!.id,
        },
        popup: { columnIds: [columns[2]!.id], action: undefined },
        source: {
          ...fixture.layer.source,
          sourceColumns: columns,
          queryColumns: columns,
          filters: {
            type: "group",
            combinator: "AND",
            rules: [
              {
                type: "rule",
                columnId: columns[2]!.id,
                operator: "=",
                value: "Open",
              },
            ],
          },
        },
      },
    ],
  },
};
/** Shared values and setup for publication tests. */
export const settings: PublishSettings.T = {
  version: 1,
  slices: {
    [dataset.id]: {
      mode: "custom",
      columns: ["lat", "lon", "notes"],
      rowFilters: [],
    },
  },
};
/** Shared values and setup for publication tests. */
export const revision = "88888888-8888-4888-8888-888888888888";
/** Shared values and setup for publication tests. */
export const saveSettings = vi.fn<DashboardMutationContext["savePublishSettings"]>();
/** Shared values and setup for publication tests. */
export const context: DashboardMutationContext = {
  clientLogger: createWebLogger({ enabled: false }),
  dbClient: AvaSupabase.db(),
  parsers: DashboardParsers,
  getDashboardById: async () => {
    return dashboard;
  },
  getPublishSettings: async () => {
    return { settings, updatedAt: "2026-12-25T00:00:00Z" };
  },
  savePublishSettings: saveSettings,
  validateDashboardSlug: async () => {
    return { isValid: true };
  },
};

beforeEach(() => {
  vi.clearAllMocks();
  operations.length = 0;
  getMapMock.mockResolvedValue(savedMap);
  getSaltMock.mockResolvedValue("map-salt");
  getDatasetsMock.mockResolvedValue([dataset]);
  getColumnsMock.mockResolvedValue(fixture.datasetColumns);
  getAttributesMock.mockResolvedValue([]);
  getMappingsMock.mockResolvedValue([]);
  getVirtualDatasetsMock.mockResolvedValue([]);
  claimMock.mockImplementation(
    async ({ dashboard: current }: { dashboard: Dashboard.T }) => {
      operations.push("claim");
      return {
        ...current,
        snapshotTransitionKind: "publish",
        snapshotTransitionRevision: revision,
      };
    },
  );
  commitMock.mockImplementation(
    async ({
      dashboard: current,
      updateModel,
    }: {
      dashboard: Dashboard.T;
      updateModel: Partial<Dashboard.T>;
    }) => {
      operations.push("commit");
      return { ...current, ...updateModel };
    },
  );
  saveSettings.mockImplementation(async (options) => {
    operations.push("save");
    return { settings: options.settings, updatedAt: "2026-12-26T00:00:00Z" };
  });
  uploadMock.mockImplementation(async () => {
    operations.push("upload");
    return { error: null };
  });
});

afterEach(() => {
  vi.restoreAllMocks();
});

await vi.hoisted(async () => {
  await import("./dashboardMapPublicationMocks");
});

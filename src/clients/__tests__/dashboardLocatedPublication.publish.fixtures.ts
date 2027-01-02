/** Publishing one dashboard, and breaking a location source it reads. */
import { createWebLogger } from "@avandar/logger";
import { AvaSupabase } from "$/db/supabase/AvaSupabase";
import { DashboardParsers } from "$/models/Dashboard/DashboardParsers";
import {
  OUTER_ID,
  SIBLING_ID,
} from "@/clients/__tests__/dashboardLocatedPublication.fixtures";
import { locatedPublicationMocks as mocks } from "@/clients/__tests__/dashboardLocatedPublication.mocks";
import {
  DASHBOARD,
  DASHBOARD_ID,
  PREVIOUS_REVISION,
} from "@/clients/dashboards/DashboardClient/__tests__/dashboardTransitionConstants";
import { publishDashboard } from "@/clients/dashboards/DashboardClient/publishDashboard";
import {
  LOCATED_DATASET_ID,
  LOCATED_WORKSPACE_ID,
  makeLocationSettingsForTest,
} from "@/clients/qetl/QueryMediator/__tests__/datasetLocations.fixtures";
import type { AvaMap } from "$/models/AvaMap/AvaMap";
import type { Dashboard } from "$/models/Dashboard/Dashboard";
import type { PublishSettings } from "$/models/DataPage/publishing/PublishSettings/PublishSettings";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { DashboardMutationContext } from "@/clients/dashboards/DashboardClient/DashboardClient.types";

const BROKEN_COLUMN_ID =
  "33333333-3333-4333-8333-3333333333ff" as DatasetColumn.Id;

type PublishOptions = Readonly<{
  settings: PublishSettings.T;
  isRepublish?: boolean;
  datasetIds?: readonly Dataset.Id[];
  mapIds?: readonly AvaMap.Id[];
}>;

/**
 * A dashboard with one chart over each dataset, and each map. One that is being
 * republished is already public.
 */
function _makeDashboard({
  datasetIds,
  isRepublish,
  mapIds,
}: Readonly<{
  datasetIds: readonly Dataset.Id[];
  isRepublish: boolean;
  mapIds: readonly AvaMap.Id[];
}>): Dashboard.T {
  return {
    ...DASHBOARD,
    ...(isRepublish
      ? { visibility: "public", snapshotRevision: PREVIOUS_REVISION }
      : {}),
    workspaceId: LOCATED_WORKSPACE_ID,
    config: {
      root: {},
      content: [
        ...datasetIds.map((id, index) => {
          return {
            type: "DataViz",
            props: {
              id: `tile-${index}`,
              nlQuery: { rawSql: `SELECT * FROM "${id}"` },
            },
          };
        }),
        ...mapIds.map((mapId, index) => {
          return { type: "Map", props: { id: `map-${index}`, mapId } };
        }),
      ],
    },
  };
}

function _makePublishContext({
  dashboard,
  settings,
}: Readonly<{
  dashboard: Dashboard.T;
  settings: PublishSettings.T;
}>): DashboardMutationContext {
  return {
    clientLogger: createWebLogger({ enabled: false }),
    dbClient: AvaSupabase.db(),
    parsers: DashboardParsers,
    getDashboardById: async () => {
      await mocks.dashboard();
      return dashboard;
    },
    validateDashboardSlug: async () => {
      await mocks.slug();
      return { isValid: true };
    },
    getPublishSettings: async () => {
      await mocks.publishSettings();
      return { settings, updatedAt: undefined };
    },
    savePublishSettings: async (saved: { settings: PublishSettings.T }) => {
      return {
        settings: saved.settings,
        updatedAt: "2026-12-26T00:00:00Z",
      };
    },
  };
}

/** Publishes a public dashboard with one chart per dataset, and any maps. */
export async function _publish(options: PublishOptions): Promise<Dashboard.T> {
  const dashboard = _makeDashboard({
    datasetIds: options.datasetIds ?? [OUTER_ID, SIBLING_ID],
    isRepublish: options.isRepublish ?? false,
    mapIds: options.mapIds ?? [],
  });
  return await publishDashboard({
    context: _makePublishContext({ dashboard, settings: options.settings }),
    params: {
      dashboardId: DASHBOARD_ID,
      visibility: "public",
      ...(options.isRepublish
        ? {}
        : {
            publishSettings: {
              settings: options.settings,
              expectedUpdatedAt: undefined,
            },
          }),
    },
  });
}

type FailureMode =
  | "settings read"
  | "found rows read"
  | "broken input binding"
  | "broken output binding";

/** Makes one part of the located dataset's source fail. */
export function _breakLocationSource(mode: FailureMode): void {
  const fail = async (): Promise<never> => {
    throw new Error("unavailable");
  };
  if (mode === "settings read") {
    mocks.locationSettings.mockImplementation(
      async ({ datasetId }: { datasetId: Dataset.Id }) => {
        return datasetId === LOCATED_DATASET_ID ? await fail() : undefined;
      },
    );
  } else if (mode === "found rows read") {
    mocks.foundLocations.mockImplementation(fail);
  } else {
    const broken = {
      ...makeLocationSettingsForTest(),
      ...(mode === "broken input binding"
        ? { addressColumnIds: [BROKEN_COLUMN_ID] }
        : { latitudeColumnId: BROKEN_COLUMN_ID }),
    };
    mocks.locationSettings.mockImplementation(
      async ({ datasetId }: { datasetId: Dataset.Id }) => {
        return datasetId === LOCATED_DATASET_ID ? broken : undefined;
      },
    );
  }
}

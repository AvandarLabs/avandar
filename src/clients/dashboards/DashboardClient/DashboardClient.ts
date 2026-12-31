import { omit } from "@avandar/utils";
import { DashboardParsers } from "$/models/Dashboard/DashboardParsers/DashboardParsers";
import { createRdbCrudClient } from "$/RdbCrudClient/createRdbCrudClient";
import { APIClient } from "@/clients/APIClient";
import { publishDashboard } from "@/clients/dashboards/DashboardClient/publishDashboard";
import {
  fullDeleteDashboard,
  unpublishDashboard,
} from "@/clients/dashboards/DashboardClient/unpublishDashboard";
import { PublishSettingsClient } from "@/clients/dashboards/PublishSettingsClient/PublishSettingsClient";
import { createUsableServiceClient } from "@/utils/createUsableServiceClient";
import type { Dashboard } from "$/models/Dashboard/Dashboard";
import type {
  DashboardMutationConfig,
  DashboardMutationContext,
  DashboardMutations,
  PublishDashboardParams,
} from "@/clients/dashboards/DashboardClient/DashboardClient.types";
import type { PublishedVisibility } from "@/clients/storage/PublicDatasetParquetStorageClient/SnapshotStorageUtils/SnapshotStorageUtils";
import type { DashboardSlugValidationFailure } from "@sbfn/dashboards/DashboardsRoutes/DashboardsRoutes.types";

async function _validateDashboardSlug(
  options: Readonly<{
    config: DashboardMutationConfig;
    dashboardId?: Dashboard.Id;
    slug: string;
    visibility: PublishedVisibility;
  }>,
): Promise<{ isValid: true } | DashboardSlugValidationFailure> {
  const logger = options.config.clientLogger.appendName(
    "validateDashboardSlug",
  );
  logger.log("Checking dashboard slug availability", options);
  return APIClient.post({
    route: "dashboards/validate-slug",
    body: {
      slug: options.slug,
      dashboardId: options.dashboardId,
      visibility: options.visibility,
    },
  });
}

function _createDashboardMutationContext(
  config: Readonly<DashboardMutationConfig>,
): DashboardMutationContext {
  // The reads are resolved lazily through the exported client so the mutation
  // units never have to import the client they are wired into.
  return {
    ...config,
    getDashboardById: async (dashboardId) => {
      return await DashboardClient.getById({ id: dashboardId });
    },
    getPublishSettings: async (dashboardId) => {
      return await PublishSettingsClient.getPublishSettings({ dashboardId });
    },
    savePublishSettings: async (options) => {
      return await PublishSettingsClient.savePublishSettings(options);
    },
    validateDashboardSlug: async (options) => {
      return await DashboardClient.validateDashboardSlug(options);
    },
  };
}

function _createDashboardMutations(
  config: Readonly<DashboardMutationConfig>,
): DashboardMutations {
  const context = _createDashboardMutationContext(config);
  return {
    publishDashboard: async (
      params: Readonly<PublishDashboardParams>,
    ): Promise<Dashboard.T> => {
      return await publishDashboard({ context, params });
    },
    validateDashboardSlug: async (
      options: Readonly<{
        slug: string;
        visibility: PublishedVisibility;
        dashboardId?: Dashboard.Id;
      }>,
    ): Promise<{ isValid: true } | DashboardSlugValidationFailure> => {
      return await _validateDashboardSlug({ config, ...options });
    },
    unpublishDashboard: async (
      params: Readonly<{ dashboardId: Dashboard.Id }>,
    ): Promise<Dashboard.T> => {
      return await unpublishDashboard({
        context,
        dashboardId: params.dashboardId,
      });
    },
    fullDelete: async (
      params: Readonly<{ id: Dashboard.Id }>,
    ): Promise<void> => {
      await fullDeleteDashboard({ context, dashboardId: params.id });
    },
  };
}

const DashboardCrudClient = createRdbCrudClient({
  modelName: "Dashboard",
  tableName: "dashboards",
  dbTablePrimaryKey: "id",
  parsers: DashboardParsers,
  // dbClient is now injected by createRdbCrudClient; nothing to pass here
  mutations: _createDashboardMutations,
});

const DashboardClientWithRawDelete = createUsableServiceClient(
  DashboardCrudClient,
  {
    mutationFns: [
      "publishDashboard",
      "unpublishDashboard",
      "validateDashboardSlug",
      "fullDelete",
    ],
  },
);

/** Dashboard client available to dashboard client callers. */
export const DashboardClient = omit(DashboardClientWithRawDelete, [
  "bulkDelete",
  "delete",
  "useBulkDelete",
  "useDelete",
]);

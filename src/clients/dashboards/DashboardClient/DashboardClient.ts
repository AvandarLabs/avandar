import { omit } from "@avandar/utils";
import { DashboardParsers } from "$/models/Dashboard/DashboardParsers";
import { createRdbCrudClient } from "$/RdbCrudClient/createRdbCrudClient";
import { APIClient } from "@/clients/APIClient";
import { publishDashboard } from "@/clients/dashboards/DashboardClient/publishDashboard";
import {
  fullDeleteDashboard,
  unpublishDashboard,
} from "@/clients/dashboards/DashboardClient/unpublishDashboard";
import { PublishSettingsClient } from "@/clients/dashboards/PublishSettingsClient/PublishSettingsClient";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { AppUpdateWait } from "@/lib/offline/AppUpdateWait/AppUpdateWait";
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
  // units never have to import the client they are wired into. Neither row is
  // about a dataset, so a refusal can end the session but no dataset's access.
  return {
    ...config,
    getDashboardById: async (dashboardId) => {
      return await LocationReadScope.runRefusableRead({
        datasetIds: [],
        read: () => {
          return DashboardClient.getById({ id: dashboardId });
        },
      });
    },
    getPublishSettings: async (dashboardId) => {
      return await LocationReadScope.runRefusableRead({
        datasetIds: [],
        read: () => {
          return PublishSettingsClient.getPublishSettings({ dashboardId });
        },
      });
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

function _withUpdateErrorReporting<Args extends readonly unknown[], Result>(
  fn: (...args: Args) => Promise<Result>,
): (...args: Args) => Promise<Result> {
  return async (...args: Args): Promise<Result> => {
    try {
      return await fn(...args);
    } catch (error) {
      AppUpdateWait.reportError(error);
      throw error;
    }
  };
}

const DashboardCrudClientWithUpdateReporting: typeof DashboardCrudClient = {
  ...DashboardCrudClient,
  getById: _withUpdateErrorReporting(DashboardCrudClient.getById),
  getCount: _withUpdateErrorReporting(DashboardCrudClient.getCount),
  getPage: _withUpdateErrorReporting(DashboardCrudClient.getPage),
  getAll: _withUpdateErrorReporting(DashboardCrudClient.getAll),
  getOne: _withUpdateErrorReporting(DashboardCrudClient.getOne),
  insert: _withUpdateErrorReporting(DashboardCrudClient.insert),
  bulkInsert: _withUpdateErrorReporting(DashboardCrudClient.bulkInsert),
  update: _withUpdateErrorReporting(DashboardCrudClient.update),
  publishDashboard: _withUpdateErrorReporting(
    DashboardCrudClient.publishDashboard,
  ),
  unpublishDashboard: _withUpdateErrorReporting(
    DashboardCrudClient.unpublishDashboard,
  ),
  validateDashboardSlug: _withUpdateErrorReporting(
    DashboardCrudClient.validateDashboardSlug,
  ),
  fullDelete: _withUpdateErrorReporting(DashboardCrudClient.fullDelete),
};

const DashboardClientWithRawDelete = createUsableServiceClient(
  DashboardCrudClientWithUpdateReporting,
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

import { omit } from "@avandar/utils";
import { DataPageParsers } from "$/models/DataPage/DataPageParsers";
import { createRdbCrudClient } from "$/RdbCrudClient/createRdbCrudClient";
import { APIClient } from "@/clients/APIClient";
import { publishDataPage } from "@/clients/dataPages/DataPageClient/publishDataPage";
import {
  fullDeleteDataPage,
  unpublishDataPage,
} from "@/clients/dataPages/DataPageClient/unpublishDataPage";
import { PublishSettingsClient } from "@/clients/dataPages/PublishSettingsClient/PublishSettingsClient";
import { AppUpdateWait } from "@/lib/offline/AppUpdateWait/AppUpdateWait";
import { createUsableServiceClient } from "@/utils/createUsableServiceClient";
import type { DataPage } from "$/models/DataPage/DataPage";
import type {
  DataPageMutationConfig,
  DataPageMutationContext,
  DataPageMutations,
  PublishDataPageParams,
} from "@/clients/dataPages/DataPageClient/DataPageClient.types";
import type { PublishedVisibility } from "@/clients/storage/PublicDatasetParquetStorageClient/SnapshotStorageUtils/SnapshotStorageUtils";
import type { DataPageSlugValidationFailure } from "@sbfn/data-pages/DataPagesRoutes/DataPagesRoutes.types";

async function _validateDataPageSlug(
  options: Readonly<{
    config: DataPageMutationConfig;
    dataPageId?: DataPage.Id;
    slug: string;
    visibility: PublishedVisibility;
  }>,
): Promise<{ isValid: true } | DataPageSlugValidationFailure> {
  const logger = options.config.clientLogger.appendName(
    "validateDataPageSlug",
  );
  logger.log("Checking dashboard slug availability", options);
  return APIClient.post({
    route: "data-pages/validate-slug",
    body: {
      slug: options.slug,
      dataPageId: options.dataPageId,
      visibility: options.visibility,
    },
  });
}

function _createDataPageMutationContext(
  config: Readonly<DataPageMutationConfig>,
): DataPageMutationContext {
  // The reads are resolved lazily through the exported client so the mutation
  // units never have to import the client they are wired into.
  return {
    ...config,
    getDataPageById: async (dataPageId) => {
      return await DataPageClient.getById({ id: dataPageId });
    },
    getPublishSettings: async (dataPageId) => {
      return await PublishSettingsClient.getPublishSettings({ dataPageId });
    },
    savePublishSettings: async (options) => {
      return await PublishSettingsClient.savePublishSettings(options);
    },
    validateDataPageSlug: async (options) => {
      return await DataPageClient.validateDataPageSlug(options);
    },
  };
}

function _createDataPageMutations(
  config: Readonly<DataPageMutationConfig>,
): DataPageMutations {
  const context = _createDataPageMutationContext(config);
  return {
    publishDataPage: async (
      params: Readonly<PublishDataPageParams>,
    ): Promise<DataPage.T> => {
      return await publishDataPage({ context, params });
    },
    validateDataPageSlug: async (
      options: Readonly<{
        slug: string;
        visibility: PublishedVisibility;
        dataPageId?: DataPage.Id;
      }>,
    ): Promise<{ isValid: true } | DataPageSlugValidationFailure> => {
      return await _validateDataPageSlug({ config, ...options });
    },
    unpublishDataPage: async (
      params: Readonly<{ dataPageId: DataPage.Id }>,
    ): Promise<DataPage.T> => {
      return await unpublishDataPage({
        context,
        dataPageId: params.dataPageId,
      });
    },
    fullDelete: async (
      params: Readonly<{ id: DataPage.Id }>,
    ): Promise<void> => {
      await fullDeleteDataPage({ context, dataPageId: params.id });
    },
  };
}

const DataPageCrudClient = createRdbCrudClient({
  modelName: "DataPage",
  tableName: "data_pages",
  dbTablePrimaryKey: "id",
  parsers: DataPageParsers,
  // dbClient is now injected by createRdbCrudClient; nothing to pass here
  mutations: _createDataPageMutations,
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

const DataPageCrudClientWithUpdateReporting: typeof DataPageCrudClient = {
  ...DataPageCrudClient,
  getById: _withUpdateErrorReporting(DataPageCrudClient.getById),
  getCount: _withUpdateErrorReporting(DataPageCrudClient.getCount),
  getPage: _withUpdateErrorReporting(DataPageCrudClient.getPage),
  getAll: _withUpdateErrorReporting(DataPageCrudClient.getAll),
  getOne: _withUpdateErrorReporting(DataPageCrudClient.getOne),
  insert: _withUpdateErrorReporting(DataPageCrudClient.insert),
  bulkInsert: _withUpdateErrorReporting(DataPageCrudClient.bulkInsert),
  update: _withUpdateErrorReporting(DataPageCrudClient.update),
  publishDataPage: _withUpdateErrorReporting(
    DataPageCrudClient.publishDataPage,
  ),
  unpublishDataPage: _withUpdateErrorReporting(
    DataPageCrudClient.unpublishDataPage,
  ),
  validateDataPageSlug: _withUpdateErrorReporting(
    DataPageCrudClient.validateDataPageSlug,
  ),
  fullDelete: _withUpdateErrorReporting(DataPageCrudClient.fullDelete),
};

const DataPageClientWithRawDelete = createUsableServiceClient(
  DataPageCrudClientWithUpdateReporting,
  {
    mutationFns: [
      "publishDataPage",
      "unpublishDataPage",
      "validateDataPageSlug",
      "fullDelete",
    ],
  },
);

/** Data page client available to data page client callers. */
export const DataPageClient = omit(DataPageClientWithRawDelete, [
  "bulkDelete",
  "delete",
  "useBulkDelete",
  "useDelete",
]);

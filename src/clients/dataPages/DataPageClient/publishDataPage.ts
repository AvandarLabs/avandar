import { assertIsDefined } from "@avandar/utils";
import { PublishSettings } from "$/models/DataPage/publishing/PublishSettings/PublishSettings";
import { loadPublishDatasetInputs } from "@/clients/dataPages/DataPageClient/dataPageSnapshotHelpers/dataPageMapReadHelpers";
import {
  prepareMapSnapshots,
  uploadMapSnapshots,
} from "@/clients/dataPages/DataPageClient/dataPageSnapshotHelpers/dataPageMapSnapshots";
import {
  preparePublishSnapshot,
  uploadPreparedSnapshots,
} from "@/clients/dataPages/DataPageClient/dataPageSnapshotHelpers/dataPagePublishSnapshots/dataPagePublishSnapshots";
import {
  abortPublishTransition,
  CLEAR_SNAPSHOT_TRANSITION,
  createTransitionClaim,
  deletePriorSnapshotBestEffort,
  recoverTransition,
  updateDataPageModelIfUnchanged,
} from "@/clients/dataPages/DataPageClient/dataPageSnapshotHelpers/dataPageSnapshotTransitions";
import { PublishBlockedError } from "@/clients/dataPages/DataPageClient/PublishBlockedError";
import {
  hasMatchingEffectivePlan,
  isDeepEqual,
} from "@/clients/dataPages/DataPageClient/publishPlanComparisonHelpers";
import { PublishPreviewStaleError } from "@/clients/dataPages/DataPageClient/PublishPreviewStaleError";
import { DataPageSnapshotTransition } from "@/clients/dataPages/DataPageSnapshotTransition/DataPageSnapshotTransition";
import { PublishSettingsUnreadableError } from "@/clients/dataPages/PublishSettingsClient/PublishSettingsUnreadableError";
import { PublicDatasetParquetStorageClient } from "@/clients/storage/PublicDatasetParquetStorageClient/PublicDatasetParquetStorageClient";
import type { DataPage } from "$/models/DataPage/DataPage";
import type {
  DataPageMutationContext,
  PreparedPublishSnapshot,
  PublishCommitOptions,
  PublishDataPageParams,
  StagePublishSnapshotOptions,
} from "@/clients/dataPages/DataPageClient/DataPageClient.types";
import type { MapSnapshot } from "@/clients/maps/MapSnapshot/MapSnapshot.types";
import type { SnapshotBucketName } from "@/clients/storage/PublicDatasetParquetStorageClient/SnapshotStorageUtils/SnapshotStorageUtils";
import type { ILogger } from "@avandar/logger";

function _getPublishUpdateModel(
  options: Readonly<{
    params: PublishDataPageParams;
    snapshotRevision: string;
  }>,
): Partial<DataPage.T> {
  const { params, snapshotRevision } = options;
  return {
    visibility: params.visibility,
    snapshotRevision,
    ...CLEAR_SNAPSHOT_TRANSITION,
    ...(params.slug
      ? { slug: params.slug.action === "set" ? params.slug.value : undefined }
      : {}),
  };
}
async function _getDataPageForPublish(
  options: Readonly<{
    context: DataPageMutationContext;
    dataPageId: DataPage.Id;
    logger: ILogger;
  }>,
): Promise<DataPage.T> {
  const dataPage = await options.context.getDataPageById(options.dataPageId);
  assertIsDefined(dataPage, { name: "data page" });
  if (dataPage.snapshotTransitionKind === undefined) {
    return dataPage;
  }
  const recoveredDataPage = await recoverTransition({ ...options, dataPage });
  assertIsDefined(recoveredDataPage, { name: "data page" });
  return recoveredDataPage;
}
async function _validatePublishSlug({
  context,
  dataPage,
  params,
}: Readonly<{
  context: DataPageMutationContext;
  dataPage: DataPage.T;
  params: PublishDataPageParams;
}>): Promise<void> {
  const slugToValidate =
    params.slug?.action === "set"
      ? params.slug.value
      : params.slug?.action === "clear"
        ? undefined
        : dataPage.slug;
  if (slugToValidate === undefined) {
    return;
  }
  const slugCheck = await context.validateDataPageSlug({
    slug: slugToValidate,
    visibility: params.visibility,
    dataPageId: params.dataPageId,
  });
  if (!slugCheck.isValid) {
    throw new Error(
      `Cannot publish: the custom URL "${slugToValidate}" is not available (${slugCheck.reason}).`,
    );
  }
}
async function _savePublishSettingsIfProvided({
  context,
  params,
  settings,
}: Readonly<{
  context: DataPageMutationContext;
  params: PublishDataPageParams;
  settings: PublishSettings.T;
}>): Promise<void> {
  if (!params.publishSettings) {
    return;
  }
  const { expectedUpdatedAt, onSaved } = params.publishSettings;
  const saved = await context.savePublishSettings({
    dataPageId: params.dataPageId,
    settings,
    expectedUpdatedAt,
  });
  onSaved?.(saved);
}
async function _getPublishSettings({
  context,
  params,
}: Readonly<{
  context: DataPageMutationContext;
  params: PublishDataPageParams;
}>): Promise<PublishSettings.T> {
  const { settings } =
    params.publishSettings ??
    (await context.getPublishSettings(params.dataPageId));
  if (params.publishSettings !== undefined) {
    const parsed = PublishSettings.fromJson(settings);
    if (parsed.status === "unreadable") {
      throw new PublishSettingsUnreadableError(parsed.reason);
    }
  }
  return settings;
}
async function _prepareDataPageSnapshots(
  options: Readonly<{
    dataPage: DataPage.T;
    settings: PublishSettings.T;
    visibility: PublishDataPageParams["visibility"];
    reviewedPublish?: PublishDataPageParams["reviewedPublish"];
  }>,
): Promise<{
  prepared: PreparedPublishSnapshot;
  mapSnapshots: MapSnapshot[];
}> {
  const { dataPage, settings, visibility } = options;
  const mapInputs = PublishSettings.hasLimits(settings)
    ? await loadPublishDatasetInputs({ dataPage, visibility })
    : undefined;
  const prepared = await preparePublishSnapshot({
    dataPage,
    settings,
    maps: mapInputs?.maps ?? [],
    derivedDatasets: mapInputs?.derivedDatasets ?? [],
    workspaceDatasets: mapInputs?.datasets,
    workspaceDatasetColumns: mapInputs?.datasetColumns,
  });
  if (
    options.reviewedPublish &&
    !hasMatchingEffectivePlan({
      current: prepared.plan,
      reviewed: options.reviewedPublish.plan,
    })
  ) {
    throw new PublishPreviewStaleError(dataPage.id);
  }
  // Compiled before the claim, so a map that cannot be published stops the
  // whole publish with nothing staged and nothing to abort.
  const mapSnapshots = await prepareMapSnapshots({
    dataPage,
    visibility,
    ...(mapInputs
      ? { inputsByMapId: mapInputs.inputsByMapId, publishSettings: settings }
      : {}),
  });
  return { prepared, mapSnapshots };
}
function _assertFreshReviewedConfig({
  dataPage,
  params,
}: Readonly<{
  dataPage: DataPage.T;
  params: PublishDataPageParams;
}>): void {
  if (
    params.reviewedPublish &&
    !isDeepEqual({
      left: dataPage.config,
      right: params.reviewedPublish.dataPageConfig,
    })
  ) {
    throw new PublishPreviewStaleError(params.dataPageId);
  }
}
async function _prepareDataPageForPublish({
  context,
  logger,
  params,
}: Readonly<{
  context: DataPageMutationContext;
  logger: ILogger;
  params: PublishDataPageParams;
}>): Promise<{
  dataPage: DataPage.T;
  prepared: PreparedPublishSnapshot;
  uploadBucket: SnapshotBucketName;
  mapSnapshots: MapSnapshot[];
}> {
  const dataPage = await _getDataPageForPublish({
    context,
    dataPageId: params.dataPageId,
    logger,
  });
  _assertFreshReviewedConfig({ dataPage, params });
  await _validatePublishSlug({ context, dataPage, params });
  const settings = await _getPublishSettings({ context, params });
  const { prepared, mapSnapshots } = await _prepareDataPageSnapshots({
    dataPage,
    settings,
    visibility: params.visibility,
    reviewedPublish: params.reviewedPublish,
  });
  await _savePublishSettingsIfProvided({ context, params, settings });
  const { uploadBucket } =
    DataPageSnapshotTransition.makeSnapshotTransitionPlanFromVisibility(
      params.visibility,
    );
  return { dataPage, prepared, uploadBucket, mapSnapshots };
}
async function _abortStagedPublishSnapshot(
  options: Readonly<{
    context: DataPageMutationContext;
    dataPage: DataPage.T;
    error: unknown;
    logger: ILogger;
  }>,
): Promise<void> {
  try {
    await abortPublishTransition(options);
  } catch (abortError: unknown) {
    if (!(options.error instanceof PublishBlockedError)) {
      throw abortError;
    }
    options.logger.warn(
      "Staged snapshot rollback failed after publication stopped",
      {
        dataPageId: options.dataPage.id,
        snapshotRevision: options.dataPage.snapshotTransitionRevision,
        error: abortError,
      },
    );
  }
}
async function _stagePublishSnapshot(
  options: Readonly<
    StagePublishSnapshotOptions & {
      context: DataPageMutationContext;
      mapSnapshots: readonly MapSnapshot[];
    }
  >,
): Promise<{ claimedDataPage: DataPage.T; snapshotRevision: string }> {
  const { bucket, context, dataPage, logger, mapSnapshots, prepared } =
    options;
  const claimedDataPage = await createTransitionClaim({
    context,
    dataPage,
    kind: "publish",
    targetVisibility: options.visibility,
  });
  assertIsDefined(claimedDataPage.snapshotTransitionRevision, {
    name: "snapshotTransitionRevision",
  });
  const snapshotRevision = claimedDataPage.snapshotTransitionRevision;
  try {
    await uploadPreparedSnapshots({ ...options, snapshotRevision });
    await uploadMapSnapshots({
      bucket,
      dataPageId: dataPage.id,
      snapshotRevision,
      mapSnapshots,
    });
    await PublicDatasetParquetStorageClient.reconcileDatasetsForDataPage({
      bucket,
      dataPageId: dataPage.id,
      snapshotRevision,
      datasetIds: prepared.datasetIds,
    });
  } catch (error: unknown) {
    await _abortStagedPublishSnapshot({
      context,
      dataPage: claimedDataPage,
      error,
      logger,
    });
    throw error;
  }
  return { claimedDataPage, snapshotRevision };
}
async function _getPublishOutcomeAfterError(
  options: Readonly<
    PublishCommitOptions & {
      context: DataPageMutationContext;
      error: unknown;
    }
  >,
): Promise<DataPage.T> {
  const currentDataPage = await (async () => {
    try {
      return await options.context.getDataPageById(options.dataPageId);
    } catch (readError: unknown) {
      options.logger.warn("Publication commit outcome could not be verified", {
        dataPageId: options.dataPageId,
        error: readError,
        snapshotRevision: options.snapshotRevision,
      });
      throw options.error;
    }
  })();
  if (
    currentDataPage?.snapshotTransitionKind === "publish" &&
    currentDataPage.snapshotTransitionRevision === options.snapshotRevision
  ) {
    await abortPublishTransition({
      context: options.context,
      dataPage: currentDataPage,
      logger: options.logger,
    });
  }
  if (
    currentDataPage?.snapshotRevision === options.snapshotRevision &&
    currentDataPage.visibility === options.visibility &&
    currentDataPage.snapshotTransitionKind === undefined
  ) {
    return currentDataPage;
  }
  throw options.error;
}
async function _commitPublishTransition(
  options: Readonly<
    PublishCommitOptions & { context: DataPageMutationContext }
  >,
): Promise<DataPage.T> {
  const { claimedDataPage: dataPage, context, logger, updateModel } = options;
  try {
    const updatedDataPage = await updateDataPageModelIfUnchanged({
      context,
      dataPage,
      updateModel,
    });
    if (updatedDataPage !== undefined) {
      return updatedDataPage;
    }
  } catch (error: unknown) {
    return await _getPublishOutcomeAfterError({ ...options, error });
  }
  await abortPublishTransition({ context, dataPage, logger });
  throw new Error(
    "Dashboard changed while this publication was being prepared.",
  );
}

/** Publishes a data page by staging a snapshot and committing it atomically. */
export async function publishDataPage(
  options: Readonly<{
    context: DataPageMutationContext;
    params: PublishDataPageParams;
  }>,
): Promise<DataPage.T> {
  const { context, params } = options;
  const logger = context.clientLogger.appendName("publishDataPage");
  const { dataPage, prepared, uploadBucket, mapSnapshots } =
    await _prepareDataPageForPublish({ context, logger, params });
  const { claimedDataPage, snapshotRevision } = await _stagePublishSnapshot({
    bucket: uploadBucket,
    context,
    dataPage,
    logger,
    mapSnapshots,
    prepared,
    visibility: params.visibility,
  });
  const updateModel = _getPublishUpdateModel({ params, snapshotRevision });
  const updatedDataPage = await _commitPublishTransition({
    claimedDataPage,
    context,
    dataPageId: params.dataPageId,
    logger,
    snapshotRevision,
    updateModel,
    visibility: params.visibility,
  });
  await deletePriorSnapshotBestEffort({ dataPage, logger });
  return updatedDataPage;
}

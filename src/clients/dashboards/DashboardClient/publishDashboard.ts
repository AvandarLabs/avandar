import { assertIsDefined } from "@avandar/utils";
import { PublishSettings } from "$/models/DataPage/publishing/PublishSettings/PublishSettings";
import { loadPublishDatasetInputs } from "@/clients/dashboards/DashboardClient/dashboardSnapshotHelpers/dashboardMapReadHelpers";
import {
  prepareMapSnapshots,
  uploadMapSnapshots,
} from "@/clients/dashboards/DashboardClient/dashboardSnapshotHelpers/dashboardMapSnapshots";
import {
  preparePublishSnapshot,
  uploadPreparedSnapshots,
} from "@/clients/dashboards/DashboardClient/dashboardSnapshotHelpers/dashboardPublishSnapshots/dashboardPublishSnapshots";
import {
  abortPublishTransition,
  CLEAR_SNAPSHOT_TRANSITION,
  createTransitionClaim,
  deletePriorSnapshotBestEffort,
  recoverTransition,
  updateDashboardModelIfUnchanged,
} from "@/clients/dashboards/DashboardClient/dashboardSnapshotHelpers/dashboardSnapshotTransitions";
import { PublishBlockedError } from "@/clients/dashboards/DashboardClient/PublishBlockedError";
import {
  hasMatchingEffectivePlan,
  isDeepEqual,
} from "@/clients/dashboards/DashboardClient/publishPlanComparisonHelpers";
import { PublishPreviewStaleError } from "@/clients/dashboards/DashboardClient/PublishPreviewStaleError";
import { DashboardSnapshotTransition } from "@/clients/dashboards/DashboardSnapshotTransition/DashboardSnapshotTransition";
import { PublishSettingsUnreadableError } from "@/clients/dashboards/PublishSettingsClient/PublishSettingsUnreadableError";
import { VirtualDatasetClient } from "@/clients/datasets/source-datasets/VirtualDatasetClient";
import { PublicDatasetParquetStorageClient } from "@/clients/storage/PublicDatasetParquetStorageClient/PublicDatasetParquetStorageClient";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import type { Dashboard } from "$/models/Dashboard/Dashboard";
import type {
  DashboardMutationContext,
  PreparedDashboardPublish,
  PreparedDashboardSnapshots,
  PublishCommitOptions,
  PublishDashboardParams,
  StagePublishSnapshotOptions,
} from "@/clients/dashboards/DashboardClient/DashboardClient.types";
import type { ILogger } from "@avandar/logger";

function _getPublishUpdateModel(
  options: Readonly<{
    params: PublishDashboardParams;
    snapshotRevision: string;
  }>,
): Partial<Dashboard.T> {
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
async function _getDashboardForPublish(
  options: Readonly<{
    context: DashboardMutationContext;
    dashboardId: Dashboard.Id;
    logger: ILogger;
  }>,
): Promise<Dashboard.T> {
  const dashboard = await options.context.getDashboardById(options.dashboardId);
  assertIsDefined(dashboard, { name: "dashboard" });
  if (dashboard.snapshotTransitionKind === undefined) {
    return dashboard;
  }
  const recoveredDashboard = await recoverTransition({ ...options, dashboard });
  assertIsDefined(recoveredDashboard, { name: "dashboard" });
  return recoveredDashboard;
}
async function _validatePublishSlug({
  context,
  dashboard,
  params,
}: Readonly<{
  context: DashboardMutationContext;
  dashboard: Dashboard.T;
  params: PublishDashboardParams;
}>): Promise<void> {
  const slugToValidate =
    params.slug?.action === "set"
      ? params.slug.value
      : params.slug?.action === "clear"
        ? undefined
        : dashboard.slug;
  if (slugToValidate === undefined) {
    return;
  }
  const slugCheck = await context.validateDashboardSlug({
    slug: slugToValidate,
    visibility: params.visibility,
    dashboardId: params.dashboardId,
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
  context: DashboardMutationContext;
  params: PublishDashboardParams;
  settings: PublishSettings.T;
}>): Promise<void> {
  if (!params.publishSettings) {
    return;
  }
  const { expectedUpdatedAt, onSaved } = params.publishSettings;
  const saved = await context.savePublishSettings({
    dashboardId: params.dashboardId,
    settings,
    expectedUpdatedAt,
  });
  onSaved?.(saved);
}
async function _getPublishSettings({
  context,
  params,
}: Readonly<{
  context: DashboardMutationContext;
  params: PublishDashboardParams;
}>): Promise<PublishSettings.T> {
  const { settings } =
    params.publishSettings ??
    (await context.getPublishSettings(params.dashboardId));
  if (params.publishSettings !== undefined) {
    const parsed = PublishSettings.fromJson(settings);
    if (parsed.status === "unreadable") {
      throw new PublishSettingsUnreadableError(parsed.reason);
    }
  }
  return settings;
}
async function _prepareDashboardSnapshots({
  dashboard,
  params: { reviewedPublish, visibility },
  settings,
}: Readonly<{
  dashboard: Dashboard.T;
  params: PublishDashboardParams;
  settings: PublishSettings.T;
}>): Promise<PreparedDashboardSnapshots> {
  // Plan and compile from the virtual datasets' current definitions.
  AvaQueryClient.removeQueries({
    queryKey: [VirtualDatasetClient.getClientName()],
  });
  const mapInputs = PublishSettings.hasLimits(settings)
    ? await loadPublishDatasetInputs({ dashboard, visibility })
    : undefined;
  const prepared = await preparePublishSnapshot({
    dashboard,
    settings,
    maps: mapInputs?.maps ?? [],
    derivedDatasets: mapInputs?.derivedDatasets ?? [],
    workspaceDatasets: mapInputs?.datasets,
    workspaceDatasetColumns: mapInputs?.datasetColumns,
  });
  if (
    reviewedPublish &&
    !hasMatchingEffectivePlan({
      current: prepared.plan,
      reviewed: reviewedPublish.plan,
    })
  ) {
    throw new PublishPreviewStaleError(dashboard.id);
  }
  // Compiled before the claim, so a map that cannot be published stops the
  // whole publish with nothing staged and nothing to abort.
  const mapSourceAssertions: Array<() => void> = [];
  const mapSnapshots = await prepareMapSnapshots({
    dashboard,
    visibility,
    onLocationSourcesRead: (assertSourcesCurrent) => {
      mapSourceAssertions.push(assertSourcesCurrent);
    },
    ...(mapInputs
      ? { inputsByMapId: mapInputs.inputsByMapId, publishSettings: settings }
      : {}),
  });
  mapSourceAssertions.forEach((assertSourcesCurrent) => {
    assertSourcesCurrent();
  });
  return { prepared: { ...prepared, mapSourceAssertions }, mapSnapshots };
}
function _assertFreshReviewedConfig({
  dashboard,
  params,
}: Readonly<{
  dashboard: Dashboard.T;
  params: PublishDashboardParams;
}>): void {
  if (
    params.reviewedPublish &&
    !isDeepEqual({
      left: dashboard.config,
      right: params.reviewedPublish.dashboardConfig,
    })
  ) {
    throw new PublishPreviewStaleError(params.dashboardId);
  }
}
async function _prepareDashboardForPublish({
  context,
  logger,
  params,
}: Readonly<{
  context: DashboardMutationContext;
  logger: ILogger;
  params: PublishDashboardParams;
}>): Promise<PreparedDashboardPublish> {
  const dashboard = await _getDashboardForPublish({
    context,
    dashboardId: params.dashboardId,
    logger,
  });
  _assertFreshReviewedConfig({ dashboard, params });
  await _validatePublishSlug({ context, dashboard, params });
  const settings = await _getPublishSettings({ context, params });
  const snapshots = await _prepareDashboardSnapshots({
    dashboard,
    params,
    settings,
  });
  await _savePublishSettingsIfProvided({ context, params, settings });
  const { uploadBucket } =
    DashboardSnapshotTransition.makeSnapshotTransitionPlanFromVisibility(
      params.visibility,
    );
  return { ...snapshots, dashboard, uploadBucket };
}
async function _abortStagedPublishSnapshot(
  options: Readonly<{
    context: DashboardMutationContext;
    dashboard: Dashboard.T;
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
        dashboardId: options.dashboard.id,
        snapshotRevision: options.dashboard.snapshotTransitionRevision,
        error: abortError,
      },
    );
  }
}
async function _stagePublishSnapshot(
  options: Readonly<
    StagePublishSnapshotOptions &
      PreparedDashboardSnapshots & { context: DashboardMutationContext }
  >,
): Promise<{ claimedDashboard: Dashboard.T; snapshotRevision: string }> {
  const { bucket, context, dashboard, logger, mapSnapshots, prepared } =
    options;
  const claimedDashboard = await createTransitionClaim({
    context,
    dashboard,
    kind: "publish",
    targetVisibility: options.visibility,
  });
  assertIsDefined(claimedDashboard.snapshotTransitionRevision, {
    name: "snapshotTransitionRevision",
  });
  const snapshotRevision = claimedDashboard.snapshotTransitionRevision;
  try {
    await uploadPreparedSnapshots({ ...options, snapshotRevision });
    await uploadMapSnapshots({
      bucket,
      dashboardId: dashboard.id,
      snapshotRevision,
      mapSnapshots,
    });
    await PublicDatasetParquetStorageClient.reconcileDatasetsForDashboard({
      bucket,
      dashboardId: dashboard.id,
      snapshotRevision,
      datasetIds: prepared.datasetIds,
    });
  } catch (error: unknown) {
    await _abortStagedPublishSnapshot({
      context,
      dashboard: claimedDashboard,
      error,
      logger,
    });
    throw error;
  }
  return { claimedDashboard, snapshotRevision };
}
async function _getPublishOutcomeAfterError(
  options: Readonly<
    PublishCommitOptions & {
      context: DashboardMutationContext;
      error: unknown;
    }
  >,
): Promise<Dashboard.T> {
  const currentDashboard = await (async () => {
    try {
      return await options.context.getDashboardById(options.dashboardId);
    } catch (readError: unknown) {
      options.logger.warn("Publication commit outcome could not be verified", {
        dashboardId: options.dashboardId,
        error: readError,
        snapshotRevision: options.snapshotRevision,
      });
      throw options.error;
    }
  })();
  if (
    currentDashboard?.snapshotTransitionKind === "publish" &&
    currentDashboard.snapshotTransitionRevision === options.snapshotRevision
  ) {
    await abortPublishTransition({
      context: options.context,
      dashboard: currentDashboard,
      logger: options.logger,
    });
  }
  if (
    currentDashboard?.snapshotRevision === options.snapshotRevision &&
    currentDashboard.visibility === options.visibility &&
    currentDashboard.snapshotTransitionKind === undefined
  ) {
    return currentDashboard;
  }
  throw options.error;
}
async function _commitPublishTransition(
  options: Readonly<
    PublishCommitOptions & { context: DashboardMutationContext }
  >,
): Promise<Dashboard.T> {
  const { claimedDashboard: dashboard, context, logger, updateModel } = options;
  try {
    const updatedDashboard = await updateDashboardModelIfUnchanged({
      context,
      dashboard,
      updateModel,
    });
    if (updatedDashboard !== undefined) {
      return updatedDashboard;
    }
  } catch (error: unknown) {
    return await _getPublishOutcomeAfterError({ ...options, error });
  }
  await abortPublishTransition({ context, dashboard, logger });
  throw new Error(
    "Dashboard changed while this publication was being prepared.",
  );
}

/** Publishes a dashboard by staging a snapshot and committing it atomically. */
export async function publishDashboard(
  options: Readonly<{
    context: DashboardMutationContext;
    params: PublishDashboardParams;
  }>,
): Promise<Dashboard.T> {
  const { context, params } = options;
  const logger = context.clientLogger.appendName("publishDashboard");
  const { dashboard, prepared, uploadBucket, mapSnapshots } =
    await _prepareDashboardForPublish({ context, logger, params });
  const { claimedDashboard, snapshotRevision } = await _stagePublishSnapshot({
    bucket: uploadBucket,
    context,
    dashboard,
    logger,
    mapSnapshots,
    prepared,
    visibility: params.visibility,
  });
  const updateModel = _getPublishUpdateModel({ params, snapshotRevision });
  const updatedDashboard = await _commitPublishTransition({
    claimedDashboard,
    context,
    dashboardId: params.dashboardId,
    logger,
    snapshotRevision,
    updateModel,
    visibility: params.visibility,
  });
  await deletePriorSnapshotBestEffort({ dashboard, logger });
  return updatedDashboard;
}

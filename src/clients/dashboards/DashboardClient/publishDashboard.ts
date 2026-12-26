import { assertIsDefined } from "@avandar/utils";
import { PublishSettings } from "$/models/DataPage/publishing/PublishSettings/PublishSettings";
import { loadPublishDatasetInputs } from "@/clients/dashboards/DashboardClient/dashboardSnapshotHelpers/dashboardMapReads";
import {
  prepareMapSnapshots,
  uploadMapSnapshots,
} from "@/clients/dashboards/DashboardClient/dashboardSnapshotHelpers/dashboardMapSnapshots";
import {
  preparePublishSnapshot,
  uploadPreparedSnapshots,
} from "@/clients/dashboards/DashboardClient/dashboardSnapshotHelpers/dashboardPublishSnapshots";
import {
  abortPublishTransition,
  CLEAR_SNAPSHOT_TRANSITION,
  createTransitionClaim,
  deletePriorSnapshotBestEffort,
  recoverTransition,
  updateDashboardModelIfUnchanged,
} from "@/clients/dashboards/DashboardClient/dashboardSnapshotHelpers/dashboardSnapshotTransitions";
import {
  hasMatchingEffectivePlan,
  isDeepEqual,
} from "@/clients/dashboards/DashboardClient/publishPlanComparison";
import { PublishBlockedError } from "@/clients/dashboards/DashboardClient/PublishBlockedError";
import { PublishPreviewStaleError } from "@/clients/dashboards/DashboardClient/PublishPreviewStaleError";
import { DashboardSnapshotTransition } from "@/clients/dashboards/DashboardSnapshotTransition/DashboardSnapshotTransition";
import { PublishSettingsUnreadableError } from "@/clients/dashboards/PublishSettingsClient/PublishSettingsUnreadableError";
import { PublicDatasetParquetStorageClient } from "@/clients/storage/PublicDatasetParquetStorageClient/PublicDatasetParquetStorageClient";
import type { Dashboard } from "$/models/Dashboard/Dashboard";
import type {
  DashboardMutationContext,
  PreparedPublishSnapshot,
  PublishCommitOptions,
  PublishDashboardParams,
  StagePublishSnapshotOptions,
} from "@/clients/dashboards/DashboardClient/DashboardClient.types";
import type { MapSnapshot } from "@/clients/maps/MapSnapshot/MapSnapshot.types";
import type { SnapshotBucketName } from "@/clients/storage/PublicDatasetParquetStorageClient/SnapshotStorageUtils/SnapshotStorageUtils";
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
  const recoveredDashboard = await recoverTransition({
    ...options,
    dashboard,
  });
  assertIsDefined(recoveredDashboard, { name: "dashboard" });
  return recoveredDashboard;
}
async function _validatePublishSlug(
  options: Readonly<{
    context: DashboardMutationContext;
    dashboard: Dashboard.T;
    params: PublishDashboardParams;
  }>,
): Promise<void> {
  const slugToValidate =
    options.params.slug?.action === "set"
      ? options.params.slug.value
      : options.params.slug?.action === "clear"
        ? undefined
        : options.dashboard.slug;
  if (slugToValidate === undefined) {
    return;
  }
  const slugCheck = await options.context.validateDashboardSlug({
    slug: slugToValidate,
    visibility: options.params.visibility,
    dashboardId: options.params.dashboardId,
  });
  if (!slugCheck.isValid) {
    throw new Error(
      `Cannot publish: the custom URL "${slugToValidate}" is not available (${slugCheck.reason}).`,
    );
  }
}
async function _savePublishSettingsIfProvided(
  options: Readonly<{
    context: DashboardMutationContext;
    params: PublishDashboardParams;
    settings: PublishSettings.T;
  }>,
): Promise<void> {
  if (!options.params.publishSettings) {
    return;
  }
  const { expectedUpdatedAt, onSaved } = options.params.publishSettings;
  const saved = await options.context.savePublishSettings({
    dashboardId: options.params.dashboardId,
    settings: options.settings,
    expectedUpdatedAt,
  });
  onSaved?.(saved);
}
async function _resolvePublishSettings({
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
async function _prepareDashboardSnapshots(
  options: Readonly<{
    dashboard: Dashboard.T;
    settings: PublishSettings.T;
    visibility: PublishDashboardParams["visibility"];
    reviewedPublish?: PublishDashboardParams["reviewedPublish"];
  }>,
): Promise<{
  prepared: PreparedPublishSnapshot;
  mapSnapshots: MapSnapshot[];
}> {
  const { dashboard, settings, visibility } = options;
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
    options.reviewedPublish &&
    !hasMatchingEffectivePlan({
      current: prepared.plan,
      reviewed: options.reviewedPublish.plan,
    })
  ) {
    throw new PublishPreviewStaleError(dashboard.id);
  }
  // Compiled before the claim, so a map that cannot be published stops the
  // whole publish with nothing staged and nothing to abort.
  const mapSnapshots = await prepareMapSnapshots({
    dashboard,
    visibility,
    ...(mapInputs
      ? { inputsByMapId: mapInputs.inputsByMapId, publishSettings: settings }
      : {}),
  });
  return { prepared, mapSnapshots };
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
async function _prepareDashboardForPublish(
  options: Readonly<{
    context: DashboardMutationContext;
    logger: ILogger;
    params: PublishDashboardParams;
  }>,
): Promise<{
  dashboard: Dashboard.T;
  prepared: PreparedPublishSnapshot;
  uploadBucket: SnapshotBucketName;
  mapSnapshots: MapSnapshot[];
}> {
  const dashboard = await _getDashboardForPublish({
    ...options,
    dashboardId: options.params.dashboardId,
  });
  _assertFreshReviewedConfig({ dashboard, params: options.params });
  await _validatePublishSlug({
    context: options.context,
    dashboard,
    params: options.params,
  });
  const settings = await _resolvePublishSettings({
    context: options.context,
    params: options.params,
  });
  const { prepared, mapSnapshots } = await _prepareDashboardSnapshots({
    dashboard,
    settings,
    visibility: options.params.visibility,
    reviewedPublish: options.params.reviewedPublish,
  });
  await _savePublishSettingsIfProvided({
    context: options.context,
    params: options.params,
    settings,
  });
  const { uploadBucket } =
    DashboardSnapshotTransition.makeSnapshotTransitionPlanFromVisibility(
      options.params.visibility,
    );
  return { dashboard, prepared, uploadBucket, mapSnapshots };
}
async function _stagePublishSnapshot(
  options: Readonly<
    StagePublishSnapshotOptions & {
      context: DashboardMutationContext;
      mapSnapshots: readonly MapSnapshot[];
    }
  >,
): Promise<{ claimedDashboard: Dashboard.T; snapshotRevision: string }> {
  const claimedDashboard = await createTransitionClaim({
    context: options.context,
    dashboard: options.dashboard,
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
      bucket: options.bucket,
      dashboardId: options.dashboard.id,
      snapshotRevision,
      mapSnapshots: options.mapSnapshots,
    });
    await PublicDatasetParquetStorageClient.reconcileDatasetsForDashboard({
      bucket: options.bucket,
      dashboardId: options.dashboard.id,
      snapshotRevision,
      datasetIds: options.prepared.datasetIds,
    });
  } catch (error: unknown) {
    try {
      await abortPublishTransition({
        context: options.context,
        dashboard: claimedDashboard,
        logger: options.logger,
      });
    } catch (abortError: unknown) {
      if (!(error instanceof PublishBlockedError)) {
        throw abortError;
      }
      options.logger.warn("Staged snapshot rollback failed after publication stopped", {
        dashboardId: claimedDashboard.id,
        snapshotRevision: claimedDashboard.snapshotTransitionRevision,
        error: abortError,
      });
    }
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
  try {
    const updatedDashboard = await updateDashboardModelIfUnchanged({
      context: options.context,
      dashboard: options.claimedDashboard,
      updateModel: options.updateModel,
    });
    if (updatedDashboard !== undefined) {
      return updatedDashboard;
    }
  } catch (error: unknown) {
    return await _getPublishOutcomeAfterError({ ...options, error });
  }
  await abortPublishTransition({
    context: options.context,
    dashboard: options.claimedDashboard,
    logger: options.logger,
  });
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
  const logger = options.context.clientLogger.appendName("publishDashboard");
  const { dashboard, prepared, uploadBucket, mapSnapshots } =
    await _prepareDashboardForPublish({
      context: options.context,
      logger,
      params: options.params,
    });
  const { claimedDashboard, snapshotRevision } = await _stagePublishSnapshot({
    bucket: uploadBucket,
    context: options.context,
    dashboard,
    logger,
    mapSnapshots,
    prepared,
    visibility: options.params.visibility,
  });
  const updateModel = _getPublishUpdateModel({
    params: options.params,
    snapshotRevision,
  });
  const updatedDashboard = await _commitPublishTransition({
    claimedDashboard,
    context: options.context,
    dashboardId: options.params.dashboardId,
    logger,
    snapshotRevision,
    updateModel,
    visibility: options.params.visibility,
  });
  await deletePriorSnapshotBestEffort({ dashboard, logger });
  return updatedDashboard;
}

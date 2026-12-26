import { useCallback } from "react";
import type { Dashboard } from "$/models/Dashboard/Dashboard";
import type { PublishDatasetsPlan } from "$/models/DataPage/publishing/planPublishDatasets/planPublishDatasets.types";
import type { PublishSettings } from "$/models/DataPage/publishing/PublishSettings/PublishSettings";
import type { PublishDashboardParams } from "@/clients/dashboards/DashboardClient/DashboardClient.types";
import type { SavedPublishSettings } from "@/clients/dashboards/PublishSettingsClient/PublishSettingsClient";
import type { PublishActionKind } from "@/views/DashboardApp/DashboardShareModal/DashboardPublishingModule/DashboardPublishingModule";

type UsePrimaryPublishActionOptions = {
  actionKind: PublishActionKind;
  currentDashboard: Dashboard.T;
  hasPendingSlugCheck: boolean;
  isBusy: boolean;
  isPublishPlanLoading: boolean;
  isSlugRejected: boolean;
  normalisedSlug: string;
  onSettingsSaved: (saved: SavedPublishSettings) => void;
  plan: PublishDatasetsPlan | undefined;
  publishDashboard: (params: PublishDashboardParams) => void;
  saved: SavedPublishSettings | undefined;
  settings: PublishSettings.T | undefined;
  targetVisibility: Dashboard.Visibility;
  unpublishDashboard: (params: { dashboardId: Dashboard.Id }) => void;
};

function _buildSlugUpdate({
  normalisedSlug,
  currentSlug,
}: Readonly<{
  normalisedSlug: string;
  currentSlug: string | undefined;
}>): { action: "set"; value: string } | { action: "clear" } | undefined {
  if (normalisedSlug) {
    return { action: "set", value: normalisedSlug };
  }
  if (currentSlug) {
    return { action: "clear" };
  }
  return undefined;
}

function _canPublishDashboard(
  options: Readonly<UsePrimaryPublishActionOptions>,
): boolean {
  const {
    hasPendingSlugCheck,
    isBusy,
    isPublishPlanLoading,
    isSlugRejected,
    normalisedSlug,
    plan,
    saved,
    settings,
  } = options;
  return !(
    isBusy ||
    isPublishPlanLoading ||
    !saved ||
    !settings ||
    !plan ||
    plan.blockers.length > 0 ||
    (normalisedSlug && (hasPendingSlugCheck || isSlugRejected))
  );
}

/** Builds the primary publish/unpublish callback for the share modal. */
export function usePrimaryPublishAction(
  options: Readonly<UsePrimaryPublishActionOptions>,
): () => void {
  const canPublish = _canPublishDashboard(options);
  return useCallback(() => {
    const {
      actionKind,
      currentDashboard,
      normalisedSlug,
      onSettingsSaved,
      plan,
      publishDashboard,
      saved,
      settings,
      targetVisibility,
      unpublishDashboard,
    } = options;
    if (targetVisibility === "draft") {
      if (actionKind === "unpublish") {
        unpublishDashboard({ dashboardId: currentDashboard.id });
      }
      return;
    }
    if (!canPublish || !saved || !settings || !plan) {
      return;
    }
    const slug = _buildSlugUpdate({
      normalisedSlug,
      currentSlug: currentDashboard.slug,
    });
    publishDashboard({
      dashboardId: currentDashboard.id,
      visibility: targetVisibility,
      ...(slug ? { slug } : {}),
      reviewedPublish: { dashboardConfig: currentDashboard.config, plan },
      publishSettings: {
        settings,
        expectedUpdatedAt: saved.updatedAt,
        onSaved: onSettingsSaved,
      },
    });
  }, [canPublish, options]);
}

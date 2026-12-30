import { useCallback } from "react";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { PublishDatasetsPlan } from "$/models/DataPage/publishing/planPublishDatasets/planPublishDatasets.types";
import type { PublishSettings } from "$/models/DataPage/publishing/PublishSettings/PublishSettings";
import type { PublishDataPageParams } from "@/clients/dataPages/DataPageClient/DataPageClient.types";
import type { SavedPublishSettings } from "@/clients/dataPages/PublishSettingsClient/PublishSettingsClient";
import type { PublishActionKind } from "@/views/DataPagesApp/DataPageShareModal/DataPagePublishingModule/DataPagePublishingModule";

type UsePrimaryPublishActionOptions = {
  actionKind: PublishActionKind;
  currentDataPage: DataPage.T;
  hasPendingSlugCheck: boolean;
  isBusy: boolean;
  isPublishPlanLoading: boolean;
  isSlugRejected: boolean;
  normalisedSlug: string;
  onSettingsSaved: (saved: SavedPublishSettings) => void;
  plan: PublishDatasetsPlan | undefined;
  publishDataPage: (params: PublishDataPageParams) => void;
  saved: SavedPublishSettings | undefined;
  settings: PublishSettings.T | undefined;
  targetVisibility: DataPage.Visibility;
  unpublishDataPage: (params: { dataPageId: DataPage.Id }) => void;
};

function _buildSlugUpdate({
  normalisedSlug,
  currentSlug,
}: Readonly<{
  normalisedSlug: string;
  currentSlug: string | undefined;
}>): { action: "set"; value: string } | { action: "clear" } | undefined {
  return normalisedSlug
    ? { action: "set", value: normalisedSlug }
    : currentSlug
      ? { action: "clear" }
      : undefined;
}

function _canPublishDataPage(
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
  const canPublish = _canPublishDataPage(options);
  return useCallback(() => {
    const {
      actionKind,
      currentDataPage,
      normalisedSlug,
      onSettingsSaved,
      plan,
      publishDataPage,
      saved,
      settings,
      targetVisibility,
      unpublishDataPage,
    } = options;
    if (targetVisibility === "draft") {
      if (actionKind === "unpublish") {
        unpublishDataPage({ dataPageId: currentDataPage.id });
      }
      return;
    }
    if (!canPublish || !saved || !settings || !plan) {
      return;
    }
    const slug = _buildSlugUpdate({
      normalisedSlug,
      currentSlug: currentDataPage.slug,
    });
    publishDataPage({
      dataPageId: currentDataPage.id,
      visibility: targetVisibility,
      ...(slug ? { slug } : {}),
      reviewedPublish: { dataPageConfig: currentDataPage.config, plan },
      publishSettings: {
        settings,
        expectedUpdatedAt: saved.updatedAt,
        onSaved: onSettingsSaved,
      },
    });
  }, [canPublish, options]);
}

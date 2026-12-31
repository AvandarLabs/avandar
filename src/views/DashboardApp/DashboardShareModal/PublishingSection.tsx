import { Divider, Stack } from "@mantine/core";
import { DashboardMapAudienceAlert } from "@/views/DashboardApp/DashboardShareModal/DashboardMapAudienceAlert/DashboardMapAudienceAlert";
import { PublishDashboardStatus } from "@/views/DashboardApp/DashboardShareModal/PublishDashboardStatus/PublishDashboardStatus";
import { PublishingAdvancedOptions } from "@/views/DashboardApp/DashboardShareModal/PublishingAdvancedOptions/PublishingAdvancedOptions";
import { PublishPlanMessages } from "@/views/DashboardApp/DashboardShareModal/PublishPlanMessages/PublishPlanMessages";
import { PublishPreviewFailure } from "@/views/DashboardApp/DashboardShareModal/PublishPreviewFailure/PublishPreviewFailure";
import { VanitySlugField } from "@/views/DashboardApp/DashboardShareModal/VanitySlugField/VanitySlugField";
import type { useDashboardPublishingControl } from "@/views/DashboardApp/DashboardShareModal/useDashboardPublishingControl/useDashboardPublishingControl";
import type { VanitySlugFieldProps } from "@/views/DashboardApp/DashboardShareModal/VanitySlugField/VanitySlugField";
import type { ReactNode } from "react";

type Props = {
  publishing: ReturnType<typeof useDashboardPublishingControl>;
};

function _vanitySlugProps(
  publishing: Props["publishing"],
): VanitySlugFieldProps {
  return {
    slugInput: publishing.slugInput,
    normalisedSlug: publishing.normalisedSlug,
    errorMessage: publishing.slugErrorMessage,
    hasPendingCheck: publishing.hasPendingSlugCheck,
    isAccepted: publishing.isSlugAccepted,
    onChange: publishing.onSlugInputChange,
  };
}

/** The "Published data" half of the merged share modal. */
export function PublishingSection({ publishing }: Readonly<Props>): ReactNode {
  const isPublished = publishing.currentDashboard.visibility !== "draft";
  return (
    <Stack gap="md">
      <Divider />
      <DashboardMapAudienceAlert
        dashboard={publishing.currentDashboard}
        targetVisibility={publishing.targetVisibility}
      />
      {publishing.targetVisibility !== "draft" &&
      publishing.publishPreviewIssue ? (
        <PublishPreviewFailure
          issue={publishing.publishPreviewIssue}
          onRetry={publishing.onRetryPublishPreview}
        />
      ) : null}
      {publishing.targetVisibility !== "draft" ? (
        <PublishPlanMessages
          plan={publishing.publishPlan ?? publishing.chartPublishPlan}
        />
      ) : null}
      <PublishDashboardStatus
        visibility={publishing.currentDashboard.visibility}
        targetVisibility={publishing.targetVisibility}
        isUsingVanity={Boolean(publishing.shareUrls.vanity)}
        targetUrl={
          publishing.shareUrls.vanity ?? publishing.shareUrls.canonical
        }
        pathPrefix={publishing.shareUrls.pathPrefix}
        vanitySlug={isPublished ? _vanitySlugProps(publishing) : undefined}
        isEditingUrl={publishing.isEditingUrl}
        onEditingUrlChange={publishing.onEditingUrlChange}
      />
      {isPublished ? null : (
        <VanitySlugField {..._vanitySlugProps(publishing)} />
      )}
      <PublishingAdvancedOptions publishing={publishing} />
    </Stack>
  );
}

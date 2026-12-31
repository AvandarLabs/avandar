import { Divider, Stack } from "@mantine/core";
import { DataPageMapAudienceAlert } from "@/views/DataPagesApp/DataPageShareModal/DataPageMapAudienceAlert/DataPageMapAudienceAlert";
import { PublishDataPageStatus } from "@/views/DataPagesApp/DataPageShareModal/PublishDataPageStatus/PublishDataPageStatus";
import { PublishingAdvancedOptions } from "@/views/DataPagesApp/DataPageShareModal/PublishingAdvancedOptions/PublishingAdvancedOptions";
import { PublishPlanMessages } from "@/views/DataPagesApp/DataPageShareModal/PublishPlanMessages/PublishPlanMessages";
import { PublishPreviewFailure } from "@/views/DataPagesApp/DataPageShareModal/PublishPreviewFailure/PublishPreviewFailure";
import { VanitySlugField } from "@/views/DataPagesApp/DataPageShareModal/VanitySlugField/VanitySlugField";
import type { useDataPagePublishingControl } from "@/views/DataPagesApp/DataPageShareModal/useDataPagePublishingControl/useDataPagePublishingControl";
import type { VanitySlugFieldProps } from "@/views/DataPagesApp/DataPageShareModal/VanitySlugField/VanitySlugField";
import type { ReactNode } from "react";

type Props = {
  publishing: ReturnType<typeof useDataPagePublishingControl>;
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
  const isPublished = publishing.currentDataPage.visibility !== "draft";
  return (
    <Stack gap="md">
      <Divider />
      <DataPageMapAudienceAlert
        dataPage={publishing.currentDataPage}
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
      <PublishDataPageStatus
        visibility={publishing.currentDataPage.visibility}
        targetVisibility={publishing.targetVisibility}
        isUsingVanity={Boolean(publishing.shareUrls.vanity)}
        targetUrl={
          publishing.shareUrls.vanity ?? publishing.shareUrls.canonical
        }
        pathPrefix={publishing.shareUrls.pathPrefix}
        vanitySlug={isPublished ? _vanitySlugProps(publishing) : undefined}
      />
      {isPublished ? null : (
        <VanitySlugField {..._vanitySlugProps(publishing)} />
      )}
      <PublishingAdvancedOptions publishing={publishing} />
    </Stack>
  );
}

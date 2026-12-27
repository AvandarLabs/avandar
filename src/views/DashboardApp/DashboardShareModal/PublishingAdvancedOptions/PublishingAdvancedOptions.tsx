import { Trans } from "@lingui/react/macro";
import { Accordion, Stack } from "@mantine/core";
import { MapColumnsError } from "@/views/DashboardApp/DashboardShareModal/PublishingAdvancedOptions/MapColumnsError";
import { PublishMapLayersPreview } from "@/views/DashboardApp/DashboardShareModal/PublishMapLayersPreview/PublishMapLayersPreview";
import { PublishSliceSection } from "@/views/DashboardApp/DashboardShareModal/PublishSliceSection/PublishSliceSection";
import type { useDashboardPublishingControl } from "@/views/DashboardApp/DashboardShareModal/useDashboardPublishingControl/useDashboardPublishingControl";
import type { ReactNode } from "react";

type Props = {
  publishing: ReturnType<typeof useDashboardPublishingControl>;
};

/** Collapsible data-scope and map-layer preview options for publishing. */
export function PublishingAdvancedOptions({
  publishing,
}: Readonly<Props>): ReactNode {
  const mapColumnsFailed = publishing.mapEditorColumnsStatus === "failed";
  const shouldShowEmptyState =
    !publishing.isPublishPlanLoading &&
    publishing.mapEditorColumnsStatus !== "loading" &&
    !mapColumnsFailed;
  return (
    <Accordion defaultValue={null} variant="separated" keepMounted={false}>
      <Accordion.Item value="advanced">
        <Accordion.Control>
          <Trans>Advanced options</Trans>
        </Accordion.Control>
        <Accordion.Panel>
          <Stack gap="lg">
            {publishing.publishSettings &&
            (publishing.sliceDatasets.length > 0 || shouldShowEmptyState) ? (
              <PublishSliceSection
                hasConfiguredDatasets={publishing.hasConfiguredDatasets}
                publishSettings={publishing.publishSettings}
                sliceDatasets={publishing.sliceDatasets}
                onChange={publishing.onPublishSettingsChange}
              />
            ) : null}
            {mapColumnsFailed ? (
              <MapColumnsError onRetry={publishing.onRetryMapEditorColumns} />
            ) : null}
            {publishing.targetVisibility === "public" ? (
              <PublishMapLayersPreview
                dashboard={publishing.currentDashboard}
              />
            ) : null}
          </Stack>
        </Accordion.Panel>
      </Accordion.Item>
    </Accordion>
  );
}

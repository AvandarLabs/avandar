import { Trans } from "@lingui/react/macro";
import { Accordion, Button, Group, Stack, Text } from "@mantine/core";
import { PublishMapLayersPreview } from "@/views/DashboardApp/DashboardShareModal/PublishMapLayersPreview/PublishMapLayersPreview";
import { PublishSliceSection } from "@/views/DashboardApp/DashboardShareModal/PublishSliceSection/PublishSliceSection";
import type { useDashboardPublishingControl } from "@/views/DashboardApp/DashboardShareModal/useDashboardPublishingControl/useDashboardPublishingControl";
import type { ReactNode } from "react";

type Props = {
  publishing: ReturnType<typeof useDashboardPublishingControl>;
};

function _MapColumnsError({
  onRetry,
}: Readonly<{ onRetry: () => void }>): ReactNode {
  return (
    <Group>
      <Text size="sm" c="danger" role="alert">
        <Trans>We couldn't load the columns for datasets used by maps.</Trans>
      </Text>
      <Button variant="light" size="xs" onClick={onRetry}>
        <Trans>Try again</Trans>
      </Button>
    </Group>
  );
}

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
              <_MapColumnsError onRetry={publishing.onRetryMapEditorColumns} />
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

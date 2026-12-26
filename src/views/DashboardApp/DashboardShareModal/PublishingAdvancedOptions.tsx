import { Trans } from "@lingui/react/macro";
import { Accordion, Stack } from "@mantine/core";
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
  return (
    <Accordion defaultValue={null} variant="separated" keepMounted={false}>
      <Accordion.Item value="advanced">
        <Accordion.Control>
          <Trans>Advanced options</Trans>
        </Accordion.Control>
        <Accordion.Panel>
          <Stack gap="lg">
            {publishing.publishSettings &&
            (publishing.sliceDatasets.length > 0 || !publishing.isPublishPlanLoading) ? (
              <PublishSliceSection
                dashboard={publishing.currentDashboard}
                publishSettings={publishing.publishSettings}
                sliceDatasets={publishing.sliceDatasets}
                onChange={publishing.onPublishSettingsChange}
              />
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

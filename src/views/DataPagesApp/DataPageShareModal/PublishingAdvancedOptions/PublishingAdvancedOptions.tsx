import { Trans } from "@lingui/react/macro";
import { Accordion, Stack } from "@mantine/core";
import { MapColumnsError } from "@/views/DataPagesApp/DataPageShareModal/PublishingAdvancedOptions/MapColumnsError";
import { PublishMapLayersPreview } from "@/views/DataPagesApp/DataPageShareModal/PublishMapLayersPreview/PublishMapLayersPreview";
import { PublishSliceSection } from "@/views/DataPagesApp/DataPageShareModal/PublishSliceSection/PublishSliceSection";
import type { useDataPagePublishingControl } from "@/views/DataPagesApp/DataPageShareModal/useDataPagePublishingControl/useDataPagePublishingControl";
import type { ReactNode } from "react";

type Props = {
  publishing: ReturnType<typeof useDataPagePublishingControl>;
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
                dataPage={publishing.currentDataPage}
              />
            ) : null}
          </Stack>
        </Accordion.Panel>
      </Accordion.Item>
    </Accordion>
  );
}

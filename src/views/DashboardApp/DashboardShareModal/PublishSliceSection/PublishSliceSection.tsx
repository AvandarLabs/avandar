import { Trans } from "@lingui/react/macro";
import { Accordion, Group, Stack, Text, Title } from "@mantine/core";
import { IconShieldLock } from "@tabler/icons-react";
import { PublishSettings } from "$/models/DataPage/publishing/PublishSettings/PublishSettings";
import { PublishSliceConfig } from "$/models/DataPage/publishing/PublishSliceConfig/PublishSliceConfig";
import { getDatasetIdsFromDashboardConfig } from "@/clients/dashboards/getDatasetIdsFromDashboardConfig/getDatasetIdsFromDashboardConfig";
import { PublishSliceDatasetAccordionItem } from "@/views/DashboardApp/DashboardShareModal/PublishSliceSection/PublishSliceDatasetAccordionItem";
import { PublishSliceEmptyState } from "@/views/DashboardApp/DashboardShareModal/PublishSliceSection/PublishSliceEmptyState";
import type { Dashboard } from "$/models/Dashboard/Dashboard";
import type { PublishSliceDataset } from "@/views/DashboardApp/DashboardShareModal/PublishSliceSection/PublishSliceSection.types";
import type { ReactNode } from "react";

type Props = {
  dashboard: Dashboard.T;
  publishSettings: PublishSettings.T;
  sliceDatasets: readonly PublishSliceDataset[];
  onChange: (settings: PublishSettings.T) => void;
};

/** The section title and the explanation of the data scope choices. */
function _renderSliceHeading(showChartDescription: boolean): ReactNode {
  return (
    <>
      <Group gap={6} align="center">
        <IconShieldLock size={16} color="var(--mantine-color-blue-7)" />
        <Title order={5} fw={600}>
          <Trans>Data scope</Trans>
        </Title>
      </Group>
      {showChartDescription ? (
        <Text size="xs" c="dimmed">
          <Trans>
            Choose how much of each dataset to publish. The default: "Only
            what's queried": uploads just the columns your visualizations read.
            Widen the scope if you've added viewer-editable filters and want
            viewers to be able to filter beyond your defaults.
          </Trans>
        </Text>
      ) : null}
    </>
  );
}

/** Selects the data published for each dataset used by a dashboard. */
export function PublishSliceSection(props: Readonly<Props>): ReactNode {
  const { dashboard, publishSettings, sliceDatasets, onChange } = props;
  const hasConfiguredDatasets =
    getDatasetIdsFromDashboardConfig(dashboard.config).length > 0;
  if (!hasConfiguredDatasets && sliceDatasets.length === 0) {
    return <PublishSliceEmptyState />;
  }

  const showChartDescription =
    hasConfiguredDatasets &&
    !sliceDatasets.some((dataset) => {
      return dataset.isMapOnly;
    });
  return (
    <Stack gap="xs">
      {_renderSliceHeading(showChartDescription)}
      <Accordion variant="separated" multiple defaultValue={[]}>
        {sliceDatasets.map((dataset) => {
          const slice =
            publishSettings.slices[dataset.id] ?? PublishSliceConfig.DEFAULT;
          return (
            <PublishSliceDatasetAccordionItem
              key={dataset.id}
              dataset={dataset}
              slice={slice}
              onChange={(updatedSlice) => {
                onChange(
                  PublishSettings.withSlice({
                    settings: publishSettings,
                    datasetId: dataset.id,
                    slice: updatedSlice,
                  }),
                );
              }}
            />
          );
        })}
      </Accordion>
    </Stack>
  );
}

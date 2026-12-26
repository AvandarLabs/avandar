import { isNonEmptyArray, prop, where } from "@avandar/utils";
import { Trans } from "@lingui/react/macro";
import { Accordion, Group, Stack, Text, Title } from "@mantine/core";
import { IconShieldLock } from "@tabler/icons-react";
import { useMemo } from "react";
import { DashboardSliceBuilder } from "@/clients/dashboards/DashboardSliceBuilder/DashboardSliceBuilder";
import { getDatasetIdsFromDashboardConfig } from "@/clients/dashboards/getDatasetIdsFromDashboardConfig/getDatasetIdsFromDashboardConfig";
import { DatasetClient } from "@/clients/datasets/DatasetClient/DatasetClient";
import { DatasetColumnClient } from "@/clients/datasets/DatasetColumnClient";
import { useCurrentWorkspace } from "@/hooks/workspaces/useCurrentWorkspace";
import { PublishSliceConfig } from "$/models/DataPage/publishing/PublishSliceConfig/PublishSliceConfig";
import { PublishSliceDatasetAccordionItem } from "@/views/DashboardApp/DashboardShareModal/PublishSliceSection/PublishSliceDatasetAccordionItem";
import { PublishSliceEmptyState } from "@/views/DashboardApp/DashboardShareModal/PublishSliceSection/PublishSliceEmptyState";
import type { Dashboard } from "$/models/Dashboard/Dashboard";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { PublishSliceDataset } from "@/views/DashboardApp/DashboardShareModal/PublishSliceSection/PublishSliceSection.types";
import type { ReactNode } from "react";

type Props = {
  dashboard: Dashboard.T;
  publishConfig: PublishSliceConfig.Dashboard;
  onChange: (publishConfig: PublishSliceConfig.Dashboard) => void;
};

function _buildPublishSliceDatasets(
  options: Readonly<{
    datasets: readonly Dataset.T[] | undefined;
    datasetColumns: readonly DatasetColumn.T[] | undefined;
    referencedColumns: ReturnType<
      typeof DashboardSliceBuilder.extractReferencedColumns
    >;
  }>,
): readonly PublishSliceDataset[] {
  const { datasets, datasetColumns, referencedColumns } = options;
  if (!datasets) {
    return [];
  }
  return datasets.map((dataset) => {
    const columns = (datasetColumns ?? []).filter((column) => {
      return column.datasetId === dataset.id;
    });
    return {
      id: dataset.id,
      name: dataset.name,
      columns,
      queriedColumns: Array.from(
        referencedColumns.perDataset[dataset.id] ?? [],
      ),
      treatAsAllColumns: referencedColumns.unparseable.has(dataset.id),
    };
  });
}

type PublishSliceDatasetsState = {
  hasConfiguredDatasets: boolean;
  publishSliceDatasets: readonly PublishSliceDataset[];
};

function usePublishSliceDatasets(
  dashboard: Dashboard.T,
): PublishSliceDatasetsState {
  const workspace = useCurrentWorkspace();
  const datasetIdsFromConfig = useMemo(() => {
    return getDatasetIdsFromDashboardConfig(dashboard.config) as Dataset.Id[];
  }, [dashboard.config]);
  const [datasets] = DatasetClient.useGetAll({
    where: {
      id: { in: datasetIdsFromConfig },
      workspace_id: { eq: workspace.id },
    },
    useQueryOptions: { enabled: isNonEmptyArray(datasetIdsFromConfig) },
  });
  const datasetIds = useMemo(() => {
    return (datasets ?? []).map(prop("id"));
  }, [datasets]);
  const [datasetColumns] = DatasetColumnClient.useGetAll({
    ...where("dataset_id", "in", datasetIds),
    useQueryOptions: { enabled: isNonEmptyArray(datasetIds) },
  });
  const referencedColumns = useMemo(() => {
    return DashboardSliceBuilder.extractReferencedColumns({
      dashboardConfig: dashboard.config,
      allDatasetIds: datasetIds,
    });
  }, [dashboard.config, datasetIds]);
  const publishSliceDatasets = useMemo(() => {
    return _buildPublishSliceDatasets({
      datasets,
      datasetColumns,
      referencedColumns,
    });
  }, [datasets, datasetColumns, referencedColumns]);
  return {
    hasConfiguredDatasets: datasetIdsFromConfig.length > 0,
    publishSliceDatasets,
  };
}

function _replaceDatasetSlice({
  publishConfig,
  datasetId,
  updatedSlice,
}: {
  publishConfig: PublishSliceConfig.Dashboard;
  datasetId: Dataset.Id;
  updatedSlice: PublishSliceConfig.T;
}): PublishSliceConfig.Dashboard {
  return {
    slices: { ...publishConfig.slices, [datasetId]: updatedSlice },
  };
}

/** The section title and the explanation of the data scope choices. */
function _renderSliceHeading(): ReactNode {
  return (
    <>
      <Group gap={6} align="center">
        <IconShieldLock size={16} color="var(--mantine-color-blue-7)" />
        <Title order={5} fw={600}>
          <Trans>Data scope</Trans>
        </Title>
      </Group>
      <Text size="xs" c="dimmed">
        <Trans>
          Choose how much of each dataset to publish. The default: "Only what's
          queried": uploads just the columns your visualizations read. Widen the
          scope if you've added viewer-editable filters and want viewers to be
          able to filter beyond your defaults.
        </Trans>
      </Text>
    </>
  );
}

/** Selects the data published for each dataset used by a dashboard. */
export function PublishSliceSection(props: Readonly<Props>): ReactNode {
  const { dashboard, publishConfig, onChange } = props;
  const { hasConfiguredDatasets, publishSliceDatasets } =
    usePublishSliceDatasets(dashboard);

  if (!hasConfiguredDatasets) {
    return <PublishSliceEmptyState />;
  }

  return (
    <Stack gap="xs">
      {_renderSliceHeading()}
      <Accordion variant="separated" multiple defaultValue={[]}>
        {publishSliceDatasets.map((dataset) => {
          const slice =
            publishConfig.slices[dataset.id] ?? PublishSliceConfig.DEFAULT;
          return (
            <PublishSliceDatasetAccordionItem
              key={dataset.id}
              dataset={dataset}
              slice={slice}
              onChange={(updatedSlice) => {
                onChange(
                  _replaceDatasetSlice({
                    publishConfig,
                    datasetId: dataset.id,
                    updatedSlice,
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

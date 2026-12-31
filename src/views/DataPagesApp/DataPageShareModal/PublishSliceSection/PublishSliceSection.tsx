import { propEq } from "@avandar/utils";
import { Accordion, Stack } from "@mantine/core";
import { PublishSettings } from "$/models/DataPage/publishing/PublishSettings/PublishSettings";
import { PublishSliceConfig } from "$/models/DataPage/publishing/PublishSliceConfig/PublishSliceConfig";
import { PublishSliceDatasetAccordionItem } from "@/views/DataPagesApp/DataPageShareModal/PublishSliceSection/PublishSliceDatasetAccordionItem/PublishSliceDatasetAccordionItem";
import { PublishSliceEmptyState } from "@/views/DataPagesApp/DataPageShareModal/PublishSliceSection/PublishSliceEmptyState";
import { PublishSliceHeading } from "@/views/DataPagesApp/DataPageShareModal/PublishSliceSection/PublishSliceHeading";
import type { PublishSliceDataset } from "@/views/DataPagesApp/DataPageShareModal/PublishSliceSection/PublishSliceSection.types";
import type { ReactNode } from "react";

type Props = {
  hasConfiguredDatasets: boolean;
  publishSettings: PublishSettings.T;
  sliceDatasets: readonly PublishSliceDataset[];
  onChange: (settings: PublishSettings.T) => void;
};

/** Selects the data published for each dataset used by a data page. */
export function PublishSliceSection(props: Readonly<Props>): ReactNode {
  const { hasConfiguredDatasets, publishSettings, sliceDatasets, onChange } =
    props;
  if (!hasConfiguredDatasets && sliceDatasets.length === 0) {
    return <PublishSliceEmptyState />;
  }

  const showChartDescription =
    hasConfiguredDatasets && !sliceDatasets.some(propEq("isMapOnly", true));
  return (
    <Stack gap="xs">
      <PublishSliceHeading showChartDescription={showChartDescription} />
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

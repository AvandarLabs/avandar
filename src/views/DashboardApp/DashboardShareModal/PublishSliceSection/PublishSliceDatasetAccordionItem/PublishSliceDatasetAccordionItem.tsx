import { Accordion, Group, Text } from "@mantine/core";
import { IconDatabase } from "@tabler/icons-react";
import { PublishSliceBadge } from "@/views/DashboardApp/DashboardShareModal/PublishSliceSection/PublishSliceDatasetAccordionItem/PublishSliceBadge";
import { SliceModeEditor } from "@/views/DashboardApp/DashboardShareModal/SliceModeEditor/SliceModeEditor";
import type { PublishSliceConfig } from "$/models/DataPage/publishing/PublishSliceConfig/PublishSliceConfig";
import type { PublishSliceDataset } from "@/views/DashboardApp/DashboardShareModal/PublishSliceSection/PublishSliceSection.types";
import type { ReactNode } from "react";

type Props = {
  dataset: PublishSliceDataset;
  slice: PublishSliceConfig.T;
  onChange: (updatedSlice: PublishSliceConfig.T) => void;
};

/** Accordion item configuring the published data slice for one dataset. */
export function PublishSliceDatasetAccordionItem({
  dataset,
  slice,
  onChange,
}: Readonly<Props>): ReactNode {
  return (
    <Accordion.Item value={dataset.id}>
      <Accordion.Control icon={<IconDatabase size={16} />}>
        <Group gap="sm" wrap="nowrap">
          <Text fw={500} size="sm">
            {dataset.name}
          </Text>
          <PublishSliceBadge dataset={dataset} slice={slice} />
        </Group>
      </Accordion.Control>
      <Accordion.Panel>
        <SliceModeEditor dataset={dataset} slice={slice} onChange={onChange} />
      </Accordion.Panel>
    </Accordion.Item>
  );
}

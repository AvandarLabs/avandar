import { Trans } from "@lingui/react/macro";
import { Accordion, Badge, Group, Text } from "@mantine/core";
import { IconDatabase } from "@tabler/icons-react";
import { SliceModeEditor } from "@/views/DashboardApp/DashboardShareModal/SliceModeEditor/SliceModeEditor";
import type { PublishSliceConfig } from "$/models/DataPage/publishing/PublishSliceConfig/PublishSliceConfig";
import type { PublishSliceDataset } from "@/views/DashboardApp/DashboardShareModal/PublishSliceSection/PublishSliceSection.types";
import type { ReactNode } from "react";

type Props = {
  dataset: PublishSliceDataset;
  slice: PublishSliceConfig.T;
  onChange: (updatedSlice: PublishSliceConfig.T) => void;
};

function _getSliceBadgeColor(mode: PublishSliceConfig.T["mode"]): string {
  if (mode === "queried") {
    return "teal";
  }
  if (mode === "all_columns") {
    return "yellow";
  }
  return "blue";
}

/** Accordion item configuring the published data slice for one dataset. */
export function PublishSliceDatasetAccordionItem(
  props: Readonly<Props>,
): ReactNode {
  const { dataset, slice, onChange } = props;
  return (
    <Accordion.Item value={dataset.id}>
      <Accordion.Control icon={<IconDatabase size={16} />}>
        <Group gap="sm" wrap="nowrap">
          <Text fw={500} size="sm">
            {dataset.name}
          </Text>
          <Badge
            size="xs"
            variant="light"
            color={_getSliceBadgeColor(slice.mode)}
          >
            {slice.mode === "queried" ? (
              <Trans>Narrowest</Trans>
            ) : slice.mode === "all_columns" ? (
              <Trans>All columns</Trans>
            ) : (
              <Trans>Custom</Trans>
            )}
          </Badge>
        </Group>
      </Accordion.Control>
      <Accordion.Panel>
        <SliceModeEditor dataset={dataset} slice={slice} onChange={onChange} />
      </Accordion.Panel>
    </Accordion.Item>
  );
}

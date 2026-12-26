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

function _SliceBadge({
  dataset,
  slice,
}: Readonly<{
  dataset: PublishSliceDataset;
  slice: PublishSliceConfig.T;
}>): ReactNode {
  const isCustom = slice.mode === "custom";
  const defaultIncludesAllColumns =
    dataset.treatAsAllColumns ||
    (dataset.columns.length > 0 &&
      dataset.queriedColumns.length === dataset.columns.length);
  const allColumns =
    slice.mode === "all_columns" ||
    (slice.mode === "queried" && defaultIncludesAllColumns);
  const color = isCustom
    ? "blue"
    : dataset.isMapOnly
      ? "neutral"
      : allColumns
        ? "yellow"
        : "teal";
  return (
    <Badge size="xs" variant="light" color={color}>
      {isCustom ? (
        <Trans>Custom</Trans>
      ) : dataset.isMapOnly ? (
        <Trans>Maps</Trans>
      ) : allColumns ? (
        <Trans>All columns</Trans>
      ) : (
        <Trans>Narrowest</Trans>
      )}
    </Badge>
  );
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
          <_SliceBadge dataset={dataset} slice={slice} />
        </Group>
      </Accordion.Control>
      <Accordion.Panel>
        <SliceModeEditor dataset={dataset} slice={slice} onChange={onChange} />
      </Accordion.Panel>
    </Accordion.Item>
  );
}

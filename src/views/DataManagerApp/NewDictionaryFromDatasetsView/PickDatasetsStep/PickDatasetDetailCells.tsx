import { useLingui } from "@lingui/react/macro";
import { Group, Table, Text } from "@mantine/core";
import { useDatasetSourceLabels } from "@/hooks/datasets/useDatasetSourceLabels";
import { DatasetSourceIcon } from "@/views/DataManagerApp/DatasetSourceIcon";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { ReactNode } from "react";

type Props = {
  dataset: Dataset.T;
  columnCount: number;
};

/** The dataset's source, and how many columns it has. */
export function PickDatasetDetailCells(props: Readonly<Props>): ReactNode {
  const { i18n } = useLingui();
  const sourceLabels = useDatasetSourceLabels();
  const { dataset } = props;
  return (
    <>
      <Table.Td>
        <Group gap="xs" wrap="nowrap">
          <DatasetSourceIcon sourceType={dataset.sourceType} />
          <Text size="sm">{sourceLabels[dataset.sourceType]}</Text>
        </Group>
      </Table.Td>
      <Table.Td ta="right">
        <Text size="sm">{i18n.number(props.columnCount)}</Text>
      </Table.Td>
    </>
  );
}

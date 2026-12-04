import { useLingui } from "@lingui/react/macro";
import { Table, Text } from "@mantine/core";
import { useRef } from "react";
import css from "@/views/DataManagerApp/CrosswalkView/ChooseDatasetsStep/ChooseDatasetsStep.module.css";
import { DatasetsToggle } from "@/views/DataManagerApp/CrosswalkView/ChooseDatasetsStep/DatasetsToggle";
import { LayoutDatasetList } from "@/views/DataManagerApp/CrosswalkView/ChooseDatasetsStep/LayoutDatasetList";
import { LayoutNameCell } from "@/views/DataManagerApp/CrosswalkView/ChooseDatasetsStep/LayoutNameCell";
import type { CrosswalkLayout } from "$/models/crosswalks/CrosswalkLayout/CrosswalkLayout";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { CrosswalkDraft } from "@/lib/crosswalks/CrosswalkDraft/CrosswalkDraft";
import type { ReactNode } from "react";

type Props = {
  layout: CrosswalkDraft.Layout;
  datasetsById: ReadonlyMap<string, CrosswalkLayout.Dataset>;
  isExpanded: boolean;
  onToggle: () => void;
  onRemoveDataset: (datasetId: Dataset.Id) => void;
};

/**
 * One layout in the Choose datasets table: its name and Reference tag,
 * its dataset count as a disclosure button, and its column count. Opened,
 * a full-width row under it lists its datasets.
 */
export function LayoutRows(props: Readonly<Props>): ReactNode {
  const { i18n } = useLingui();
  const { layout, isExpanded } = props;
  const toggleRef = useRef<HTMLButtonElement>(null);
  const nameId = `crosswalk-layout-name-${layout.id}`;
  const detailsId = `crosswalk-layout-datasets-${layout.id}`;
  return (
    <Table.Tbody>
      <Table.Tr>
        <Table.Td>
          <LayoutNameCell
            layout={layout}
            datasetsById={props.datasetsById}
            nameId={nameId}
          />
        </Table.Td>
        <Table.Td>
          <DatasetsToggle
            count={layout.datasetIds.length}
            isExpanded={isExpanded}
            nameId={nameId}
            detailsId={detailsId}
            buttonRef={toggleRef}
            onToggle={props.onToggle}
          />
        </Table.Td>
        <Table.Td ta="right">
          <Text size="sm">{i18n.number(layout.columnNames.length)}</Text>
        </Table.Td>
      </Table.Tr>
      {isExpanded ? (
        <Table.Tr id={detailsId}>
          <Table.Td colSpan={3} className={css.layoutDatasets}>
            <LayoutDatasetList
              layout={layout}
              datasetsById={props.datasetsById}
              onRemoveDataset={props.onRemoveDataset}
              toggleRef={toggleRef}
            />
          </Table.Td>
        </Table.Tr>
      ) : null}
    </Table.Tbody>
  );
}

import { Table } from "@mantine/core";
import css from "@/views/DataManagerApp/CrosswalkView/CombineStep/CombinedPreview/CombinedPreview.module.css";
import { CombinedPreviewRow } from "@/views/DataManagerApp/CrosswalkView/CombineStep/CombinedPreview/CombinedPreviewRow";
import type { CombinedPreviewRow as CombinedPreviewRowData } from "@/views/DataManagerApp/CrosswalkView/CombineStep/useCombinedPreview/useCombinedPreview";
import type { ReactNode } from "react";

type Props = {
  rows: readonly CombinedPreviewRowData[];
  columnNames: readonly string[];
  labelId: string;
};

/** Scrollable table displaying the first rows of the combined dataset. */
export function CombinedPreviewTable(props: Readonly<Props>): ReactNode {
  return (
    <div
      className={css.combinedPreviewScroller}
      role="region"
      aria-labelledby={props.labelId}
      // The scroller must be reachable by keyboard to scroll sideways.
      tabIndex={0}
    >
      <Table
        fz="xs"
        verticalSpacing={4}
        horizontalSpacing="sm"
        aria-labelledby={props.labelId}
      >
        <Table.Thead>
          <Table.Tr>
            {props.columnNames.map((name) => {
              return <Table.Th key={name}>{name}</Table.Th>;
            })}
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {props.rows.map((row, rowIndex) => {
            // The rows have no identity of their own. Their order is fixed.
            return (
              <CombinedPreviewRow
                key={rowIndex}
                row={row}
                columnNames={props.columnNames}
              />
            );
          })}
        </Table.Tbody>
      </Table>
    </div>
  );
}

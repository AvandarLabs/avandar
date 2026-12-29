import { Table } from "@mantine/core";
import css from "@/views/DataManagerApp/ApplyDictionariesView/PreviewDrawer/ApplyPreviewDrawer.module.css";
import { PreviewCellValue } from "@/views/DataManagerApp/ApplyDictionariesView/PreviewDrawer/PreviewCellValue";
import { getPreviewCellStatus } from "@/views/DataManagerApp/ApplyDictionariesView/PreviewDrawer/previewColumns";
import { PreviewHeaderCell } from "@/views/DataManagerApp/ApplyDictionariesView/PreviewDrawer/PreviewHeaderCell";
import type { PreviewColumnPlan } from "@/views/DataManagerApp/ApplyDictionariesView/PreviewDrawer/previewColumns";
import type {
  PreviewCell,
  PreviewRow,
} from "@/views/DataManagerApp/ApplyDictionariesView/usePreviewRows";
import type { ReactNode } from "react";

type Props = {
  /** The columns to show, with their index in every row. */
  shown: ReadonlyArray<{ index: number; plan: PreviewColumnPlan }>;
  rows: readonly PreviewRow[];
};

const EMPTY_CELL: PreviewCell = { raw: "", converted: undefined };

/**
 * The preview's rows: each shown column's stored values, what converted
 * columns turn them into, and which values stay unmatched.
 */
export function PreviewTable({ shown, rows }: Readonly<Props>): ReactNode {
  return (
    <Table stickyHeader fz="xs" verticalSpacing={4} horizontalSpacing="sm">
      <Table.Thead>
        <Table.Tr>
          {shown.map(({ index, plan }) => {
            return <PreviewHeaderCell key={index} plan={plan} />;
          })}
        </Table.Tr>
      </Table.Thead>
      <Table.Tbody>
        {rows.map((row, rowIndex) => {
          return (
            // The rows have no identity of their own; their order is fixed.
            <Table.Tr key={rowIndex}>
              {shown.map(({ index, plan }) => {
                const cell = row[index] ?? EMPTY_CELL;
                const status = getPreviewCellStatus(cell, plan.unmatchedKeys);
                return (
                  <Table.Td
                    key={index}
                    className={css.previewCell}
                    data-status={status}
                  >
                    <PreviewCellValue cell={cell} status={status} />
                  </Table.Td>
                );
              })}
            </Table.Tr>
          );
        })}
      </Table.Tbody>
    </Table>
  );
}

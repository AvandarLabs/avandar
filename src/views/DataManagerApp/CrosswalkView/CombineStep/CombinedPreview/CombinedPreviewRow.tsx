import { useLingui } from "@lingui/react/macro";
import { Table } from "@mantine/core";
import css from "@/views/DataManagerApp/CrosswalkView/CombineStep/CombinedPreview/CombinedPreview.module.css";
import type { CombinedPreviewRow as CombinedPreviewRowData } from "@/views/DataManagerApp/CrosswalkView/CombineStep/useCombinedPreview/useCombinedPreview";
import type { ReactNode } from "react";

type Props = {
  row: CombinedPreviewRowData;
  columnNames: readonly string[];
};

/** One data row in the combined dataset preview table. */
export function CombinedPreviewRow(props: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  return (
    <Table.Tr>
      {props.columnNames.map((name) => {
        const value = props.row[name];
        return (
          <Table.Td key={name} className={css.combinedPreviewCell}>
            {value === undefined ? (
              <span className={css.combinedPreviewEmpty}>{t`empty`}</span>
            ) : (
              value
            )}
          </Table.Td>
        );
      })}
    </Table.Tr>
  );
}

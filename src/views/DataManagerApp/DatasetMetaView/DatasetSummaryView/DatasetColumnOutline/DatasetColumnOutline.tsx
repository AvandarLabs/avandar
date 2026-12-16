import { Trans, useLingui } from "@lingui/react/macro";
import { Stack, Text } from "@mantine/core";
import css from "@/views/DataManagerApp/DatasetMetaView/DatasetSummaryView/DatasetColumnOutline/DatasetColumnOutline.module.css";
import { DatasetColumnOutlineItem } from "@/views/DataManagerApp/DatasetMetaView/DatasetSummaryView/DatasetColumnOutline/DatasetColumnOutlineItem";
import type { ReactNode } from "react";

type OutlineColumn = {
  name: string;
  dataType: string;
};

type Props = {
  columns: readonly OutlineColumn[];
  numRows: number;

  /** The column whose section is currently at the top of the reading area. */
  activeColumnName: string | undefined;
};

/**
 * The table of contents for a dataset summary: every column, its type, and
 * which one you are reading.
 *
 * It lives in the view's rail rather than to the left of the content. Put on
 * the leading edge it made three columns of links in a row, and the eye had
 * to cross two of them to reach the thing it came for.
 */
export function DatasetColumnOutline({
  columns,
  numRows,
  activeColumnName,
}: Readonly<Props>): ReactNode {
  const { t, i18n } = useLingui();

  return (
    <nav aria-label={t`Column outline`}>
      <Stack gap={2}>
        <Text className={css.datasetColumnOutlineSummaryLine}>
          <Trans>
            {columns.length} columns · {numRows.toLocaleString(i18n.locale)}{" "}
            rows
          </Trans>
        </Text>
        {columns.map((column) => {
          return (
            <DatasetColumnOutlineItem
              key={column.name}
              columnName={column.name}
              dataType={column.dataType}
              isActive={activeColumnName === column.name}
            />
          );
        })}
      </Stack>
    </nav>
  );
}

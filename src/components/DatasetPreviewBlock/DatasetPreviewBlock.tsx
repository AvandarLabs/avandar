import { prop } from "@avandar/utils";
import { Trans, useLingui } from "@lingui/react/macro";
import { Stack } from "@mantine/core";
import { useMemo } from "react";
import { AvaDataType } from "$/models/datasets/AvaDataType/AvaDataType";
import { DatasetPreviewColumnsSection } from "@/components/DatasetPreviewBlock/DatasetPreviewColumnsSection";
import { AppViewSection } from "@/components/layouts/AppView/AppViewSection/AppViewSection";
import { DataGrid } from "@/lib/ui/viz/DataGrid";
import type { ImportedDatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn.types";
import type { StackProps } from "@mantine/core";
import type { ReactNode } from "react";

type Props = {
  /** The preview rows to display in the data grid */
  previewRows: Array<Record<string, unknown>>;

  /** The column information to display in the details section */
  columns: readonly ImportedDatasetColumn[];

  /**
   * Controls for the preview, rendered above the grid. This is where the
   * re-parse settings go on the import flow.
   */
  previewControls?: ReactNode;
  /** Workbook preview strings already encode calendar wall time. */
  isXlsxPreview?: boolean;

  /** Overrides the row count shown beside the "Data preview" heading. */
  previewMeta?: ReactNode;

  /** Overrides the count shown beside the "Columns" heading. */
  columnsMeta?: ReactNode;
} & StackProps;

/**
 * The two things a user checks before trusting an import: the rows that came
 * out, and the type Avandar gave each column.
 *
 * Both are plain sections rather than panels: a heading and a count say what
 * an informational callout would take three sentences and a tinted panel to
 * say, and leave the width to the data.
 */
export function DatasetPreviewBlock({
  previewRows,
  columns,
  previewControls,
  isXlsxPreview,
  previewMeta,
  columnsMeta,
  ...stackProps
}: Props): JSX.Element {
  const { t } = useLingui();
  const columnNames = columns.map(prop("name"));

  // Temporal values come back from DuckDB as epoch milliseconds. Without
  // naming those columns the grid prints "1,740,182,400,000" where a date
  // belongs, and the preview stops being a preview.
  const dateColumnNames = useMemo(() => {
    return new Set(
      columns
        .filter((column) => {
          return !isXlsxPreview && AvaDataType.isTemporal(column.dataType);
        })
        .map(prop("name")),
    );
  }, [columns, isXlsxPreview]);

  return (
    <Stack gap="xl" {...stackProps}>
      <AppViewSection
        title={<Trans>Data preview</Trans>}
        meta={previewMeta ?? t`First ${previewRows.length} rows`}
      >
        <Stack gap="sm">
          {previewControls}
          <DataGrid
            columnNames={columnNames}
            data={previewRows}
            dateColumns={dateColumnNames}
            dateFormat="YYYY-MM-DD"
          />
        </Stack>
      </AppViewSection>
      <DatasetPreviewColumnsSection
        columns={columns}
        columnsMeta={columnsMeta}
      />
    </Stack>
  );
}

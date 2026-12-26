import { ObjectDescriptionList } from "@avandar/ui";
import { Trans, useLingui } from "@lingui/react/macro";
import { ScrollArea } from "@mantine/core";
import { avaDataTypeLabel } from "$/copy/avaDataTypeLabel";
import { AppViewSection } from "@/components/layouts/AppView/AppViewSection/AppViewSection";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { ImportedDatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn.types";
import type { ReactNode } from "react";

/**
 * Caps the column table at roughly a dozen rows. A wide dataset scrolls
 * inside the section; a narrow one takes only the height it needs, so a
 * five-column table does not sit in three hundred pixels of nothing. Do not
 * swap this for a fixed height, which is what causes that.
 */
const COLUMN_TABLE_MAX_HEIGHT = 380;

type Props = {
  columns: readonly ImportedDatasetColumn[];
  columnsMeta?: ReactNode;
};

/** Displays the scrollable column name and inferred type list for a preview. */
export function DatasetPreviewColumnsSection({
  columns,
  columnsMeta,
}: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const columnTableHeaders: Partial<Record<keyof DatasetColumn.T, string>> = {
    name: t`Name`,
    dataType: t`Type`,
  };

  return (
    <AppViewSection
      title={<Trans>Columns</Trans>}
      meta={columnsMeta ?? String(columns.length)}
    >
      <ScrollArea.Autosize mah={COLUMN_TABLE_MAX_HEIGHT} type="auto">
        <ObjectDescriptionList
          data={columns}
          renderAsTable
          renderTableHeader={(key: keyof DatasetColumn.T) => {
            // The same two words the saved dataset's column table uses, so a
            // user reads one vocabulary before and after the import.
            return columnTableHeaders[key];
          }}
          itemRenderOptions={{
            includeKeys: ["name", "dataType"],
            keyRenderOptions: {
              dataType: {
                // Translated, so the review shows the same words in every
                // locale that the saved dataset will.
                renderValue: avaDataTypeLabel,
              },
            },
          }}
        />
      </ScrollArea.Autosize>
    </AppViewSection>
  );
}

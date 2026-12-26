import { Tooltip } from "@avandar/ui";
import { useLingui } from "@lingui/react/macro";
import { Select } from "@mantine/core";
import type {
  DataSourceMetadata,
  GoogleSheetsDataSourceMetadata,
} from "./DatasetImportForm.types";
import type { ReactNode } from "react";

type Props = {
  metadata: GoogleSheetsDataSourceMetadata;
  onDataSourceMetadataChange: (options: DataSourceMetadata) => void;
};

/** Tab selector for Google Sheets imports. */
export function GoogleSheetsParseControls({
  metadata,
  onDataSourceMetadataChange,
}: Props): ReactNode {
  const { t } = useLingui();
  const { parseOptions, datasetLoadResult } = metadata;
  const tabOptions = datasetLoadResult.availableTabs.map((tab) => {
    return { value: String(tab.sheetId), label: tab.title };
  });
  const hasSingleTab = tabOptions.length === 1;

  // No header or rows-to-skip controls: a tab arrives as CSV and DuckDB's
  // CSV sniffer decides the header itself.
  return (
    <Tooltip
      label={t`There is only one tab in this spreadsheet.`}
      disabled={!hasSingleTab}
    >
      <Select
        label={t`Tab`}
        data={tabOptions}
        value={String(parseOptions.sheetId ?? datasetLoadResult.sheetId)}
        disabled={hasSingleTab}
        onChange={(value) => {
          const tab = datasetLoadResult.availableTabs.find((candidate) => {
            return String(candidate.sheetId) === value;
          });
          if (!tab) {
            return;
          }
          // Record both gid (export URL) and title (human label).
          onDataSourceMetadataChange({
            ...metadata,
            parseOptions: {
              ...parseOptions,
              sheetId: tab.sheetId,
              sheetName: tab.title,
            },
          });
        }}
      />
    </Tooltip>
  );
}

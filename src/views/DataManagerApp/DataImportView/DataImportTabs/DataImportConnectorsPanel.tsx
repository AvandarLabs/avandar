import { Stack } from "@mantine/core";
import { ConnectorsAdvisory } from "@/views/DataManagerApp/DataImportView/DataImportTabs/ConnectorsAdvisory/ConnectorsAdvisory";
import { GoogleSheetsImportView } from "@/views/DataManagerApp/DataImportView/GoogleSheetsImportView/GoogleSheetsImportView";
import { PostgresConnectorImportView } from "@/views/DataManagerApp/DataImportView/PostgresConnectorImportView/PostgresConnectorImportView";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { ReactNode } from "react";

type Props = {
  onSaveSuccess?: (dataset: Dataset.T) => void;
};

/** Connectors tab content combining Google Sheets, Postgres, and advisory. */
export function DataImportConnectorsPanel({ onSaveSuccess }: Props): ReactNode {
  return (
    <Stack gap="lg">
      <Stack gap="sm">
        <GoogleSheetsImportView onSaveSuccess={onSaveSuccess} />
        <PostgresConnectorImportView onSaveSuccess={onSaveSuccess} />
      </Stack>
      <ConnectorsAdvisory />
    </Stack>
  );
}

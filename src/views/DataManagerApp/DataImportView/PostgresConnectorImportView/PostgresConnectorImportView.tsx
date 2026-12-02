import { Box, Stack, type BoxProps } from "@mantine/core";
import { useState } from "react";
import { PostgresConnectorRow } from "@/views/DataManagerApp/DataImportView/PostgresConnectorImportView/PostgresConnectorRow";
import { PostgresConnectorSelectionBody } from "@/views/DataManagerApp/DataImportView/PostgresConnectorImportView/PostgresConnectorSelectionBody";
import { PostgresDatasetImportSection } from "@/views/DataManagerApp/DataImportView/PostgresConnectorImportView/PostgresDatasetImportSection";
import { useLoadPostgresTable } from "@/views/DataManagerApp/DataImportView/PostgresConnectorImportView/useLoadPostgresTable/useLoadPostgresTable";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { PostgresConnectionFormValues } from "@/views/DataManagerApp/DataImportView/PostgresConnectorImportView/useLoadPostgresTable/useLoadPostgresTable";

type Props = BoxProps & {
  /**
   * When set, this callback is invoked with the newly saved dataset instead
   * of the default navigation to the dataset detail page.
   */
  onSaveSuccess?: (dataset: Dataset.T) => void;
};

const EMPTY_FORM_VALUES: PostgresConnectionFormValues = {
  name: "",
  host: "",
  port: 5432,
  databaseName: "",
  username: "",
  password: "",
  sslMode: "require",
};

/**
 * Postgres connection picker/form plus the dataset import form after a
 * table or view is sniffed.
 */
export function PostgresConnectorImportView({
  onSaveSuccess,
  ...props
}: Props): JSX.Element {
  const load = useLoadPostgresTable();
  const [formValues, setFormValues] =
    useState<PostgresConnectionFormValues>(EMPTY_FORM_VALUES);

  return (
    <Box {...props}>
      <Stack gap="xl">
        <Stack gap="sm">
          <PostgresConnectorRow
            savedConnections={load.savedConnections}
            isLoadingSavedConnections={load.isLoadingSavedConnections}
            selectedConnectionId={load.selectedConnectionId}
            onSelectConnection={(id) => {
              setFormValues(EMPTY_FORM_VALUES);
              load.onSelectConnection(id);
            }}
          />
          <PostgresConnectorSelectionBody
            load={load}
            formValues={formValues}
            onFormValuesChange={setFormValues}
          />
        </Stack>
        <PostgresDatasetImportSection
          load={load}
          onSaveSuccess={onSaveSuccess}
        />
      </Stack>
    </Box>
  );
}

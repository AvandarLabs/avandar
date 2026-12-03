import { Stack } from "@mantine/core";
import { PostgresConnectionFields } from "@/views/DataManagerApp/DataImportView/PostgresConnectorImportView/PostgresConnectionForm/PostgresConnectionFields";
import css from "@/views/DataManagerApp/DataImportView/PostgresConnectorImportView/PostgresConnectionForm/PostgresConnectionForm.module.css";
import { PostgresConnectionFormFooter } from "@/views/DataManagerApp/DataImportView/PostgresConnectorImportView/PostgresConnectionForm/PostgresConnectionFormFooter";
import type {
  PostgresConnectionError,
  PostgresConnectionFormValues,
} from "@/views/DataManagerApp/DataImportView/PostgresConnectorImportView/useLoadPostgresTable/useLoadPostgresTable.types";

type Props = {
  formValues: PostgresConnectionFormValues;
  onFormValuesChange: (values: PostgresConnectionFormValues) => void;
  connectionError: PostgresConnectionError | undefined;
  isTestingConnection: boolean;
  onSubmit: () => void;
  onCancel: () => void;
};

/**
 * Controlled credentials form for adding a Postgres database, reporting
 * submission or cancellation back to its caller. Rendered by
 * `PostgresConnectorAccordion` when the user starts connecting a new database.
 */
export function PostgresConnectionForm({
  formValues,
  onFormValuesChange,
  connectionError,
  isTestingConnection,
  onSubmit,
  onCancel,
}: Readonly<Props>): JSX.Element {
  return (
    <form
      className={css.postgresConnectionForm}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
    >
      <Stack gap="sm">
        <PostgresConnectionFields
          formValues={formValues}
          onFormValuesChange={onFormValuesChange}
        />
        <PostgresConnectionFormFooter
          connectionError={connectionError}
          isTestingConnection={isTestingConnection}
          onCancel={onCancel}
        />
      </Stack>
    </form>
  );
}

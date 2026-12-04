import { useLingui } from "@lingui/react/macro";
import { TextInput } from "@mantine/core";
import { PostgresConnectionCredentialsRow } from "@/views/DataManagerApp/DataImportView/PostgresConnectorImportView/PostgresConnectionForm/PostgresConnectionCredentialsRow/PostgresConnectionCredentialsRow";
import { PostgresConnectionDatabaseRow } from "@/views/DataManagerApp/DataImportView/PostgresConnectorImportView/PostgresConnectionForm/PostgresConnectionDatabaseRow/PostgresConnectionDatabaseRow";
import { PostgresConnectionServerRow } from "@/views/DataManagerApp/DataImportView/PostgresConnectorImportView/PostgresConnectionForm/PostgresConnectionServerRow/PostgresConnectionServerRow";
import type { PostgresConnectionFormValues } from "@/views/DataManagerApp/DataImportView/PostgresConnectorImportView/useLoadPostgresTable/useLoadPostgresTable.types";

type Props = {
  formValues: PostgresConnectionFormValues;
  onFormValuesChange: (values: PostgresConnectionFormValues) => void;
};

/**
 * Label, server, database, and credentials fields rendered inside
 * `PostgresConnectionForm`.
 */
export function PostgresConnectionFields({
  formValues,
  onFormValuesChange,
}: Readonly<Props>): JSX.Element {
  const { t } = useLingui();

  return (
    <>
      <TextInput
        label={t`Label`}
        placeholder={t`Prod reporting replica`}
        value={formValues.name}
        onChange={(event) => {
          onFormValuesChange({
            ...formValues,
            name: event.currentTarget.value,
          });
        }}
      />
      <PostgresConnectionServerRow
        formValues={formValues}
        onFormValuesChange={onFormValuesChange}
      />
      <PostgresConnectionDatabaseRow
        formValues={formValues}
        onFormValuesChange={onFormValuesChange}
      />
      <PostgresConnectionCredentialsRow
        formValues={formValues}
        onFormValuesChange={onFormValuesChange}
      />
    </>
  );
}

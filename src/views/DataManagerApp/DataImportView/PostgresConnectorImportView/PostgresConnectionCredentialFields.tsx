import { useLingui } from "@lingui/react/macro";
import { PasswordInput, TextInput } from "@mantine/core";
import type { PostgresConnectionFormValues } from "@/views/DataManagerApp/DataImportView/PostgresConnectorImportView/useLoadPostgresTable/useLoadPostgresTable";
import type { ReactNode } from "react";

type Props = {
  formValues: PostgresConnectionFormValues;
  onFormValuesChange: (values: PostgresConnectionFormValues) => void;
};

/** Database name, username, and password inputs for a Postgres connection. */
export function PostgresConnectionCredentialFields({
  formValues,
  onFormValuesChange,
}: Readonly<Props>): ReactNode {
  const { t } = useLingui();

  return (
    <>
      <TextInput
        label={t`Database`}
        value={formValues.databaseName}
        onChange={(event) => {
          onFormValuesChange({
            ...formValues,
            databaseName: event.currentTarget.value,
          });
        }}
      />
      <TextInput
        label={t`Username`}
        value={formValues.username}
        onChange={(event) => {
          onFormValuesChange({
            ...formValues,
            username: event.currentTarget.value,
          });
        }}
      />
      <PasswordInput
        label={t`Password`}
        value={formValues.password}
        onChange={(event) => {
          onFormValuesChange({
            ...formValues,
            password: event.currentTarget.value,
          });
        }}
      />
    </>
  );
}

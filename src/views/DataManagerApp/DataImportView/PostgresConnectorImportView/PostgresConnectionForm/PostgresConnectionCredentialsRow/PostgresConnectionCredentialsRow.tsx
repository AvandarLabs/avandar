import { useLingui } from "@lingui/react/macro";
import { PasswordInput, TextInput } from "@mantine/core";
import css from "@/views/DataManagerApp/DataImportView/PostgresConnectorImportView/PostgresConnectionForm/PostgresConnectionCredentialsRow/PostgresConnectionCredentialsRow.module.css";
import type { PostgresConnectionFormValues } from "@/views/DataManagerApp/DataImportView/PostgresConnectorImportView/useLoadPostgresTable/useLoadPostgresTable.types";

type Props = {
  formValues: PostgresConnectionFormValues;
  onFormValuesChange: (values: PostgresConnectionFormValues) => void;
};

/**
 * Username and password inputs for `PostgresConnectionForm`, collapsing to one
 * column in narrow connector panels.
 */
export function PostgresConnectionCredentialsRow({
  formValues,
  onFormValuesChange,
}: Readonly<Props>): JSX.Element {
  const { t } = useLingui();

  return (
    <div className={css.postgresConnectionCredentialsRow}>
      <TextInput
        label={t`Username`}
        autoComplete="username"
        spellCheck={false}
        autoCapitalize="none"
        autoCorrect="off"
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
        autoComplete="current-password"
        value={formValues.password}
        onChange={(event) => {
          onFormValuesChange({
            ...formValues,
            password: event.currentTarget.value,
          });
        }}
      />
    </div>
  );
}

import { Select } from "@avandar/ui";
import { matchLiteral } from "@avandar/utils";
import { useLingui } from "@lingui/react/macro";
import { TextInput } from "@mantine/core";
import css from "@/views/DataManagerApp/DataImportView/PostgresConnectorImportView/PostgresConnectionForm/PostgresConnectionDatabaseRow/PostgresConnectionDatabaseRow.module.css";
import type { PostgresDatabaseConnection } from "$/models/connections/PostgresDatabaseConnection/PostgresDatabaseConnection";
import type { PostgresConnectionFormValues } from "@/views/DataManagerApp/DataImportView/PostgresConnectorImportView/useLoadPostgresTable/useLoadPostgresTable.types";

const SSL_MODES = [
  "require",
  "disable",
] as const satisfies readonly PostgresDatabaseConnection.SslMode[];

type Props = {
  formValues: PostgresConnectionFormValues;
  onFormValuesChange: (values: PostgresConnectionFormValues) => void;
};

/**
 * Database name and SSL mode inputs for `PostgresConnectionForm`, collapsing
 * to one column in narrow connector panels.
 */
export function PostgresConnectionDatabaseRow({
  formValues,
  onFormValuesChange,
}: Readonly<Props>): JSX.Element {
  const { t } = useLingui();

  return (
    <div className={css.postgresConnectionDatabaseRow}>
      <TextInput
        label={t`Database`}
        spellCheck={false}
        autoCapitalize="none"
        autoCorrect="off"
        value={formValues.databaseName}
        onChange={(event) => {
          onFormValuesChange({
            ...formValues,
            databaseName: event.currentTarget.value,
          });
        }}
      />
      <Select<PostgresDatabaseConnection.SslMode>
        label={t`SSL mode`}
        allowDeselect={false}
        data={SSL_MODES.map((mode) => {
          return {
            value: mode,
            label: matchLiteral(mode, {
              require: t`Require`,
              disable: t`Disable`,
            }),
          };
        })}
        value={formValues.sslMode}
        onChange={(value) => {
          if (value !== null) {
            onFormValuesChange({ ...formValues, sslMode: value });
          }
        }}
      />
    </div>
  );
}

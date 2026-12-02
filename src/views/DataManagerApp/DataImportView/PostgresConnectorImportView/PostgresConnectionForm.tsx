import { Callout } from "@avandar/ui";
import { Trans, useLingui } from "@lingui/react/macro";
import {
  Button,
  Group,
  NumberInput,
  PasswordInput,
  Select,
  Stack,
  Text,
  TextInput,
} from "@mantine/core";
import { IconAlertCircle } from "@tabler/icons-react";
import css from "@/views/DataManagerApp/DataImportView/PostgresConnectorImportView/PostgresConnectorImportView.module.css";
import type { PostgresDatabaseConnection } from "$/models/connections/PostgresDatabaseConnection/PostgresDatabaseConnection";
import type {
  PostgresConnectionError,
  PostgresConnectionFormValues,
} from "@/views/DataManagerApp/DataImportView/PostgresConnectorImportView/useLoadPostgresTable/useLoadPostgresTable";

const SSL_MODES = [
  "require",
  "disable",
] as const satisfies readonly PostgresDatabaseConnection.SslMode[];

type Props = {
  formValues: PostgresConnectionFormValues;
  onFormValuesChange: (values: PostgresConnectionFormValues) => void;
  connectionError: PostgresConnectionError | undefined;
  isTestingConnection: boolean;
  onSubmit: () => void;
  onCancel: () => void;
};

/**
 * The inline Postgres connection form (label, server, database, SSL mode, and
 * credentials) rendered inside the expanded Postgres connector accordion.
 */
export function PostgresConnectionForm({
  formValues,
  onFormValuesChange,
  connectionError,
  isTestingConnection,
  onSubmit,
  onCancel,
}: Readonly<Props>): JSX.Element {
  const { t } = useLingui();

  return (
    <form
      className={css.connectionForm}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
    >
      <Stack gap="sm">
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
        <div className={css.serverRow}>
          <TextInput
            label={t`Host`}
            placeholder={t`db.example.org`}
            spellCheck={false}
            autoCapitalize="none"
            autoCorrect="off"
            value={formValues.host}
            onChange={(event) => {
              onFormValuesChange({
                ...formValues,
                host: event.currentTarget.value,
              });
            }}
          />
          <NumberInput
            label={t`Port`}
            hideControls
            min={1}
            max={65535}
            allowDecimal={false}
            allowNegative={false}
            value={formValues.port}
            onChange={(value) => {
              onFormValuesChange({
                ...formValues,
                port: typeof value === "number" ? value : 5432,
              });
            }}
          />
        </div>
        <div className={css.databaseRow}>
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
          <Select
            label={t`SSL mode`}
            allowDeselect={false}
            data={SSL_MODES.map((mode) => {
              return {
                value: mode,
                label: mode === "require" ? t`Require` : t`Disable`,
              };
            })}
            value={formValues.sslMode}
            onChange={(value) => {
              const sslModes: readonly string[] = SSL_MODES;
              const isValidSslMode = value !== null && sslModes.includes(value);
              if (isValidSslMode) {
                onFormValuesChange({
                  ...formValues,
                  sslMode: value as PostgresDatabaseConnection.SslMode,
                });
              }
            }}
          />
        </div>
        <div className={css.credentialsRow}>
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
        <Text size="xs" c="dimmed">
          <Trans>
            The database user should ideally have read-only access to the table
            or view you plan to import.
          </Trans>
        </Text>
        {connectionError ? (
          <Callout.Error
            title={connectionError.title}
            titleOrder={3}
            titleSize="sm"
            message={connectionError.message}
            messageSize="sm"
            icon={<IconAlertCircle size={18} aria-hidden />}
          />
        ) : null}
        <Group gap="xs" pt="xxs">
          <Button type="submit" loading={isTestingConnection}>
            <Trans>Connect</Trans>
          </Button>
          <Button
            type="button"
            variant="subtle"
            color="neutral"
            disabled={isTestingConnection}
            onClick={onCancel}
          >
            <Trans>Cancel</Trans>
          </Button>
        </Group>
      </Stack>
    </form>
  );
}

import { Trans } from "@lingui/react/macro";
import { Button, Group, Stack, Text } from "@mantine/core";
import { PostgresConnectionCredentialFields } from "@/views/DataManagerApp/DataImportView/PostgresConnectorImportView/PostgresConnectionCredentialFields";
import { PostgresConnectionEndpointFields } from "@/views/DataManagerApp/DataImportView/PostgresConnectorImportView/PostgresConnectionEndpointFields";
import type {
  PostgresConnectionError,
  PostgresConnectionFormValues,
} from "@/views/DataManagerApp/DataImportView/PostgresConnectorImportView/useLoadPostgresTable/useLoadPostgresTable";

type Props = {
  formValues: PostgresConnectionFormValues;
  onFormValuesChange: (values: PostgresConnectionFormValues) => void;
  connectionError: PostgresConnectionError | undefined;
  isTestingConnection: boolean;
  onSubmit: () => void;
};

/** The inline "+ New database" connection form: host/port/credentials/SSL. */
export function PostgresConnectionForm({
  formValues,
  onFormValuesChange,
  connectionError,
  isTestingConnection,
  onSubmit,
}: Readonly<Props>): JSX.Element {
  return (
    <Stack gap="sm" maw="420px">
      <PostgresConnectionEndpointFields
        formValues={formValues}
        onFormValuesChange={onFormValuesChange}
      />
      <PostgresConnectionCredentialFields
        formValues={formValues}
        onFormValuesChange={onFormValuesChange}
      />
      <Text size="xs" c="dimmed">
        <Trans>
          The database user should ideally have read-only access to the table or
          view you plan to import.
        </Trans>
      </Text>
      {connectionError ? (
        <Text size="sm" c="error" role="alert">
          {connectionError.message}
        </Text>
      ) : null}
      <Group>
        <Button loading={isTestingConnection} onClick={onSubmit}>
          <Trans>Connect</Trans>
        </Button>
      </Group>
    </Stack>
  );
}

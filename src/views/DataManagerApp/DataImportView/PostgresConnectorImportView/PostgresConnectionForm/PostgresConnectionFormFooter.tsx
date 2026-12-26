import { Callout } from "@avandar/ui";
import { Trans } from "@lingui/react/macro";
import { Button, Group, Text } from "@mantine/core";
import { IconAlertCircle } from "@tabler/icons-react";
import type { PostgresConnectionError } from "@/views/DataManagerApp/DataImportView/PostgresConnectorImportView/useLoadPostgresTable/useLoadPostgresTable.types";

type Props = {
  connectionError: PostgresConnectionError | undefined;
  isTestingConnection: boolean;
  onCancel: () => void;
};

/**
 * Read-only access note, connection error alert, and submit/cancel controls
 * rendered at the bottom of `PostgresConnectionForm`.
 */
export function PostgresConnectionFormFooter({
  connectionError,
  isTestingConnection,
  onCancel,
}: Readonly<Props>): JSX.Element {
  return (
    <>
      <Text size="xs" c="dimmed">
        <Trans>
          The database user should ideally have read-only access to the table or
          view you plan to import.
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
    </>
  );
}

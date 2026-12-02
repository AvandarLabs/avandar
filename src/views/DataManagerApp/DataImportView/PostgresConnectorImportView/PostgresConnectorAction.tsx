import { Trans, useLingui } from "@lingui/react/macro";
import { Button, Loader, Select } from "@mantine/core";
import { formatSavedConnectionLabel } from "@/views/DataManagerApp/DataImportView/PostgresConnectorImportView/formatSavedConnectionLabel";
import { NEW_POSTGRES_DATABASE_VALUE } from "@/views/DataManagerApp/DataImportView/PostgresConnectorImportView/PostgresConnectorRow";
import type { DatabaseConnection } from "$/models/connections/DatabaseConnection/DatabaseConnection";
import type { PostgresDatabaseConnectionWithDetails } from "@/clients/connections/DatabaseConnectionClient";
import type { ReactNode } from "react";

type Props = {
  savedConnections: readonly PostgresDatabaseConnectionWithDetails[];
  isLoadingSavedConnections: boolean;
  selectedConnectionId: DatabaseConnection.Id | "new" | undefined;
  onSelectConnection: (id: DatabaseConnection.Id | "new") => void;
};

/** Right-side database selector or "Use a database" action for Postgres row. */
export function PostgresConnectorAction(props: Props): ReactNode {
  const { t } = useLingui();
  if (props.isLoadingSavedConnections) {
    return <Loader size="xs" />;
  }
  if (props.savedConnections.length === 0) {
    return (
      <Button
        variant="default"
        size="compact-sm"
        onClick={() => {
          props.onSelectConnection(NEW_POSTGRES_DATABASE_VALUE);
        }}
      >
        <Trans>Use a database</Trans>
      </Button>
    );
  }
  const options = [
    ...props.savedConnections.map((details) => {
      return {
        value: details.connection.id,
        label: formatSavedConnectionLabel(details),
      };
    }),
    { value: NEW_POSTGRES_DATABASE_VALUE, label: t`+ New database` },
  ];
  return (
    <Select
      aria-label={t`Database`}
      data={options}
      value={props.selectedConnectionId ?? null}
      onChange={(value) => {
        if (value !== null) {
          props.onSelectConnection(
            value === NEW_POSTGRES_DATABASE_VALUE
              ? NEW_POSTGRES_DATABASE_VALUE
              : (value as DatabaseConnection.Id),
          );
        }
      }}
    />
  );
}

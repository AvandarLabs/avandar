import { Plural, Trans } from "@lingui/react/macro";
import { Loader } from "@mantine/core";
import { IconDatabase } from "@tabler/icons-react";
import { ConnectorRow } from "@/views/DataManagerApp/DataImportView/ConnectorRow/ConnectorRow";
import { PostgresConnectorAction } from "@/views/DataManagerApp/DataImportView/PostgresConnectorImportView/PostgresConnectorAction";
import type { DatabaseConnection } from "$/models/connections/DatabaseConnection/DatabaseConnection";
import type { PostgresDatabaseConnectionWithDetails } from "@/clients/connections/DatabaseConnectionClient";
import type { ReactNode } from "react";

/** Sentinel Select value representing the inline "+ New database" form. */
export const NEW_POSTGRES_DATABASE_VALUE = "new" as const;

type Props = {
  savedConnections: PostgresDatabaseConnectionWithDetails[] | undefined;
  isLoadingSavedConnections: boolean;
  selectedConnectionId: DatabaseConnection.Id | "new" | undefined;
  onSelectConnection: (id: DatabaseConnection.Id | "new") => void;
};

/** Connector row showing saved Postgres count and database selector/action. */
export function PostgresConnectorRow(props: Props): ReactNode {
  const savedConnections = props.savedConnections ?? [];
  const connectorStatus = props.isLoadingSavedConnections ? (
    <Loader size="xs" />
  ) : savedConnections.length > 0 ? (
    <Plural
      value={savedConnections.length}
      one="# saved database available"
      other="# saved databases available"
    />
  ) : (
    <Trans>Import a table or view from a database your organization runs</Trans>
  );

  return (
    <ConnectorRow
      icon={<IconDatabase size={20} stroke={1.6} aria-hidden />}
      name={<Trans>Postgres</Trans>}
      status={connectorStatus}
      action={
        <PostgresConnectorAction
          savedConnections={savedConnections}
          isLoadingSavedConnections={props.isLoadingSavedConnections}
          selectedConnectionId={props.selectedConnectionId}
          onSelectConnection={props.onSelectConnection}
        />
      }
    />
  );
}

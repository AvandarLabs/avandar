import { Trans } from "@lingui/react/macro";
import { IconDatabase } from "@tabler/icons-react";
import { useId } from "react";
import { ConnectorRow } from "@/views/DataManagerApp/DataImportView/ConnectorRow/ConnectorRow";
import { PostgresAccordionBody } from "@/views/DataManagerApp/DataImportView/PostgresConnectorImportView/PostgresAccordionBody";
import { PostgresConnectorStatus } from "@/views/DataManagerApp/DataImportView/PostgresConnectorImportView/PostgresConnectorStatus";
import { PostgresHeaderAction } from "@/views/DataManagerApp/DataImportView/PostgresConnectorImportView/PostgresHeaderAction/PostgresHeaderAction";
import { usePostgresAccordionPanel } from "@/views/DataManagerApp/DataImportView/PostgresConnectorImportView/usePostgresAccordionPanel";
import type { PostgresTableLoad } from "@/views/DataManagerApp/DataImportView/PostgresConnectorImportView/useLoadPostgresTable/useLoadPostgresTable.types";

type Props = {
  load: Readonly<PostgresTableLoad>;
};

/**
 * Collapsible Postgres source picker rendered by `PostgresConnectorImportView`,
 * pairing `ConnectorRow` with the inline credentials form and saved-database
 * table selector.
 */
export function PostgresConnectorAccordion({
  load,
}: Readonly<Props>): JSX.Element {
  const panelId = useId();
  const panel = usePostgresAccordionPanel(load);

  return (
    <ConnectorRow
      icon={<IconDatabase size={20} stroke={1.6} aria-hidden />}
      name={<Trans>Postgres</Trans>}
      status={
        <PostgresConnectorStatus
          isLoadingSavedConnections={load.isLoadingSavedConnections}
          savedConnections={load.savedConnections}
        />
      }
      action={
        <PostgresHeaderAction
          isLoadingSavedConnections={load.isLoadingSavedConnections}
          hasSavedConnections={panel.hasSavedConnections}
          hasActiveConnection={panel.hasActiveConnection}
          isExpanded={panel.isExpanded}
          panelId={panelId}
          savedConnections={load.savedConnections}
          selectedConnectionId={load.selectedConnectionId}
          onPickConnection={panel.onPickConnection}
          onTogglePanel={panel.onTogglePanel}
        />
      }
      isExpanded={panel.isExpanded}
      panelId={panelId}
    >
      <PostgresAccordionBody load={load} panel={panel} />
    </ConnectorRow>
  );
}

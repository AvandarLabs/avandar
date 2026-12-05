import { useLingui } from "@lingui/react/macro";
import { Loader } from "@mantine/core";
import { EmptyDatabaseToggleAction } from "@/views/DataManagerApp/DataImportView/PostgresConnectorImportView/PostgresHeaderAction/EmptyDatabaseToggleAction";
import { SavedDatabasePickerAction } from "@/views/DataManagerApp/DataImportView/PostgresConnectorImportView/PostgresHeaderAction/SavedDatabasePickerAction/SavedDatabasePickerAction";
import type { PostgresTableLoad } from "@/views/DataManagerApp/DataImportView/PostgresConnectorImportView/useLoadPostgresTable/useLoadPostgresTable.types";

type Props = {
  isLoadingSavedConnections: boolean;
  hasSavedConnections: boolean;
  hasActiveConnection: boolean;
  isExpanded: boolean;
  panelId: string;
  savedConnections: PostgresTableLoad["savedConnections"];
  selectedConnectionId: PostgresTableLoad["selectedConnectionId"];
  onPickConnection: PostgresTableLoad["onSelectConnection"];
  onTogglePanel: () => void;
};

/**
 * Trailing header control for `PostgresConnectorAccordion`'s `ConnectorRow`,
 * exposing the disclosure toggle and saved-database picker.
 */
export function PostgresHeaderAction({
  isLoadingSavedConnections,
  hasSavedConnections,
  hasActiveConnection,
  isExpanded,
  panelId,
  savedConnections,
  selectedConnectionId,
  onPickConnection,
  onTogglePanel,
}: Readonly<Props>): JSX.Element {
  const { t } = useLingui();

  if (isLoadingSavedConnections) {
    return (
      <Loader size="xs" role="status" aria-label={t`Loading saved databases`} />
    );
  }

  if (hasSavedConnections) {
    return (
      <SavedDatabasePickerAction
        isExpanded={isExpanded}
        panelId={panelId}
        savedConnections={savedConnections}
        selectedConnectionId={selectedConnectionId}
        onPickConnection={onPickConnection}
        onTogglePanel={onTogglePanel}
      />
    );
  }

  return (
    <EmptyDatabaseToggleAction
      hasActiveConnection={hasActiveConnection}
      isExpanded={isExpanded}
      panelId={panelId}
      onTogglePanel={onTogglePanel}
    />
  );
}

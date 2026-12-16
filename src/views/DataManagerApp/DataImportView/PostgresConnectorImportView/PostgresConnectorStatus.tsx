import { Plural, Trans } from "@lingui/react/macro";
import type { PostgresTableLoad } from "@/views/DataManagerApp/DataImportView/PostgresConnectorImportView/useLoadPostgresTable/useLoadPostgresTable.types";

type Props = {
  isLoadingSavedConnections: boolean;
  savedConnections: PostgresTableLoad["savedConnections"];
};

/**
 * Subtitle status line rendered inside `PostgresConnectorAccordion`'s
 * `ConnectorRow`, showing either the saved-database count or the default
 * Postgres description.
 */
export function PostgresConnectorStatus({
  isLoadingSavedConnections,
  savedConnections = [],
}: Readonly<Props>): JSX.Element {
  if (!isLoadingSavedConnections && savedConnections.length > 0) {
    return (
      <Plural
        value={savedConnections.length}
        one="# saved database available"
        other="# saved databases available"
      />
    );
  }

  return (
    <Trans>Import a table or view from a database your organization runs</Trans>
  );
}

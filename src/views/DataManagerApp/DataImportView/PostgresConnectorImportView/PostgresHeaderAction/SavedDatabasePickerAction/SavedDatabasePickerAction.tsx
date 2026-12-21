import { Select, Tooltip } from "@avandar/ui";
import { useLingui } from "@lingui/react/macro";
import { ActionIcon, Group } from "@mantine/core";
import { formatSavedConnectionLabel } from "@/views/DataManagerApp/DataImportView/PostgresConnectorImportView/formatSavedConnectionLabel";
import { AccordionChevron } from "@/views/DataManagerApp/DataImportView/PostgresConnectorImportView/PostgresHeaderAction/AccordionChevron/AccordionChevron";
import css from "@/views/DataManagerApp/DataImportView/PostgresConnectorImportView/PostgresHeaderAction/SavedDatabasePickerAction/SavedDatabasePickerAction.module.css";
import type { DatabaseConnection } from "$/models/connections/DatabaseConnection/DatabaseConnection";
import type { PostgresDatabaseConnectionWithDetails } from "@/clients/connections/DatabaseConnectionClient";
import type { PostgresTableLoad } from "@/views/DataManagerApp/DataImportView/PostgresConnectorImportView/useLoadPostgresTable/useLoadPostgresTable.types";

const NEW_DATABASE_VALUE = "new" as const;

type DatabaseOption = {
  value: DatabaseConnection.Id | typeof NEW_DATABASE_VALUE;
  label: string;
};

type Props = {
  isExpanded: boolean;
  panelId: string;
  savedConnections: PostgresTableLoad["savedConnections"];
  selectedConnectionId: PostgresTableLoad["selectedConnectionId"];
  onPickConnection: PostgresTableLoad["onSelectConnection"];
  onTogglePanel: () => void;
};

/**
 * Maps saved Postgres connections plus the new-database entry to Select data.
 */
function _buildDatabaseOptions({
  savedConnections,
  newDatabaseLabel,
}: {
  savedConnections: readonly PostgresDatabaseConnectionWithDetails[];
  newDatabaseLabel: string;
}): DatabaseOption[] {
  return [
    ...savedConnections.map((details) => {
      return {
        value: details.connection.id,
        label: formatSavedConnectionLabel(details),
      };
    }),
    { value: NEW_DATABASE_VALUE, label: newDatabaseLabel },
  ];
}

/**
 * Saved-database picker paired with an accordion toggle button. Rendered by
 * `PostgresHeaderAction` once the workspace has at least one saved Postgres
 * database.
 */
export function SavedDatabasePickerAction({
  isExpanded,
  panelId,
  savedConnections = [],
  selectedConnectionId,
  onPickConnection,
  onTogglePanel,
}: Readonly<Props>): JSX.Element {
  const { t } = useLingui();
  const options = _buildDatabaseOptions({
    savedConnections,
    newDatabaseLabel: t`+ New database`,
  });

  return (
    <Group gap="xs" wrap="nowrap">
      <Select<DatabaseConnection.Id | typeof NEW_DATABASE_VALUE>
        size="xs"
        className={css.savedDatabasePickerActionSelect}
        aria-label={t`Database`}
        allowDeselect={false}
        data={options}
        value={selectedConnectionId ?? null}
        onChange={(value) => {
          if (value !== null) {
            onPickConnection(value);
          }
        }}
      />
      <Tooltip label={isExpanded ? t`Collapse` : t`Expand`}>
        <ActionIcon
          variant="subtle"
          color="neutral"
          size="sm"
          aria-expanded={isExpanded}
          aria-controls={panelId}
          aria-label={isExpanded ? t`Collapse Postgres` : t`Expand Postgres`}
          onClick={onTogglePanel}
        >
          <AccordionChevron size={16} isExpanded={isExpanded} />
        </ActionIcon>
      </Tooltip>
    </Group>
  );
}

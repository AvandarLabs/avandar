import { useState } from "react";
import type { DatabaseConnection } from "$/models/connections/DatabaseConnection/DatabaseConnection";
import type {
  PostgresConnectionFormValues,
  PostgresTableLoad,
} from "@/views/DataManagerApp/DataImportView/PostgresConnectorImportView/useLoadPostgresTable/useLoadPostgresTable.types";

const NEW_DATABASE_VALUE = "new" as const;

const EMPTY_FORM_VALUES: PostgresConnectionFormValues = {
  name: "",
  host: "",
  port: 5432,
  databaseName: "",
  username: "",
  password: "",
  sslMode: "require",
};

type ConnectionSelection = DatabaseConnection.Id | typeof NEW_DATABASE_VALUE;

/**
 * UI disclosure state and form field values returned by
 * `usePostgresAccordionPanel` for `PostgresConnectorAccordion`.
 */
export type PostgresAccordionPanelState = {
  formValues: PostgresConnectionFormValues;
  setFormValues: (values: PostgresConnectionFormValues) => void;
  hasSavedConnections: boolean;
  showForm: boolean;
  hasActiveConnection: boolean;
  isExpanded: boolean;
  onTogglePanel: () => void;
  onPickConnection: (value: ConnectionSelection) => void;
  onCancelConnectionForm: () => void;
};

/**
 * Owns the Postgres connector's disclosure state and draft credentials form
 * values on top of `useLoadPostgresTable`. Used by
 * `PostgresConnectorAccordion`.
 */
export function usePostgresAccordionPanel(
  load: Readonly<PostgresTableLoad>,
): PostgresAccordionPanelState {
  const [formValues, setFormValues] = useState(EMPTY_FORM_VALUES);
  const [isPanelCollapsed, setIsPanelCollapsed] = useState(false);
  const showForm = load.selectedConnectionId === NEW_DATABASE_VALUE;
  const isExpanded =
    !load.isLoadingSavedConnections &&
    !isPanelCollapsed &&
    load.selectedConnectionId !== undefined;

  const onTogglePanel = () => {
    if (isExpanded) {
      setIsPanelCollapsed(true);
    } else {
      setIsPanelCollapsed(false);
      if (load.selectedConnectionId === undefined) {
        load.onSelectConnection(NEW_DATABASE_VALUE);
      }
    }
  };
  const onPickConnection = (value: ConnectionSelection) => {
    setIsPanelCollapsed(false);
    setFormValues(EMPTY_FORM_VALUES);
    load.onSelectConnection(value);
  };
  const onCancelConnectionForm = () => {
    setIsPanelCollapsed(false);
    setFormValues(EMPTY_FORM_VALUES);
    load.onCancelConnectionForm();
  };

  return {
    formValues,
    setFormValues,
    hasSavedConnections: (load.savedConnections?.length ?? 0) > 0,
    showForm,
    hasActiveConnection: load.selectedConnectionId !== undefined && !showForm,
    isExpanded,
    onTogglePanel,
    onPickConnection,
    onCancelConnectionForm,
  };
}

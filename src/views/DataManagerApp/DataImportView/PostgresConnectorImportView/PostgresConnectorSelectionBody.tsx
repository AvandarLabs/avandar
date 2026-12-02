import { PostgresConnectionForm } from "@/views/DataManagerApp/DataImportView/PostgresConnectorImportView/PostgresConnectionForm";
import { NEW_POSTGRES_DATABASE_VALUE } from "@/views/DataManagerApp/DataImportView/PostgresConnectorImportView/PostgresConnectorRow";
import { PostgresRelationPicker } from "@/views/DataManagerApp/DataImportView/PostgresConnectorImportView/PostgresRelationPicker";
import type {
  PostgresConnectionFormValues,
  PostgresTableLoad,
} from "@/views/DataManagerApp/DataImportView/PostgresConnectorImportView/useLoadPostgresTable/useLoadPostgresTable";
import type { ReactNode } from "react";

type Props = {
  load: PostgresTableLoad;
  formValues: PostgresConnectionFormValues;
  onFormValuesChange: (values: PostgresConnectionFormValues) => void;
};

/** Inline new-database form or saved-database relation picker. */
export function PostgresConnectorSelectionBody({
  load,
  formValues,
  onFormValuesChange,
}: Props): ReactNode {
  if (load.selectedConnectionId === NEW_POSTGRES_DATABASE_VALUE) {
    return (
      <PostgresConnectionForm
        formValues={formValues}
        onFormValuesChange={onFormValuesChange}
        connectionError={load.connectionError}
        isTestingConnection={load.isTestingConnection}
        onSubmit={() => {
          load.onSubmitConnectionForm(formValues);
        }}
      />
    );
  }

  return (
    <PostgresRelationPicker
      relations={load.relations}
      selectedRelationId={load.selectedRelationId}
      isLoadingRelations={load.isLoadingRelations}
      isLoadingPreview={load.isLoadingPreview}
      connectionError={load.connectionError}
      onSelectRelation={load.onSelectRelation}
    />
  );
}

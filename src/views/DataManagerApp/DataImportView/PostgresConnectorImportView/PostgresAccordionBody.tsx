import { PostgresConnectionForm } from "@/views/DataManagerApp/DataImportView/PostgresConnectorImportView/PostgresConnectionForm/PostgresConnectionForm";
import { SavedConnectionPanel } from "@/views/DataManagerApp/DataImportView/PostgresConnectorImportView/SavedConnectionPanel/SavedConnectionPanel";
import type { PostgresTableLoad } from "@/views/DataManagerApp/DataImportView/PostgresConnectorImportView/useLoadPostgresTable/useLoadPostgresTable.types";
import type { PostgresAccordionPanelState } from "@/views/DataManagerApp/DataImportView/PostgresConnectorImportView/usePostgresAccordionPanel";

type Props = {
  load: Readonly<PostgresTableLoad>;
  panel: Readonly<PostgresAccordionPanelState>;
};

/**
 * Expanded panel body rendered inside `PostgresConnectorAccordion`'s
 * `ConnectorRow`, switching between the credentials form and the saved
 * database relation picker.
 */
export function PostgresAccordionBody({
  load,
  panel,
}: Readonly<Props>): JSX.Element {
  if (panel.showForm) {
    return (
      <PostgresConnectionForm
        formValues={panel.formValues}
        onFormValuesChange={panel.setFormValues}
        connectionError={load.connectionError}
        isTestingConnection={load.isTestingConnection}
        onSubmit={() => {
          load.onSubmitConnectionForm(panel.formValues);
        }}
        onCancel={panel.onCancelConnectionForm}
      />
    );
  }

  return (
    <SavedConnectionPanel
      relations={load.relations}
      isLoadingRelations={load.isLoadingRelations}
      connectionError={load.connectionError}
      selectedRelationId={load.selectedRelationId}
      onSelectRelation={load.onSelectRelation}
      isLoadingPreview={load.isLoadingPreview}
    />
  );
}

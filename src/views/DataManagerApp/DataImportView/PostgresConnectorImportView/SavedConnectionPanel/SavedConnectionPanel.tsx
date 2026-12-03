import { Callout } from "@avandar/ui";
import { Trans } from "@lingui/react/macro";
import { Stack } from "@mantine/core";
import { IconAlertCircle } from "@tabler/icons-react";
import { LoadingStatusMessage } from "@/views/DataManagerApp/DataImportView/PostgresConnectorImportView/SavedConnectionPanel/LoadingStatusMessage";
import { RelationPickerSection } from "@/views/DataManagerApp/DataImportView/PostgresConnectorImportView/SavedConnectionPanel/RelationPickerSection";
import type { PostgresConnectionError } from "@/views/DataManagerApp/DataImportView/PostgresConnectorImportView/useLoadPostgresTable/useLoadPostgresTable.types";
import type { ConnectorRelation } from "@sbfn/connectors/Connector";

type Props = {
  relations: readonly ConnectorRelation[] | undefined;
  isLoadingRelations: boolean;
  connectionError: PostgresConnectionError | undefined;
  selectedRelationId: string | undefined;
  onSelectRelation: (relationId: string) => void;
  isLoadingPreview: boolean;
};

/**
 * Accordion panel body rendered by `PostgresConnectorAccordion` for an active
 * Postgres connection, showing relation loading state, connection errors, the
 * schema-grouped table/view picker, and preview loading state.
 */
export function SavedConnectionPanel({
  relations,
  isLoadingRelations,
  connectionError,
  selectedRelationId,
  onSelectRelation,
  isLoadingPreview,
}: Readonly<Props>): JSX.Element {
  return (
    <Stack gap="sm">
      {isLoadingRelations ? (
        <LoadingStatusMessage>
          <Trans>Loading tables and views...</Trans>
        </LoadingStatusMessage>
      ) : null}

      {/* A saved connection has no form to show this inside of, so a listing
          or preview failure needs its own surface here. */}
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

      {relations !== undefined ? (
        <RelationPickerSection
          relations={relations}
          selectedRelationId={selectedRelationId}
          onSelectRelation={onSelectRelation}
        />
      ) : null}

      {isLoadingPreview ? (
        <LoadingStatusMessage>
          <Trans>Loading preview...</Trans>
        </LoadingStatusMessage>
      ) : null}
    </Stack>
  );
}

import { propEq } from "@avandar/utils";
import { useCallback } from "react";
import type { DatabaseConnection } from "$/models/connections/DatabaseConnection/DatabaseConnection";
import type { PostgresTableDataset } from "$/models/datasets/PostgresTableDataset/PostgresTableDataset";
import type { PostgresTableDataSourceMetadata } from "@/views/DataManagerApp/DataImportView/DatasetImportForm/DatasetImportForm.types";
import type { FileParseOptions } from "@/views/DataManagerApp/DataImportView/DatasetImportForm/useSaveDataset/useSaveDataset";
import type {
  PostgresConnectionError,
  PostgresTableLoad,
} from "@/views/DataManagerApp/DataImportView/PostgresConnectorImportView/useLoadPostgresTable/useLoadPostgresTable.types";
import type { PreviewRelationVariables } from "@/views/DataManagerApp/DataImportView/PostgresConnectorImportView/useLoadPostgresTable/usePostgresConnectorMutations";
import type { ConnectorRelation } from "@sbfn/connectors/Connector";

const POSTGRES_RELATION_KINDS = [
  "table",
  "view",
] as const satisfies readonly PostgresTableDataset.RelationKind[];

function _isPostgresRelationKind(
  kind: string,
): kind is PostgresTableDataset.RelationKind {
  return (POSTGRES_RELATION_KINDS as readonly string[]).includes(kind);
}

function useRequestValidPostgresPreview(options: {
  relations: ConnectorRelation[] | undefined;
  selectedConnectionId: DatabaseConnection.Id | "new" | undefined;
  requestPreview: (variables: PreviewRelationVariables) => void;
}): (relationId: string) => void {
  const { relations, selectedConnectionId, requestPreview } = options;
  return useCallback(
    (relationId: string) => {
      const relation = relations?.find(propEq("relationId", relationId));
      if (
        !relation ||
        selectedConnectionId === undefined ||
        selectedConnectionId === "new" ||
        !_isPostgresRelationKind(relation.kind)
      ) {
        return;
      }
      requestPreview({
        connectionId: selectedConnectionId,
        relationId,
        relationKind: relation.kind,
      });
    },
    [relations, selectedConnectionId, requestPreview],
  );
}

/** Input dependencies for `usePostgresRelationHandlers`. */
export type PostgresRelationHandlersOptions = {
  relations: ConnectorRelation[] | undefined;
  selectedConnectionId: DatabaseConnection.Id | "new" | undefined;
  selectedRelationId: string | undefined;
  setSelectedRelationId: (id: string | undefined) => void;
  setDataSourceMetadata: (
    metadata: PostgresTableDataSourceMetadata | undefined,
  ) => void;
  setConnectionError: (error: PostgresConnectionError | undefined) => void;
  forgetPreviewRequest: () => void;
  requestPreview: (variables: PreviewRelationVariables) => void;
};

/** Selection and reparse callbacks for Postgres tables and views. */
export function usePostgresRelationHandlers(
  options: PostgresRelationHandlersOptions,
): Pick<PostgresTableLoad, "onSelectRelation" | "onRequestDataReparse"> {
  const {
    selectedRelationId,
    setSelectedRelationId,
    setDataSourceMetadata,
    setConnectionError,
    forgetPreviewRequest,
  } = options;
  const requestIfValid = useRequestValidPostgresPreview(options);

  const onSelectRelation = useCallback(
    (relationId: string) => {
      setSelectedRelationId(relationId);
      setDataSourceMetadata(undefined);
      setConnectionError(undefined);
      forgetPreviewRequest();
      requestIfValid(relationId);
    },
    [
      setSelectedRelationId,
      setDataSourceMetadata,
      setConnectionError,
      forgetPreviewRequest,
      requestIfValid,
    ],
  );

  const onRequestDataReparse = useCallback(
    async (parseOptions: FileParseOptions) => {
      if (
        parseOptions.type === "postgres_table" &&
        selectedRelationId !== undefined
      ) {
        requestIfValid(selectedRelationId);
      }
    },
    [requestIfValid, selectedRelationId],
  );

  return { onSelectRelation, onRequestDataReparse };
}

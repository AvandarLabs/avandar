import { propEq } from "@avandar/utils";
import { useCallback, useEffect, useState } from "react";
import { DatabaseConnectionClient } from "@/clients/connections/DatabaseConnectionClient";
import { useCurrentWorkspace } from "@/hooks/workspaces/useCurrentWorkspace";
import {
  useListPostgresRelationsMutation,
  usePreviewPostgresRelationMutation,
  useSubmitPostgresConnectionMutation,
} from "@/views/DataManagerApp/DataImportView/PostgresConnectorImportView/useLoadPostgresTable/usePostgresConnectorMutations";
import type { DatabaseConnection } from "$/models/connections/DatabaseConnection/DatabaseConnection";
import type { PostgresDatabaseConnection } from "$/models/connections/PostgresDatabaseConnection/PostgresDatabaseConnection";
import type { PostgresTableDataset } from "$/models/datasets/PostgresTableDataset/PostgresTableDataset";
import type { PostgresDatabaseConnectionWithDetails } from "@/clients/connections/DatabaseConnectionClient";
import type { PostgresTableDataSourceMetadata } from "@/views/DataManagerApp/DataImportView/DatasetImportForm/DatasetImportForm.types";
import type { FileParseOptions } from "@/views/DataManagerApp/DataImportView/DatasetImportForm/useSaveDataset/useSaveDataset";
import type { PreviewRelationVariables } from "@/views/DataManagerApp/DataImportView/PostgresConnectorImportView/useLoadPostgresTable/usePostgresConnectorMutations";
import type {
  ConnectorErrorCode,
  ConnectorRelation,
} from "@sbfn/connectors/Connector";

/** The connection form's own fields, never retained once saved. */
export type PostgresConnectionFormValues = {
  name: string;
  host: string;
  port: number;
  databaseName: string;
  username: string;
  password: string;
  sslMode: PostgresDatabaseConnection.SslMode;
};

/** The error shape surfaced inline under the connection form or picker. */
export type PostgresConnectionError = {
  code: ConnectorErrorCode | undefined;
  title: string;
  message: string;
};

/** `useLoadPostgresTable`'s return value: connection/relation/preview state. */
export type PostgresTableLoad = {
  savedConnections: PostgresDatabaseConnectionWithDetails[] | undefined;
  isLoadingSavedConnections: boolean;
  selectedConnectionId: DatabaseConnection.Id | "new" | undefined;
  onSelectConnection: (id: DatabaseConnection.Id | "new") => void;
  onSubmitConnectionForm: (values: PostgresConnectionFormValues) => void;
  isTestingConnection: boolean;
  connectionError: PostgresConnectionError | undefined;
  relations: ConnectorRelation[] | undefined;
  isLoadingRelations: boolean;
  selectedRelationId: string | undefined;
  onSelectRelation: (relationId: string) => void;
  isLoadingPreview: boolean;
  previewRows: Array<Record<string, unknown>> | undefined;
  dataSourceMetadata: PostgresTableDataSourceMetadata | undefined;
  setDataSourceMetadata: (
    metadata: PostgresTableDataSourceMetadata | undefined,
  ) => void;
  isLoadingPostgresTable: boolean;
  onRequestDataReparse: (parseOptions: FileParseOptions) => Promise<void>;
};

const POSTGRES_RELATION_KINDS = [
  "table",
  "view",
] as const satisfies readonly PostgresTableDataset.RelationKind[];

function _isPostgresRelationKind(
  kind: string,
): kind is PostgresTableDataset.RelationKind {
  return (POSTGRES_RELATION_KINDS as readonly string[]).includes(kind);
}

function _getMostRecentConnection(
  connections: readonly PostgresDatabaseConnectionWithDetails[],
): PostgresDatabaseConnectionWithDetails | undefined {
  return [...connections].sort((a, b) => {
    const aTime = a.postgres.lastVerifiedAt ?? a.connection.createdAt;
    const bTime = b.postgres.lastVerifiedAt ?? b.connection.createdAt;
    return bTime.localeCompare(aTime);
  })[0];
}

function useDefaultMostRecentConnection(options: {
  savedConnections: PostgresDatabaseConnectionWithDetails[] | undefined;
  selectedConnectionId: DatabaseConnection.Id | "new" | undefined;
  setSelectedConnectionId: (id: DatabaseConnection.Id | "new") => void;
  requestRelations: (connectionId: DatabaseConnection.Id) => void;
}): void {
  const {
    savedConnections,
    selectedConnectionId,
    setSelectedConnectionId,
    requestRelations,
  } = options;
  useEffect(
    function selectMostRecentConnectionOnLoad() {
      if (selectedConnectionId !== undefined || !savedConnections) {
        return;
      }
      if (savedConnections.length === 0) {
        setSelectedConnectionId("new");
        return;
      }
      const mostRecent = _getMostRecentConnection(savedConnections);
      if (mostRecent) {
        setSelectedConnectionId(mostRecent.connection.id);
        requestRelations(mostRecent.connection.id);
      }
    },
    [
      savedConnections,
      selectedConnectionId,
      setSelectedConnectionId,
      requestRelations,
    ],
  );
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

type RelationHandlersOptions = {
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

function usePostgresRelationHandlers(
  options: RelationHandlersOptions,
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

type PostgresSelectionState = {
  selectedConnectionId: DatabaseConnection.Id | "new" | undefined;
  setSelectedConnectionId: (id: DatabaseConnection.Id | "new") => void;
  connectionError: PostgresConnectionError | undefined;
  setConnectionError: (error: PostgresConnectionError | undefined) => void;
  relations: ConnectorRelation[] | undefined;
  setRelations: (relations: ConnectorRelation[] | undefined) => void;
  selectedRelationId: string | undefined;
  setSelectedRelationId: (id: string | undefined) => void;
  dataSourceMetadata: PostgresTableDataSourceMetadata | undefined;
  setDataSourceMetadata: (
    metadata: PostgresTableDataSourceMetadata | undefined,
  ) => void;
  resetForConnection: (id: DatabaseConnection.Id | "new") => void;
};

function usePostgresSelectionState(): PostgresSelectionState {
  const [selectedConnectionId, setSelectedConnectionId] = useState<
    DatabaseConnection.Id | "new" | undefined
  >();
  const [connectionError, setConnectionError] =
    useState<PostgresConnectionError>();
  const [relations, setRelations] = useState<ConnectorRelation[]>();
  const [selectedRelationId, setSelectedRelationId] = useState<string>();
  const [dataSourceMetadata, setDataSourceMetadata] =
    useState<PostgresTableDataSourceMetadata>();

  const resetForConnection = useCallback(
    (id: DatabaseConnection.Id | "new") => {
      setSelectedConnectionId(id);
      setConnectionError(undefined);
      setRelations(undefined);
      setSelectedRelationId(undefined);
      setDataSourceMetadata(undefined);
    },
    [],
  );

  return {
    selectedConnectionId,
    setSelectedConnectionId,
    connectionError,
    setConnectionError,
    relations,
    setRelations,
    selectedRelationId,
    setSelectedRelationId,
    dataSourceMetadata,
    setDataSourceMetadata,
    resetForConnection,
  };
}

type PostgresMutationsAndSelectionResult = {
  onSelectConnection: (id: DatabaseConnection.Id | "new") => void;
  onSubmitConnectionForm: (values: PostgresConnectionFormValues) => void;
  isTestingConnection: boolean;
  isLoadingRelations: boolean;
  isLoadingPreview: boolean;
  forgetPreviewRequest: () => void;
  requestPreview: (variables: PreviewRelationVariables) => void;
};

function useSelectPostgresConnectionCallback(options: {
  resetForConnection: (id: DatabaseConnection.Id | "new") => void;
  forgetListRequest: () => void;
  forgetPreviewRequest: () => void;
  forgetSubmitRequest: () => void;
  requestRelations: (id: DatabaseConnection.Id) => void;
}): (id: DatabaseConnection.Id | "new") => void {
  const {
    resetForConnection,
    forgetListRequest,
    forgetPreviewRequest,
    forgetSubmitRequest,
    requestRelations,
  } = options;
  return useCallback(
    (id: DatabaseConnection.Id | "new") => {
      resetForConnection(id);
      forgetListRequest();
      forgetPreviewRequest();
      forgetSubmitRequest();
      if (id !== "new") {
        requestRelations(id);
      }
    },
    [
      forgetListRequest,
      forgetPreviewRequest,
      forgetSubmitRequest,
      requestRelations,
      resetForConnection,
    ],
  );
}

function usePostgresMutationsAndSelection(
  savedConnections: PostgresDatabaseConnectionWithDetails[] | undefined,
  state: ReturnType<typeof usePostgresSelectionState>,
): PostgresMutationsAndSelectionResult {
  const list = useListPostgresRelationsMutation(state);
  const preview = usePreviewPostgresRelationMutation(state);
  const submit = useSubmitPostgresConnectionMutation({
    ...state,
    forgetOtherRequests: () => {
      list.forgetListRequest();
      preview.forgetPreviewRequest();
    },
  });
  useDefaultMostRecentConnection({
    savedConnections,
    selectedConnectionId: state.selectedConnectionId,
    setSelectedConnectionId: state.setSelectedConnectionId,
    requestRelations: list.requestRelations,
  });
  const onSelectConnection = useSelectPostgresConnectionCallback({
    resetForConnection: state.resetForConnection,
    forgetListRequest: list.forgetListRequest,
    forgetPreviewRequest: preview.forgetPreviewRequest,
    forgetSubmitRequest: submit.forgetSubmitRequest,
    requestRelations: list.requestRelations,
  });
  return {
    onSelectConnection,
    onSubmitConnectionForm: submit.onSubmitConnectionForm,
    isTestingConnection: submit.isTestingConnection,
    isLoadingRelations: list.isLoadingRelations,
    isLoadingPreview: preview.isLoadingPreview,
    forgetPreviewRequest: preview.forgetPreviewRequest,
    requestPreview: preview.requestPreview,
  };
}

/**
 * Owns the Postgres connector's connection picker/form state, the picked
 * relation, and the fetched preview. Does not save the dataset to the
 * backend database (that is `useSaveDataset`).
 */
export function useLoadPostgresTable(): PostgresTableLoad {
  const workspace = useCurrentWorkspace();
  const [savedConnections, isLoadingSavedConnections] =
    DatabaseConnectionClient.useGetAllPostgres({ workspaceId: workspace.id });
  const state = usePostgresSelectionState();
  const mutations = usePostgresMutationsAndSelection(savedConnections, state);
  const relationHandlers = usePostgresRelationHandlers({
    ...state,
    forgetPreviewRequest: mutations.forgetPreviewRequest,
    requestPreview: mutations.requestPreview,
  });

  return {
    savedConnections,
    isLoadingSavedConnections,
    selectedConnectionId: state.selectedConnectionId,
    onSelectConnection: mutations.onSelectConnection,
    onSubmitConnectionForm: mutations.onSubmitConnectionForm,
    isTestingConnection: mutations.isTestingConnection,
    connectionError: state.connectionError,
    relations: state.relations,
    isLoadingRelations: mutations.isLoadingRelations,
    selectedRelationId: state.selectedRelationId,
    isLoadingPreview: mutations.isLoadingPreview,
    previewRows: state.dataSourceMetadata?.datasetLoadResult.previewRows,
    dataSourceMetadata: state.dataSourceMetadata,
    setDataSourceMetadata: state.setDataSourceMetadata,
    isLoadingPostgresTable: mutations.isLoadingPreview,
    ...relationHandlers,
  };
}

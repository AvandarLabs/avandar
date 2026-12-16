import { isNonEmptyArray, propEq } from "@avandar/utils";
import { useCallback, useEffect, useRef, useState } from "react";
import { DatabaseConnectionClient } from "@/clients/connections/DatabaseConnectionClient";
import { useCurrentWorkspace } from "@/hooks/workspaces/useCurrentWorkspace";
import {
  useListPostgresRelationsMutation,
  usePreviewPostgresRelationMutation,
  useSubmitPostgresConnectionMutation,
} from "@/views/DataManagerApp/DataImportView/PostgresConnectorImportView/useLoadPostgresTable/usePostgresConnectorMutations";
import { usePostgresRelationHandlers } from "@/views/DataManagerApp/DataImportView/PostgresConnectorImportView/useLoadPostgresTable/usePostgresRelationHandlers";
import type { DatabaseConnection } from "$/models/connections/DatabaseConnection/DatabaseConnection";
import type { PostgresDatabaseConnectionWithDetails } from "@/clients/connections/DatabaseConnectionClient";
import type { PostgresTableDataSourceMetadata } from "@/views/DataManagerApp/DataImportView/DatasetImportForm/DatasetImportForm.types";
import type {
  PostgresConnectionError,
  PostgresConnectionFormValues,
  PostgresTableLoad,
} from "@/views/DataManagerApp/DataImportView/PostgresConnectorImportView/useLoadPostgresTable/useLoadPostgresTable.types";
import type { PreviewRelationVariables } from "@/views/DataManagerApp/DataImportView/PostgresConnectorImportView/useLoadPostgresTable/usePostgresConnectorMutations";
import type { ConnectorRelation } from "@sbfn/connectors/Connector";
import type { MutableRefObject } from "react";

function _getMostRecentConnection(
  connections: readonly PostgresDatabaseConnectionWithDetails[],
): PostgresDatabaseConnectionWithDetails | undefined {
  return [...connections].sort((a, b) => {
    const aTime = a.postgres.lastVerifiedAt ?? a.connection.createdAt;
    const bTime = b.postgres.lastVerifiedAt ?? b.connection.createdAt;
    return bTime.localeCompare(aTime);
  })[0];
}

function _findFallbackSavedConnectionId({
  savedConnections,
  lastSavedConnectionId,
}: {
  savedConnections:
    | readonly PostgresDatabaseConnectionWithDetails[]
    | undefined;
  lastSavedConnectionId: DatabaseConnection.Id | undefined;
}): DatabaseConnection.Id | undefined {
  if (!isNonEmptyArray(savedConnections)) {
    return undefined;
  }
  const rememberedConnection =
    lastSavedConnectionId !== undefined
      ? savedConnections.find(propEq("connection.id", lastSavedConnectionId))
      : undefined;
  return (
    rememberedConnection?.connection.id ??
    _getMostRecentConnection(savedConnections)?.connection.id
  );
}

type UseDefaultMostRecentConnectionOptions = {
  savedConnections: PostgresDatabaseConnectionWithDetails[] | undefined;
  selectedConnectionId: DatabaseConnection.Id | "new" | undefined;
  hasAutoSelectedRef: MutableRefObject<boolean>;
  lastSavedConnectionIdRef: MutableRefObject<DatabaseConnection.Id | undefined>;
  setSelectedConnectionId: (
    id: DatabaseConnection.Id | "new" | undefined,
  ) => void;
  requestRelations: (connectionId: DatabaseConnection.Id) => void;
};

function useDefaultMostRecentConnection(
  options: UseDefaultMostRecentConnectionOptions,
): void {
  const {
    savedConnections,
    selectedConnectionId,
    hasAutoSelectedRef,
    lastSavedConnectionIdRef,
    setSelectedConnectionId,
    requestRelations,
  } = options;

  // Defaults the picker to the most-recently-verified saved connection, and
  // eagerly lists its tables, so a returning user sees the table picker
  // without an extra click. When no databases are saved yet, the connector
  // stays collapsed until the user explicitly opens the form.
  useEffect(
    function selectMostRecentConnectionOnLoad() {
      if (
        hasAutoSelectedRef.current ||
        selectedConnectionId !== undefined ||
        !isNonEmptyArray(savedConnections)
      ) {
        return;
      }
      hasAutoSelectedRef.current = true;
      const mostRecent = _getMostRecentConnection(savedConnections);
      if (mostRecent) {
        lastSavedConnectionIdRef.current = mostRecent.connection.id;
        setSelectedConnectionId(mostRecent.connection.id);
        requestRelations(mostRecent.connection.id);
      }
    },
    [
      hasAutoSelectedRef,
      lastSavedConnectionIdRef,
      requestRelations,
      savedConnections,
      selectedConnectionId,
      setSelectedConnectionId,
    ],
  );
}

type PostgresSelectionState = {
  selectedConnectionId: DatabaseConnection.Id | "new" | undefined;
  setSelectedConnectionId: (
    id: DatabaseConnection.Id | "new" | undefined,
  ) => void;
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
  hasAutoSelectedRef: MutableRefObject<boolean>;
  lastSavedConnectionIdRef: MutableRefObject<DatabaseConnection.Id | undefined>;
  clearSelectionState: () => void;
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
  const hasAutoSelectedRef = useRef(false);
  const lastSavedConnectionIdRef = useRef<DatabaseConnection.Id | undefined>(
    undefined,
  );

  const clearSelectionState = useCallback(() => {
    setConnectionError(undefined);
    setRelations(undefined);
    setSelectedRelationId(undefined);
    setDataSourceMetadata(undefined);
  }, []);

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
    hasAutoSelectedRef,
    lastSavedConnectionIdRef,
    clearSelectionState,
  };
}

type PostgresMutationsAndSelectionResult = {
  onSelectConnection: (id: DatabaseConnection.Id | "new") => void;
  onCancelConnectionForm: () => void;
  onSubmitConnectionForm: (values: PostgresConnectionFormValues) => void;
  isTestingConnection: boolean;
  isLoadingRelations: boolean;
  isLoadingPreview: boolean;
  forgetPreviewRequest: () => void;
  requestPreview: (variables: PreviewRelationVariables) => void;
};

function useSelectPostgresConnectionCallback(options: {
  state: PostgresSelectionState;
  clearActiveConnectionState: () => void;
  requestRelations: (id: DatabaseConnection.Id) => void;
}): (id: DatabaseConnection.Id | "new") => void {
  const { state, clearActiveConnectionState, requestRelations } = options;
  const {
    hasAutoSelectedRef,
    lastSavedConnectionIdRef,
    setSelectedConnectionId,
  } = state;

  return useCallback(
    (id: DatabaseConnection.Id | "new") => {
      hasAutoSelectedRef.current = true;
      if (id !== "new") {
        lastSavedConnectionIdRef.current = id;
      }
      setSelectedConnectionId(id);
      clearActiveConnectionState();
      if (id !== "new") {
        requestRelations(id);
      }
    },
    [
      clearActiveConnectionState,
      hasAutoSelectedRef,
      lastSavedConnectionIdRef,
      requestRelations,
      setSelectedConnectionId,
    ],
  );
}

function useCancelPostgresConnectionCallback(options: {
  savedConnections: PostgresDatabaseConnectionWithDetails[] | undefined;
  state: PostgresSelectionState;
  clearActiveConnectionState: () => void;
  onSelectConnection: (id: DatabaseConnection.Id | "new") => void;
}): () => void {
  const {
    savedConnections,
    state,
    clearActiveConnectionState,
    onSelectConnection,
  } = options;
  const {
    hasAutoSelectedRef,
    lastSavedConnectionIdRef,
    setSelectedConnectionId,
  } = state;

  return useCallback(() => {
    hasAutoSelectedRef.current = true;
    const fallbackConnectionId = _findFallbackSavedConnectionId({
      savedConnections,
      lastSavedConnectionId: lastSavedConnectionIdRef.current,
    });
    if (fallbackConnectionId) {
      onSelectConnection(fallbackConnectionId);
      return;
    }
    setSelectedConnectionId(undefined);
    clearActiveConnectionState();
  }, [
    clearActiveConnectionState,
    hasAutoSelectedRef,
    lastSavedConnectionIdRef,
    onSelectConnection,
    savedConnections,
    setSelectedConnectionId,
  ]);
}

function usePostgresConnectorMutations(state: PostgresSelectionState) {
  const { requestRelations, forgetListRequest, isLoadingRelations } =
    useListPostgresRelationsMutation(state);
  const { requestPreview, forgetPreviewRequest, isLoadingPreview } =
    usePreviewPostgresRelationMutation(state);
  const { onSubmitConnectionForm, forgetSubmitRequest, isTestingConnection } =
    useSubmitPostgresConnectionMutation({
      ...state,
      onConnectionSaved: (savedConnectionId) => {
        state.hasAutoSelectedRef.current = true;
        state.lastSavedConnectionIdRef.current = savedConnectionId;
        state.setSelectedConnectionId(savedConnectionId);
      },
      forgetOtherRequests: () => {
        forgetListRequest();
        forgetPreviewRequest();
      },
    });
  const { clearSelectionState } = state;
  const clearActiveConnectionState = useCallback(() => {
    clearSelectionState();
    forgetListRequest();
    forgetPreviewRequest();
    forgetSubmitRequest();
  }, [
    clearSelectionState,
    forgetListRequest,
    forgetPreviewRequest,
    forgetSubmitRequest,
  ]);

  return {
    requestRelations,
    requestPreview,
    forgetPreviewRequest,
    onSubmitConnectionForm,
    isLoadingRelations,
    isLoadingPreview,
    isTestingConnection,
    clearActiveConnectionState,
  };
}

function usePostgresMutationsAndSelection({
  savedConnections,
  state,
}: {
  savedConnections: PostgresDatabaseConnectionWithDetails[] | undefined;
  state: PostgresSelectionState;
}): PostgresMutationsAndSelectionResult {
  const mutations = usePostgresConnectorMutations(state);
  useDefaultMostRecentConnection({
    ...state,
    savedConnections,
    requestRelations: mutations.requestRelations,
  });
  const onSelectConnection = useSelectPostgresConnectionCallback({
    state,
    clearActiveConnectionState: mutations.clearActiveConnectionState,
    requestRelations: mutations.requestRelations,
  });
  const onCancelConnectionForm = useCancelPostgresConnectionCallback({
    savedConnections,
    state,
    clearActiveConnectionState: mutations.clearActiveConnectionState,
    onSelectConnection,
  });

  return {
    onSelectConnection,
    onCancelConnectionForm,
    onSubmitConnectionForm: mutations.onSubmitConnectionForm,
    isTestingConnection: mutations.isTestingConnection,
    isLoadingRelations: mutations.isLoadingRelations,
    isLoadingPreview: mutations.isLoadingPreview,
    forgetPreviewRequest: mutations.forgetPreviewRequest,
    requestPreview: mutations.requestPreview,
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
  const mutations = usePostgresMutationsAndSelection({
    savedConnections,
    state,
  });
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
    onCancelConnectionForm: mutations.onCancelConnectionForm,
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

export type {
  PostgresConnectionError,
  PostgresConnectionFormValues,
  PostgresTableLoad,
} from "@/views/DataManagerApp/DataImportView/PostgresConnectorImportView/useLoadPostgresTable/useLoadPostgresTable.types";

import { useMutation } from "@avandar/query-hooks";
import { useLingui } from "@lingui/react/macro";
import { useCallback } from "react";
import { DatabaseConnectionClient } from "@/clients/connections/DatabaseConnectionClient";
import { useCurrentWorkspace } from "@/hooks/workspaces/useCurrentWorkspace";
import { Logger } from "@/utils/Logger";
import { postgresConnectorImportErrorCopy } from "@/views/DataManagerApp/copy/postgresConnectorImportErrorCopy/postgresConnectorImportErrorCopy";
import { listPostgresRelations } from "@/views/DataManagerApp/DataImportView/PostgresConnectorImportView/useLoadPostgresTable/listPostgresRelations";
import { previewPostgresRelation } from "@/views/DataManagerApp/DataImportView/PostgresConnectorImportView/useLoadPostgresTable/previewPostgresRelation/previewPostgresRelation";
import { testAndSavePostgresConnection } from "@/views/DataManagerApp/DataImportView/PostgresConnectorImportView/useLoadPostgresTable/testAndSavePostgresConnection";
import { useLatestRequest } from "@/views/DataManagerApp/DataImportView/PostgresConnectorImportView/useLoadPostgresTable/useLatestRequest";
import type { DatabaseConnection } from "$/models/connections/DatabaseConnection/DatabaseConnection";
import type { PostgresTableDataSourceMetadata } from "@/views/DataManagerApp/DataImportView/DatasetImportForm/DatasetImportForm.types";
import type {
  PostgresConnectionError,
  PostgresConnectionFormValues,
} from "@/views/DataManagerApp/DataImportView/PostgresConnectorImportView/useLoadPostgresTable/useLoadPostgresTable.types";
import type { I18n } from "@lingui/core";
import type {
  ConnectorErrorCode,
  ConnectorRelation,
} from "@sbfn/connectors/Connector";

type ListRelationsVariables = { connectionId: DatabaseConnection.Id };

/** Input shape for requesting a Postgres table/view preview. */
export type PreviewRelationVariables = Parameters<
  typeof previewPostgresRelation
>[0];

/** Converts a failed `connectors` request into the error shown inline. */
function _toConnectionError(
  options: Readonly<{ error: unknown; i18n: I18n }>,
): PostgresConnectionError {
  const { error, i18n } = options;
  const code =
    error instanceof Error && "code" in error
      ? (error as { code: ConnectorErrorCode }).code
      : undefined;
  return { code, ...postgresConnectorImportErrorCopy({ code, i18n }) };
}

/** Mutation + stale-request guard for listing relations of a connection. */
export function useListPostgresRelationsMutation(options: {
  setConnectionError: (error: PostgresConnectionError | undefined) => void;
  setRelations: (relations: ConnectorRelation[] | undefined) => void;
}): {
  requestRelations: (connectionId: DatabaseConnection.Id) => void;
  forgetListRequest: () => void;
  isLoadingRelations: boolean;
} {
  const { i18n } = useLingui();
  const latestListRequest = useLatestRequest<ListRelationsVariables>();
  const [listRelations, isLoadingRelations] = useMutation({
    mutationFn: (params: ListRelationsVariables) => {
      return listPostgresRelations(params.connectionId);
    },
    onSuccess: (newRelations, variables) => {
      if (!latestListRequest.isLatest(variables)) {
        return;
      }
      options.setConnectionError(undefined);
      options.setRelations(newRelations);
    },
    onError: (error, variables) => {
      Logger.error(error, { devMsg: "Failed to list Postgres relations" });
      if (!latestListRequest.isLatest(variables)) {
        return;
      }
      options.setConnectionError(_toConnectionError({ error, i18n }));
    },
  });
  const requestRelations = useCallback(
    (connectionId: DatabaseConnection.Id) => {
      listRelations(latestListRequest.claim({ connectionId }));
    },
    [latestListRequest, listRelations],
  );
  return {
    requestRelations,
    forgetListRequest: latestListRequest.forget,
    isLoadingRelations,
  };
}

type SubmitConnectionMutationResult = {
  onSubmitConnectionForm: (values: PostgresConnectionFormValues) => void;
  forgetSubmitRequest: () => void;
  isTestingConnection: boolean;
};

/** Builds the mutation that tests and saves a connection in one workspace. */
function _makeSubmitMutationFn({
  workspaceId,
  i18n,
}: {
  workspaceId: Parameters<
    typeof testAndSavePostgresConnection
  >[0]["workspaceId"];
  i18n: I18n;
}): (
  values: PostgresConnectionFormValues,
) => ReturnType<typeof testAndSavePostgresConnection> {
  return (values: PostgresConnectionFormValues) => {
    return testAndSavePostgresConnection({ workspaceId, values, i18n });
  };
}

/** Mutation + stale-request guard for testing and saving a new connection. */
export function useSubmitPostgresConnectionMutation(options: {
  forgetOtherRequests: () => void;
  setConnectionError: (error: PostgresConnectionError | undefined) => void;
  onConnectionSaved: (id: DatabaseConnection.Id) => void;
  setRelations: (relations: ConnectorRelation[] | undefined) => void;
}): SubmitConnectionMutationResult {
  const { i18n } = useLingui();
  const workspace = useCurrentWorkspace();
  const latestSubmitRequest = useLatestRequest<PostgresConnectionFormValues>();
  const [submitConnectionForm, isTestingConnection] = useMutation({
    queryToInvalidate: [DatabaseConnectionClient.getClientName()],
    mutationFn: _makeSubmitMutationFn({ workspaceId: workspace.id, i18n }),
    onSuccess: (result, variables) => {
      if (!latestSubmitRequest.isLatest(variables)) {
        return;
      }
      options.forgetOtherRequests();
      options.setConnectionError(undefined);
      options.onConnectionSaved(result.connectionId as DatabaseConnection.Id);
      options.setRelations(result.relations);
    },
    onError: (error: unknown, variables) => {
      Logger.error(error, { devMsg: "Postgres test-and-save failed" });
      if (latestSubmitRequest.isLatest(variables)) {
        options.setConnectionError(_toConnectionError({ error, i18n }));
      }
    },
  });
  const onSubmitConnectionForm = useCallback(
    (values: PostgresConnectionFormValues) => {
      submitConnectionForm(latestSubmitRequest.claim(values));
    },
    [latestSubmitRequest, submitConnectionForm],
  );
  return {
    onSubmitConnectionForm,
    forgetSubmitRequest: latestSubmitRequest.forget,
    isTestingConnection,
  };
}

/** Mutation + stale-request guard for previewing a selected relation. */
export function usePreviewPostgresRelationMutation(options: {
  setConnectionError: (error: PostgresConnectionError | undefined) => void;
  setDataSourceMetadata: (
    metadata: PostgresTableDataSourceMetadata | undefined,
  ) => void;
}): {
  requestPreview: (variables: PreviewRelationVariables) => void;
  forgetPreviewRequest: () => void;
  isLoadingPreview: boolean;
} {
  const { i18n } = useLingui();
  const latestPreviewRequest = useLatestRequest<PreviewRelationVariables>();
  const [previewRelation, isLoadingPreview] = useMutation({
    mutationFn: previewPostgresRelation,
    onSuccess: (metadata, variables) => {
      if (!latestPreviewRequest.isLatest(variables)) {
        return;
      }
      options.setConnectionError(undefined);
      options.setDataSourceMetadata(metadata);
    },
    onError: (error, variables) => {
      Logger.error(error, { devMsg: "Failed to preview Postgres relation" });
      if (!latestPreviewRequest.isLatest(variables)) {
        return;
      }
      options.setConnectionError(_toConnectionError({ error, i18n }));
    },
  });
  const requestPreview = useCallback(
    (variables: PreviewRelationVariables) => {
      previewRelation(latestPreviewRequest.claim(variables));
    },
    [latestPreviewRequest, previewRelation],
  );
  return {
    requestPreview,
    forgetPreviewRequest: latestPreviewRequest.forget,
    isLoadingPreview,
  };
}

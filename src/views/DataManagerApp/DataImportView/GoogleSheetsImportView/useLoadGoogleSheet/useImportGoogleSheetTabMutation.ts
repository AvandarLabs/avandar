import { useMutation } from "@avandar/query-hooks";
import { useLingui } from "@lingui/react/macro";
import { useCurrentUser } from "@/hooks/users/useCurrentUser";
import { useCurrentWorkspace } from "@/hooks/workspaces/useCurrentWorkspace";
import { Logger } from "@/utils/Logger";
import { notifyError } from "@/utils/notifications/notify";
import { getGoogleSheetImportErrorCopy } from "@/views/DataManagerApp/DataImportView/GoogleSheetsImportView/getGoogleSheetImportErrorCopy";
import { loadGoogleSheetTab } from "@/views/DataManagerApp/DataImportView/GoogleSheetsImportView/useLoadGoogleSheet/loadGoogleSheetTab";
import type { User } from "$/models/User/User";
import type { GoogleSheetsDataSourceMetadata } from "@/views/DataManagerApp/DataImportView/DatasetImportForm/DatasetImportForm.types";
import type { GoogleSheetTabImportRequest } from "@/views/DataManagerApp/DataImportView/GoogleSheetsImportView/useLoadGoogleSheet/useLoadGoogleSheet.types";

/** Mutation that downloads one chosen tab as CSV and sniffs its schema. */
export function useImportGoogleSheetTabMutation(
  setDataSourceMetadata: (
    metadata: GoogleSheetsDataSourceMetadata | undefined,
  ) => void,
): readonly [
  importGoogleSheetTab: (params: Readonly<GoogleSheetTabImportRequest>) => void,
  isLoadingSheet: boolean,
] {
  const { i18n } = useLingui();
  const user = useCurrentUser();
  const workspace = useCurrentWorkspace();

  const [importGoogleSheetTab, isLoadingSheet] = useMutation({
    mutationFn: (params: Readonly<GoogleSheetTabImportRequest>) => {
      return loadGoogleSheetTab(params, {
        userId: user!.id as User.Id,
        workspaceId: workspace.id,
      });
    },
    onSuccess: (loadResult, inputParams) => {
      setDataSourceMetadata({
        sourceType: "google_sheets",
        googleAccountId: inputParams.sheet.googleAccountId,
        googleDocumentId: inputParams.sheet.documentId,
        datasetLoadResult: loadResult,
        parseOptions: {
          type: "google_sheets",
          sheetName: loadResult.sheetName,
          sheetId: loadResult.sheetId,
        },
      });
    },
    onError: (error) => {
      Logger.error(error, { devMsg: "Google Sheet tab failed to load" });
      notifyError(getGoogleSheetImportErrorCopy({ error, i18n }));
    },
  });

  return [importGoogleSheetTab, isLoadingSheet] as const;
}

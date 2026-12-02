import { useMutation } from "@avandar/query-hooks";
import { useLingui } from "@lingui/react/macro";
import { getGoogleSheetTabs } from "$/connectors/googleSheets/GoogleDriveClient/GoogleDriveClient";
import { uuid } from "$/lib/uuid";
import { useCurrentUser } from "@/hooks/users/useCurrentUser";
import { useCurrentWorkspace } from "@/hooks/workspaces/useCurrentWorkspace";
import { Logger } from "@/utils/Logger";
import { notifyError } from "@/utils/notifications/notify";
import { getGoogleSheetImportErrorCopy } from "@/views/DataManagerApp/DataImportView/GoogleSheetsImportView/getGoogleSheetImportErrorCopy";
import { loadGoogleSheetTab } from "@/views/DataManagerApp/DataImportView/GoogleSheetsImportView/useLoadGoogleSheet/loadGoogleSheetTab";
import type { GoogleSheetTab } from "$/connectors/googleSheets/GoogleDriveClient/GoogleDriveClient.types";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { UserId } from "$/models/User/User.types";
import type { GoogleSheetsDataSourceMetadata } from "@/views/DataManagerApp/DataImportView/DatasetImportForm/DatasetImportForm.types";
import type {
  GoogleSheetTabImportRequest,
  PickedGoogleSheet,
} from "@/views/DataManagerApp/DataImportView/GoogleSheetsImportView/useLoadGoogleSheet/useLoadGoogleSheet.types";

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
        userId: user!.id as UserId,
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

/** Mutation that lists a workbook's tabs and auto-imports single-tab sheets. */
export function useListGoogleSheetTabsMutation(options: {
  setAvailableTabs: (tabs: GoogleSheetTab[] | undefined) => void;
  setSelectedTabId: (sheetId: number | undefined) => void;
  importGoogleSheetTab: (params: Readonly<GoogleSheetTabImportRequest>) => void;
}): readonly [
  listGoogleSheetTabs: (
    params: Readonly<{ sheet: PickedGoogleSheet }>,
  ) => void,
  isListingTabs: boolean,
] {
  const { i18n } = useLingui();

  const [listGoogleSheetTabs, isListingTabs] = useMutation({
    mutationFn: async (
      params: Readonly<{ sheet: PickedGoogleSheet }>,
    ): Promise<GoogleSheetTab[]> => {
      return await getGoogleSheetTabs({
        fileId: params.sheet.documentId,
        accessToken: params.sheet.accessToken,
      });
    },
    onSuccess: (tabs, inputParams) => {
      options.setAvailableTabs(tabs);
      options.setSelectedTabId(tabs[0]?.sheetId);
      // Auto-import a one-tab workbook immediately since there is no choice.
      const onlyTab = tabs.length === 1 ? tabs[0] : undefined;
      if (onlyTab) {
        options.importGoogleSheetTab({
          sheet: inputParams.sheet,
          tab: onlyTab,
          availableTabs: tabs,
          newDatasetId: uuid() as Dataset.Id,
        });
      }
    },
    onError: (error) => {
      Logger.error(error, { devMsg: "Google Sheet tab list failed to load" });
      notifyError(getGoogleSheetImportErrorCopy({ error, i18n }));
    },
  });

  return [listGoogleSheetTabs, isListingTabs] as const;
}

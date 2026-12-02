import { useMutation } from "@avandar/query-hooks";
import { useLingui } from "@lingui/react/macro";
import { getGoogleSheetTabs } from "$/connectors/googleSheets/GoogleDriveClient/GoogleDriveClient";
import { uuid } from "$/lib/uuid";
import { Logger } from "@/utils/Logger";
import { notifyError } from "@/utils/notifications/notify";
import { getGoogleSheetImportErrorCopy } from "@/views/DataManagerApp/DataImportView/GoogleSheetsImportView/getGoogleSheetImportErrorCopy";
import type { GoogleSheetTab } from "$/connectors/googleSheets/GoogleDriveClient/GoogleDriveClient.types";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type {
  GoogleSheetTabImportRequest,
  PickedGoogleSheet,
} from "@/views/DataManagerApp/DataImportView/GoogleSheetsImportView/useLoadGoogleSheet/useLoadGoogleSheet.types";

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

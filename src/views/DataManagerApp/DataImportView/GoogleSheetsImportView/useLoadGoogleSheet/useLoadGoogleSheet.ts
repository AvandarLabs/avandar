import { useLingui } from "@lingui/react/macro";
import { useCallback, useState } from "react";
import { uuid } from "$/lib/uuid";
import { getGoogleSheetTabFromWorkbook } from "@/views/DataManagerApp/DataImportView/GoogleSheetsImportView/useLoadGoogleSheet/getGoogleSheetTabFromWorkbook";
import { useImportGoogleSheetTabMutation } from "@/views/DataManagerApp/DataImportView/GoogleSheetsImportView/useLoadGoogleSheet/useImportGoogleSheetTabMutation";
import { useListGoogleSheetTabsMutation } from "@/views/DataManagerApp/DataImportView/GoogleSheetsImportView/useLoadGoogleSheet/useListGoogleSheetTabsMutation";
import type { GoogleSheetTab } from "$/connectors/googleSheets/GoogleDriveClient/GoogleDriveClient.types";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { GoogleToken } from "@/lib/hooks/useGooglePickerAPI";
import type { GPickerDocumentObject } from "@/lib/types/google-picker";
import type { GoogleSheetsDataSourceMetadata } from "@/views/DataManagerApp/DataImportView/DatasetImportForm/DatasetImportForm.types";
import type { FileParseOptions } from "@/views/DataManagerApp/DataImportView/DatasetImportForm/useSaveDataset/useSaveDataset";
import type {
  GoogleSheetLoad,
  GoogleSheetTabImportRequest,
  PickedGoogleSheet,
} from "@/views/DataManagerApp/DataImportView/GoogleSheetsImportView/useLoadGoogleSheet/useLoadGoogleSheet.types";

export type { GoogleSheetLoad } from "@/views/DataManagerApp/DataImportView/GoogleSheetsImportView/useLoadGoogleSheet/useLoadGoogleSheet.types";

type UseProcessSelectedGoogleSheetTabOptions = {
  pickedSheet: PickedGoogleSheet | undefined;
  availableTabs: GoogleSheetTab[] | undefined;
  selectedTabId: number | undefined;
  datasetIdToDrop: Dataset.Id | undefined;
  importGoogleSheetTab: (params: Readonly<GoogleSheetTabImportRequest>) => void;
};

function useProcessSelectedGoogleSheetTab(
  options: UseProcessSelectedGoogleSheetTabOptions,
): () => void {
  const {
    pickedSheet,
    availableTabs,
    selectedTabId,
    datasetIdToDrop,
    importGoogleSheetTab,
  } = options;
  return useCallback(() => {
    const tab = availableTabs?.find((candidate) => {
      return candidate.sheetId === selectedTabId;
    });
    if (!pickedSheet || !tab || !availableTabs) {
      return;
    }
    importGoogleSheetTab({
      sheet: pickedSheet,
      tab,
      availableTabs,
      newDatasetId: uuid() as Dataset.Id,
      datasetIdToDrop,
    });
  }, [
    availableTabs,
    datasetIdToDrop,
    importGoogleSheetTab,
    pickedSheet,
    selectedTabId,
  ]);
}

type UseReparseGoogleSheetTabOptions = {
  pickedSheet: PickedGoogleSheet | undefined;
  availableTabs: GoogleSheetTab[] | undefined;
  dataSourceMetadata: GoogleSheetsDataSourceMetadata | undefined;
  importGoogleSheetTab: (params: Readonly<GoogleSheetTabImportRequest>) => void;
};

function useReparseGoogleSheetTab(
  options: UseReparseGoogleSheetTabOptions,
): (parseOptions: FileParseOptions) => Promise<void> {
  const {
    pickedSheet,
    availableTabs,
    dataSourceMetadata,
    importGoogleSheetTab,
  } = options;
  return useCallback(
    async (parseOptions: FileParseOptions) => {
      if (parseOptions.type !== "google_sheets" || !pickedSheet) {
        return;
      }
      const tabs =
        availableTabs ?? dataSourceMetadata?.datasetLoadResult.availableTabs;
      const tab = getGoogleSheetTabFromWorkbook({
        availableTabs: tabs,
        parseOptions,
        fallback: dataSourceMetadata?.datasetLoadResult,
      });
      if (!tab) {
        return;
      }
      importGoogleSheetTab({
        sheet: pickedSheet,
        tab,
        availableTabs: tabs ?? [tab],
        newDatasetId: uuid() as Dataset.Id,
        datasetIdToDrop: dataSourceMetadata?.datasetLoadResult.datasetId,
      });
    },
    [availableTabs, dataSourceMetadata, importGoogleSheetTab, pickedSheet],
  );
}

type PickerCallbacksOptions = {
  setPickedSheet: (sheet: PickedGoogleSheet | undefined) => void;
  setAvailableTabs: (tabs: GoogleSheetTab[] | undefined) => void;
  setSelectedTabId: (sheetId: number | undefined) => void;
  setDataSourceMetadata: (
    metadata: GoogleSheetsDataSourceMetadata | undefined,
  ) => void;
  listGoogleSheetTabs: (params: Readonly<{ sheet: PickedGoogleSheet }>) => void;
};

function useGoogleSheetPickerCallbacks(
  options: PickerCallbacksOptions,
): Pick<GoogleSheetLoad, "onGoogleSheetPicked" | "onPickerCancel"> {
  const { t } = useLingui();
  const {
    setPickedSheet,
    setAvailableTabs,
    setSelectedTabId,
    setDataSourceMetadata,
    listGoogleSheetTabs,
  } = options;
  const resetSelection = useCallback(() => {
    setAvailableTabs(undefined);
    setSelectedTabId(undefined);
    setDataSourceMetadata(undefined);
  }, [setAvailableTabs, setSelectedTabId, setDataSourceMetadata]);

  const onGoogleSheetPicked = useCallback(
    (params: {
      document: GPickerDocumentObject;
      googleAccount: GoogleToken;
    }) => {
      const sheet: PickedGoogleSheet = {
        documentId: params.document.id,
        spreadsheetName: params.document.name ?? t`Google Sheet`,
        googleAccountId: params.googleAccount.google_account_id,
        accessToken: params.googleAccount.access_token,
      };
      setPickedSheet(sheet);
      resetSelection();
      listGoogleSheetTabs({ sheet });
    },
    [listGoogleSheetTabs, resetSelection, setPickedSheet, t],
  );
  const onPickerCancel = useCallback(() => {
    setPickedSheet(undefined);
    resetSelection();
  }, [resetSelection, setPickedSheet]);
  return { onGoogleSheetPicked, onPickerCancel };
}

type UseGoogleSheetSelectionStateResult = {
  pickedSheet: PickedGoogleSheet | undefined;
  setPickedSheet: (sheet: PickedGoogleSheet | undefined) => void;
  availableTabs: GoogleSheetTab[] | undefined;
  setAvailableTabs: (tabs: GoogleSheetTab[] | undefined) => void;
  selectedTabId: number | undefined;
  setSelectedTabId: (sheetId: number | undefined) => void;
  dataSourceMetadata: GoogleSheetsDataSourceMetadata | undefined;
  setDataSourceMetadata: (
    metadata: GoogleSheetsDataSourceMetadata | undefined,
  ) => void;
};

function useGoogleSheetSelectionState(): UseGoogleSheetSelectionStateResult {
  const [pickedSheet, setPickedSheet] = useState<PickedGoogleSheet>();
  const [availableTabs, setAvailableTabs] = useState<GoogleSheetTab[]>();
  const [selectedTabId, setSelectedTabId] = useState<number>();
  const [dataSourceMetadata, setDataSourceMetadata] =
    useState<GoogleSheetsDataSourceMetadata>();
  return {
    pickedSheet,
    setPickedSheet,
    availableTabs,
    setAvailableTabs,
    selectedTabId,
    setSelectedTabId,
    dataSourceMetadata,
    setDataSourceMetadata,
  };
}

/**
 * Owns listing a picked spreadsheet's tabs, downloading the one the user
 * chooses, and re-importing it on demand. Does not save the dataset to the
 * backend database (that is `useSaveDataset`).
 */
export function useLoadGoogleSheet(): GoogleSheetLoad {
  const state = useGoogleSheetSelectionState();
  const [importGoogleSheetTab, isLoadingSheet] =
    useImportGoogleSheetTabMutation(state.setDataSourceMetadata);
  const [listGoogleSheetTabs, isListingTabs] = useListGoogleSheetTabsMutation({
    ...state,
    importGoogleSheetTab,
  });
  const pickerCallbacks = useGoogleSheetPickerCallbacks({
    ...state,
    listGoogleSheetTabs,
  });
  const onProcessSelectedTab = useProcessSelectedGoogleSheetTab({
    ...state,
    datasetIdToDrop: state.dataSourceMetadata?.datasetLoadResult.datasetId,
    importGoogleSheetTab,
  });
  const onRequestDataReparse = useReparseGoogleSheetTab({
    ...state,
    importGoogleSheetTab,
  });

  return {
    pickedSheet: state.pickedSheet,
    availableTabs: state.availableTabs,
    selectedTabId: state.selectedTabId,
    setSelectedTabId: state.setSelectedTabId,
    previewRows: state.dataSourceMetadata?.datasetLoadResult.previewRows,
    dataSourceMetadata: state.dataSourceMetadata,
    setDataSourceMetadata: state.setDataSourceMetadata,
    isListingTabs,
    isLoadingSheet,
    ...pickerCallbacks,
    onProcessSelectedTab,
    onRequestDataReparse,
  };
}

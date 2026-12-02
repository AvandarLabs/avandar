import type { GoogleSheetTab } from "$/connectors/googleSheets/GoogleDriveClient/GoogleDriveClient.types";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { UnknownRow } from "@/clients/DuckDbClient/DuckDbClient";
import type { GoogleToken } from "@/lib/hooks/useGooglePickerAPI";
import type { GPickerDocumentObject } from "@/lib/types/google-picker";
import type { GoogleSheetsDataSourceMetadata } from "@/views/DataManagerApp/DataImportView/DatasetImportForm/DatasetImportForm.types";
import type { FileParseOptions } from "@/views/DataManagerApp/DataImportView/DatasetImportForm/useSaveDataset/useSaveDataset";

/**
 * The picked file and the account that can read it.
 *
 * Kept together because every later call needs both, and kept at all because
 * the tab is chosen after the pick: the export, and every re-parse after it,
 * happen with no picker in sight.
 */
export type PickedGoogleSheet = {
  documentId: string;
  spreadsheetName: string;
  googleAccountId: string;
  accessToken: string;
};

/** Parameters for downloading and sniffing a single Google Sheet tab. */
export type GoogleSheetTabImportRequest = {
  sheet: PickedGoogleSheet;
  tab: GoogleSheetTab;
  availableTabs: GoogleSheetTab[];
  newDatasetId: Dataset.Id;
  datasetIdToDrop?: Dataset.Id;
};

/**
 * Export, parse, reparse and preview state for the Google Sheets import view.
 *
 * The same shape as `ManualUploadParse`, with the retained source being the
 * picked file plus the chosen tab rather than an uploaded `File`.
 */
export type GoogleSheetLoad = {
  pickedSheet: PickedGoogleSheet | undefined;

  /** Every tab in the picked workbook, known before any cell is downloaded. */
  availableTabs: GoogleSheetTab[] | undefined;

  /** The tab the user has chosen but may not have imported yet. */
  selectedTabId: number | undefined;
  setSelectedTabId: (sheetId: number) => void;

  previewRows: UnknownRow[] | undefined;
  dataSourceMetadata: GoogleSheetsDataSourceMetadata | undefined;
  setDataSourceMetadata: (
    metadata: GoogleSheetsDataSourceMetadata | undefined,
  ) => void;

  /** True while the workbook's tab list is being read. */
  isListingTabs: boolean;

  /** True while the chosen tab is being downloaded and sniffed. */
  isLoadingSheet: boolean;

  onGoogleSheetPicked: (params: {
    document: GPickerDocumentObject;
    googleAccount: GoogleToken;
  }) => void;
  onPickerCancel: () => void;

  /** Imports the tab the user selected. The "Process" button calls this. */
  onProcessSelectedTab: () => void;

  onRequestDataReparse: (parseOptions: FileParseOptions) => Promise<void>;
};

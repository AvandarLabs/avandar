import { MIMEType } from "@avandar/utils";
import { getGoogleSheetTabCsvExport } from "$/connectors/googleSheets/GoogleDriveClient/GoogleDriveClient";
import { uuid } from "$/lib/uuid";
import { LocalDatasetClient } from "@/clients/datasets/LocalDatasetClient/LocalDatasetClient";
import type { GoogleSheetTab } from "$/connectors/googleSheets/GoogleDriveClient/GoogleDriveClient.types";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { UserId } from "$/models/User/User.types";
import type { DuckDbLoadCsvResult } from "@/clients/DuckDbClient/DuckDbClient.types";
import type { GoogleSheetsLoadResult } from "@/views/DataManagerApp/DataImportView/DatasetImportForm/DatasetImportForm.types";
import type { GoogleSheetsParseOptions } from "@/views/DataManagerApp/DataImportView/DatasetImportForm/useSaveDataset/useSaveDataset";
import type { GoogleSheetTabImportRequest } from "@/views/DataManagerApp/DataImportView/GoogleSheetsImportView/useLoadGoogleSheet/useLoadGoogleSheet.types";

/** Wraps a tab's CSV text in the `File` the local import mutation takes. */
function _makeTabCsvFile(
  params: Readonly<{
    csvText: string;
    spreadsheetName: string;
    tabTitle: string;
  }>,
): File {
  return new File(
    [params.csvText],
    `${params.spreadsheetName} - ${params.tabTitle}.csv`,
    { type: MIMEType.TEXT_CSV },
  );
}

/** The tab a re-parse asked for, by gid when it has one and by title if not. */
export function resolveGoogleSheetTab(
  params: Readonly<{
    availableTabs: GoogleSheetTab[] | undefined;
    parseOptions: GoogleSheetsParseOptions;
    fallback: GoogleSheetsLoadResult | undefined;
  }>,
): GoogleSheetTab | undefined {
  const { availableTabs, parseOptions, fallback } = params;
  const tabs = availableTabs ?? fallback?.availableTabs ?? [];
  const requested = tabs.find((tab) => {
    return parseOptions.sheetId !== undefined
      ? tab.sheetId === parseOptions.sheetId
      : tab.title === parseOptions.sheetName;
  });
  if (requested) {
    return requested;
  }
  return fallback
    ? { sheetId: fallback.sheetId, title: fallback.sheetName, index: 0 }
    : undefined;
}

/** Downloads one Google Sheet tab as CSV and sniffs it into a load result. */
export async function loadGoogleSheetTab(
  params: Readonly<GoogleSheetTabImportRequest>,
  context: Readonly<{ userId: UserId; workspaceId: Dataset.T["workspaceId"] }>,
): Promise<GoogleSheetsLoadResult> {
  const { sheet, tab, newDatasetId, datasetIdToDrop } = params;
  if (datasetIdToDrop) {
    await LocalDatasetClient.dropLocalDataset({ datasetId: datasetIdToDrop });
  }
  const { csvText } = await getGoogleSheetTabCsvExport({
    fileId: sheet.documentId,
    sheetId: tab.sheetId,
    accessToken: sheet.accessToken,
  });
  const file = _makeTabCsvFile({
    csvText,
    spreadsheetName: sheet.spreadsheetName,
    tabTitle: tab.title,
  });
  const sniff = await LocalDatasetClient.startCsvImport({
    datasetId: newDatasetId,
    userId: context.userId,
    workspaceId: context.workspaceId,
    file,
    parseOptions: {},
  });

  // Synthesized from the sniff phase while background parquet transcoding runs.
  return {
    datasetId: newDatasetId,
    numRows: sniff.previewRows.length,
    id: uuid() as DuckDbLoadCsvResult["id"],
    type: "csv",
    tableName: newDatasetId,
    csvName: file.name,
    columns: sniff.columns,
    csvSniff: sniff.csvSniff,
    errors: { rejectedScans: [], rejectedRows: [] },
    numRejectedRows: 0,
    parquetData: new Blob([], { type: MIMEType.APPLICATION_PARQUET }),
    availableTabs: params.availableTabs,
    sheetId: tab.sheetId,
    sheetName: tab.title,
    spreadsheetName: sheet.spreadsheetName,
    previewRows: sniff.previewRows,
  };
}

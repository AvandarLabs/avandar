import type { GoogleSheetTab } from "$/connectors/googleSheets/GoogleDriveClient/GoogleDriveClient.types";
import type { GoogleSheetsLoadResult } from "@/views/DataManagerApp/DataImportView/DatasetImportForm/DatasetImportForm.types";
import type { GoogleSheetsParseOptions } from "@/views/DataManagerApp/DataImportView/DatasetImportForm/useSaveDataset/useSaveDataset";

/** The tab a re-parse asked for, by gid when it has one and by title if not. */
export function getGoogleSheetTabFromWorkbook(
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

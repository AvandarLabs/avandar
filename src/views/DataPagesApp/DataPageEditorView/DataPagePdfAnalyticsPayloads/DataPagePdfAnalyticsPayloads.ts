import { getBlockCountFromDataPage } from "@/views/DataPagesApp/AvaPage/utils/getBlockCountFromDataPage";
import type { AnalyticsEventPayloads } from "$/analytics/AnalyticsEvents/AnalyticsEvents.types";
import type { DataPage } from "$/models/DataPage/DataPage";

/** Privacy-safe payload builders for data page PDF export analytics. */
export const DataPagePdfAnalyticsPayloads = {
  /**
   * Builds the `data_page.pdf_export_opened` payload recorded when the user
   * opens the export modal.
   */
  fromExportOpened: (
    dataPage: DataPage.T,
  ): AnalyticsEventPayloads["data_page.pdf_export_opened"] => {
    return {
      dataPageId: dataPage.id,
      blockCount: getBlockCountFromDataPage(dataPage),
    };
  },

  /**
   * Builds the `data_page.pdf_exported` payload for an export that finished,
   * recording how long it took and which of the two export paths produced it.
   */
  fromExported: (
    options: Readonly<{
      dataPage: DataPage.T;
      durationMs: number;
      mode: AnalyticsEventPayloads["data_page.pdf_exported"]["mode"];
    }>,
  ): AnalyticsEventPayloads["data_page.pdf_exported"] => {
    return {
      dataPageId: options.dataPage.id,
      blockCount: getBlockCountFromDataPage(options.dataPage),
      durationMs: Math.round(options.durationMs),
      mode: options.mode,
    };
  },
};

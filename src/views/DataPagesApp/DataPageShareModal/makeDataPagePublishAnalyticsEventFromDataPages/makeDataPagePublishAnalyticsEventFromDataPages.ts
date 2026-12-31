import type { ClientAnalyticsEvent } from "$/analytics/AnalyticsEvents/AnalyticsEvents.types";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { AvaPageGenericData } from "@/views/DataPagesApp/AvaPage/AvaPage.types";

type DataPagePublishAnalyticsEvent = Extract<
  ClientAnalyticsEvent,
  {
    event: "data_page.published" | "data_page.share_settings_updated";
  }
>;

function _getSlugAction(options: {
  previousSlug: string | undefined;
  updatedSlug: string | undefined;
}): "set" | "clear" | "unchanged" {
  return options.previousSlug === options.updatedSlug
    ? "unchanged"
    : options.updatedSlug === undefined
      ? "clear"
      : "set";
}

/** Classifies analytics for a successful data page publishing mutation. */
export function makeDataPagePublishAnalyticsEventFromDataPages(
  options: Readonly<{
    previousDataPage: DataPage.T;
    updatedDataPage: DataPage.T;
  }>,
): DataPagePublishAnalyticsEvent {
  const { previousDataPage, updatedDataPage } = options;
  // `isPublic` is a generated column that is false for a workspace-published
  // data page, so branching on it would report every internal republish as a
  // first publish. The question this branch asks is "was it published at all".
  return previousDataPage.visibility !== "draft"
    ? {
        event: "data_page.share_settings_updated",
        payload: {
          dataPageId: updatedDataPage.id,
          slugAction: _getSlugAction({
            previousSlug: previousDataPage.slug,
            updatedSlug: updatedDataPage.slug,
          }),
          visibility: updatedDataPage.visibility,
        },
      }
    : (() => {
        // Data page config is generated as JSON, while the editor guarantees
        // the Ava Page shape before the publishing modal can be opened.
        const config = updatedDataPage.config as AvaPageGenericData;
        return {
          event: "data_page.published",
          payload: {
            dataPageId: updatedDataPage.id,
            blockCount: config.content.length,
            hasVanitySlug: Boolean(updatedDataPage.slug),
            visibility: updatedDataPage.visibility,
          },
        };
      })();
}

import { propEq } from "@avandar/utils";
import { useLingui } from "@lingui/react/macro";
import { useRouter } from "@tanstack/react-router";
import { DataPageClient } from "@/clients/dataPages/DataPageClient/DataPageClient";
import { PublishBlockedError } from "@/clients/dataPages/DataPageClient/PublishBlockedError";
import { PublishPreviewStaleError } from "@/clients/dataPages/DataPageClient/PublishPreviewStaleError";
import { PublishSettingsConflictError } from "@/clients/dataPages/PublishSettingsClient/PublishSettingsConflictError";
import { NuxEvents } from "@/components/Nux/NuxEvents/NuxEvents";
import { AnalyticsClient } from "@/lib/analytics/AnalyticsClient";
import { isShareableDataPageLimitError } from "@/utils/isShareableDataPageLimitError/isShareableDataPageLimitError";
import { notifyError, notifySuccess } from "@/utils/notifications/notify";
import { makeDataPagePublishAnalyticsEventFromDataPages } from "@/views/DataPagesApp/DataPageShareModal/makeDataPagePublishAnalyticsEventFromDataPages/makeDataPagePublishAnalyticsEventFromDataPages";
import { mapPublishErrorMessage } from "@/views/DataPagesApp/DataPageShareModal/mapPublishErrorMessage";
import { publishBlockerMessages } from "@/views/DataPagesApp/DataPageShareModal/PublishPlanMessages/publishPlanMessageHelpers";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { PublishDataPageParams } from "@/clients/dataPages/DataPageClient/DataPageClient.types";

function usePublishErrorMessage(
  visibility: DataPage.Visibility,
): (error: Error) => string {
  const { t, i18n } = useLingui();
  return (error: Error): string => {
    if (error instanceof PublishSettingsConflictError) {
      return t`Someone else changed what this dashboard publishes, or your access changed. Close this window, open it again, and check the choices.`;
    }
    if (error instanceof PublishPreviewStaleError) {
      return t`This dashboard changed after you opened this window. Close this window, open it again, and review what will be published.`;
    }
    const assurance =
      visibility === "draft"
        ? undefined
        : t`Please try again. The published dashboard has not changed, so your new choices don't apply to it yet.`;
    if (error instanceof PublishBlockedError) {
      const guidance = error.blockers
        .flatMap((blocker) => {
          return publishBlockerMessages(blocker, i18n);
        })
        .join(" ");
      const hasMapBlocker = error.blockers.some(
        propEq("kind", "map_shows_held_back_data"),
      );
      return hasMapBlocker && assurance ? `${guidance} ${assurance}` : guidance;
    }
    const mapMessage = mapPublishErrorMessage(error, i18n);
    if (mapMessage !== undefined) {
      return assurance ? `${mapMessage} ${assurance}` : mapMessage;
    }
    return (
      assurance ?? t`Please try again. Your dashboard has not been published.`
    );
  };
}

function _recordDataPagePublished({
  previousDataPage,
  updatedDataPage,
}: {
  previousDataPage: DataPage.T;
  updatedDataPage: DataPage.T;
}): void {
  void AnalyticsClient.logEvent({
    ...makeDataPagePublishAnalyticsEventFromDataPages({
      previousDataPage,
      updatedDataPage,
    }),
    workspaceId: updatedDataPage.workspaceId,
    app: "data_pages",
  });
  if (previousDataPage.visibility === "draft") {
    NuxEvents.emit("data_page.published", {
      dataPageId: updatedDataPage.id,
    });
  }
}

function _invalidateDataPageEditorRoute(
  router: ReturnType<typeof useRouter> | undefined,
): void {
  void router?.invalidate({
    filter: (match) => {
      return (
        match.routeId === "/_auth/$workspaceSlug/dashboards/edit/$dataPageId"
      );
    },
  });
}

type HandlePublishErrorOptions = {
  error: Error;
  router: ReturnType<typeof useRouter> | undefined;
  onShareableLimitReached: () => void;
  getPublishErrorMessage: (error: Error) => string;
  title: string;
};

function _reportPublishError({
  error,
  router,
  onShareableLimitReached,
  getPublishErrorMessage,
  title,
}: Readonly<HandlePublishErrorOptions>): void {
  if (error instanceof PublishPreviewStaleError) {
    _invalidateDataPageEditorRoute(router);
  }
  console.error(error);
  if (isShareableDataPageLimitError(error)) {
    onShareableLimitReached();
    return;
  }
  notifyError({
    title,
    message: getPublishErrorMessage(error),
  });
}

/**
 * The publish mutation plus everything the user hears about it: the toast, the
 * analytics event, and the two ways a publish can be refused.
 *
 * The caller owns the data page state, so a success is reported through
 * `onPublished` rather than written here.
 */
export function usePublishDataPageMutation(
  options: Readonly<{
    currentDataPage: DataPage.T;
    onPublished: (
      updatedDataPage: DataPage.T,
      params: PublishDataPageParams,
    ) => void;
    /**
     * Called when the database, not the UI gate, is what refused the publish.
     * The caller owns the upgrade modal, so the hook reports the refusal
     * rather than rendering anything itself.
     */
    onShareableLimitReached: () => void;
  }>,
): ReturnType<typeof DataPageClient.usePublishDataPage> {
  const { t } = useLingui();
  const router = useRouter({ warn: false });
  const { currentDataPage, onPublished, onShareableLimitReached } = options;
  const getPublishErrorMessage = usePublishErrorMessage(
    currentDataPage.visibility,
  );
  return DataPageClient.usePublishDataPage({
    onSuccess: (updatedDataPage, params) => {
      _invalidateDataPageEditorRoute(router);
      notifySuccess(
        currentDataPage.visibility === "draft"
          ? t`Dashboard published!`
          : t`Dashboard share settings updated.`,
      );
      _recordDataPagePublished({
        previousDataPage: currentDataPage,
        updatedDataPage,
      });
      onPublished(updatedDataPage, params);
    },
    onError: (error: Error) => {
      _reportPublishError({
        error,
        router,
        onShareableLimitReached,
        getPublishErrorMessage,
        title: t`Could not publish dashboard`,
      });
    },
  });
}

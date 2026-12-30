import { useLingui } from "@lingui/react/macro";
import { useRouter } from "@tanstack/react-router";
import { DataPageClient } from "@/clients/dataPages/DataPageClient/DataPageClient";
import { AnalyticsClient } from "@/lib/analytics/AnalyticsClient";
import { notifyError, notifySuccess } from "@/utils/notifications/notify";
import type { DataPage } from "$/models/DataPage/DataPage";

/**
 * The unpublish mutation plus its toast and analytics event.
 *
 * The caller owns the data page state, so a success is reported through
 * `onUnpublished` rather than written here.
 *
 * TODO(jpsyx): AVA-314. This hook exists mostly to hold a `useLingui` call so
 * the toast text can be translated. Once `useMutation` takes `successText`,
 * `errorText` and an analytics payload, the calling component can pass
 * translated strings directly and this wrapper goes away.
 */
export function useUnpublishDataPageMutation(
  options: Readonly<{
    currentDataPage: DataPage.T;
    onUnpublished: (updatedDataPage: DataPage.T) => void;
  }>,
): ReturnType<typeof DataPageClient.useUnpublishDataPage> {
  const { t } = useLingui();
  const router = useRouter({ warn: false });
  const { currentDataPage, onUnpublished } = options;

  return DataPageClient.useUnpublishDataPage({
    onSuccess: (updatedDataPage) => {
      void router?.invalidate({
        filter: (match) => {
          return (
            match.routeId ===
            "/_auth/$workspaceSlug/dashboards/edit/$dataPageId"
          );
        },
      });
      notifySuccess(t`Dashboard unpublished.`);
      void AnalyticsClient.logEvent({
        event: "data_page.unpublished",
        payload: {
          dataPageId: updatedDataPage.id,
          priorVisibility: currentDataPage.visibility,
        },
        workspaceId: updatedDataPage.workspaceId,
        app: "data_pages",
      });
      onUnpublished(updatedDataPage);
    },
    onError: (error: Error) => {
      console.error(error);
      notifyError({
        title: t`Could not unpublish dashboard`,
        message: t`Please try again. Your dashboard is still published.`,
      });
    },
  });
}

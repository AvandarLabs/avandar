import { propEq } from "@avandar/utils";
import { useLingui } from "@lingui/react/macro";
import { useRouter } from "@tanstack/react-router";
import { DashboardClient } from "@/clients/dashboards/DashboardClient/DashboardClient";
import { INCOMPLETE_LOCATION_SOURCES_MESSAGE } from "@/clients/dashboards/DashboardClient/incompleteLocationSourcesMessage";
import { PublishBlockedError } from "@/clients/dashboards/DashboardClient/PublishBlockedError";
import { PublishPreviewStaleError } from "@/clients/dashboards/DashboardClient/PublishPreviewStaleError";
import { PublishSettingsConflictError } from "@/clients/dashboards/PublishSettingsClient/PublishSettingsConflictError";
import { IncompleteLocationSourcesError } from "@/clients/qetl/QueryMediator/datasetLocations/assertCompleteLocationSources/assertCompleteLocationSources";
import { NuxEvents } from "@/components/Nux/NuxEvents/NuxEvents";
import { AnalyticsClient } from "@/lib/analytics/AnalyticsClient";
import { isShareableDashboardLimitError } from "@/utils/isShareableDashboardLimitError/isShareableDashboardLimitError";
import { notifyError, notifySuccess } from "@/utils/notifications/notify";
import { makeDashboardPublishAnalyticsEventFromDashboards } from "@/views/DashboardApp/DashboardShareModal/makeDashboardPublishAnalyticsEventFromDashboards/makeDashboardPublishAnalyticsEventFromDashboards";
import { mapPublishErrorMessage } from "@/views/DashboardApp/DashboardShareModal/mapPublishErrorMessage";
import { publishBlockerMessages } from "@/views/DashboardApp/DashboardShareModal/PublishPlanMessages/publishPlanMessageHelpers";
import type { Dashboard } from "$/models/Dashboard/Dashboard";
import type { PublishDashboardParams } from "@/clients/dashboards/DashboardClient/DashboardClient.types";

function usePublishErrorMessage(
  visibility: Dashboard.Visibility,
): (error: Error) => string {
  const { t, i18n } = useLingui();
  return (error: Error): string => {
    if (error instanceof PublishSettingsConflictError) {
      return t`Someone else changed what this dashboard publishes, or your access changed. Close this window, open it again, and check the choices.`;
    }
    if (error instanceof PublishPreviewStaleError) {
      return t`This dashboard changed after you opened this window. Close this window, open it again, and review what will be published.`;
    }
    if (error instanceof IncompleteLocationSourcesError) {
      return i18n._(INCOMPLETE_LOCATION_SOURCES_MESSAGE);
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

function _recordDashboardPublished({
  previousDashboard,
  updatedDashboard,
}: {
  previousDashboard: Dashboard.T;
  updatedDashboard: Dashboard.T;
}): void {
  void AnalyticsClient.logEvent({
    ...makeDashboardPublishAnalyticsEventFromDashboards({
      previousDashboard,
      updatedDashboard,
    }),
    workspaceId: updatedDashboard.workspaceId,
    app: "dashboards",
  });
  if (previousDashboard.visibility === "draft") {
    NuxEvents.emit("dashboard.published", {
      dashboardId: updatedDashboard.id,
    });
  }
}

function _invalidateDashboardEditorRoute(
  router: ReturnType<typeof useRouter> | undefined,
): void {
  void router?.invalidate({
    filter: (match) => {
      return (
        match.routeId === "/_auth/$workspaceSlug/dashboards/edit/$dashboardId"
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
    _invalidateDashboardEditorRoute(router);
  }
  console.error(error);
  if (isShareableDashboardLimitError(error)) {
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
 * The caller owns the dashboard state, so a success is reported through
 * `onPublished` rather than written here.
 */
export function usePublishDashboardMutation(
  options: Readonly<{
    currentDashboard: Dashboard.T;
    onPublished: (
      updatedDashboard: Dashboard.T,
      params: PublishDashboardParams,
    ) => void;
    /**
     * Called when the database, not the UI gate, is what refused the publish.
     * The caller owns the upgrade modal, so the hook reports the refusal
     * rather than rendering anything itself.
     */
    onShareableLimitReached: () => void;
  }>,
): ReturnType<typeof DashboardClient.usePublishDashboard> {
  const { t } = useLingui();
  const router = useRouter({ warn: false });
  const { currentDashboard, onPublished, onShareableLimitReached } = options;
  const getPublishErrorMessage = usePublishErrorMessage(
    currentDashboard.visibility,
  );
  return DashboardClient.usePublishDashboard({
    onSuccess: (updatedDashboard, params) => {
      _invalidateDashboardEditorRoute(router);
      notifySuccess(
        currentDashboard.visibility === "draft"
          ? t`Dashboard published!`
          : t`Dashboard share settings updated.`,
      );
      _recordDashboardPublished({
        previousDashboard: currentDashboard,
        updatedDashboard,
      });
      onPublished(updatedDashboard, params);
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

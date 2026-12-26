import { useLingui } from "@lingui/react/macro";
import { DashboardClient } from "@/clients/dashboards/DashboardClient/DashboardClient";
import { PublishBlockedError } from "@/clients/dashboards/DashboardClient/PublishBlockedError";
import { PublishSettingsConflictError } from "@/clients/dashboards/PublishSettingsClient/PublishSettingsConflictError";
import { MapSnapshotPublishError } from "@/clients/maps/MapSnapshot/MapSnapshotPublishError";
import { NuxEvents } from "@/components/Nux/NuxEvents/NuxEvents";
import { AnalyticsClient } from "@/lib/analytics/AnalyticsClient";
import { isShareableDashboardLimitError } from "@/utils/isShareableDashboardLimitError/isShareableDashboardLimitError";
import { notifyError, notifySuccess } from "@/utils/notifications/notify";
import { makeDashboardPublishAnalyticsEventFromDashboards } from "@/views/DashboardApp/DashboardShareModal/makeDashboardPublishAnalyticsEventFromDashboards/makeDashboardPublishAnalyticsEventFromDashboards";
import { getPublishBlockerMessages } from "@/views/DashboardApp/DashboardShareModal/PublishPlanMessages/publishPlanMessageHelpers";
import type { Dashboard } from "$/models/Dashboard/Dashboard";

function usePublishErrorMessage(
  visibility: Dashboard.Visibility,
): (error: Error) => string {
  const { t, i18n } = useLingui();
  return (error: Error): string => {
    if (error instanceof PublishSettingsConflictError) {
      return t`Someone else changed what this dashboard publishes, or your access changed. Close this window, open it again, and check the choices.`;
    }
    if (error instanceof PublishBlockedError) {
      return error.blockers.flatMap((blocker) => {
        return getPublishBlockerMessages(blocker, i18n);
      }).join(" ");
    }
    if (!(error instanceof MapSnapshotPublishError)) {
      return visibility === "draft"
        ? t`Please try again. Your dashboard has not been published.`
        : t`Please try again. The published dashboard has not changed, so your new choices don't apply to it yet.`;
    }
    const { mapName } = error;
    const layerNames = error.layerNames.join(", ");
    switch (error.reason) {
      case "filtersNoLongerApply":
        return t`The map "${mapName}" has filters that no longer match its data. Open the map and fix them before publishing.`;
      case "cannotEditMap":
        return t`Only someone who can edit the map "${mapName}" can publish it. Ask an editor of the map to publish this dashboard.`;
      case "colorsByPrivateColumn":
        return t`The map "${mapName}" is colored by a column that is never published, such as an exact location or a place's ID. Before publishing, open the map and choose another color column for: ${layerNames}.`;
      case "sizesAndColorsByHiddenColumn":
        return t`The map "${mapName}" uses the same column for symbol size and color, but the popup leaves that column out, so publishing would reveal its values. Before publishing, open the map and use different columns for size and color, or include the column in the popup if its values can be public. Layers to change: ${layerNames}.`;
    }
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
    onPublished: (updatedDashboard: Dashboard.T) => void;
    /**
     * Called when the database, not the UI gate, is what refused the publish.
     * The caller owns the upgrade modal, so the hook reports the refusal
     * rather than rendering anything itself.
     */
    onShareableLimitReached: () => void;
  }>,
): ReturnType<typeof DashboardClient.usePublishDashboard> {
  const { t } = useLingui();
  const { currentDashboard, onPublished, onShareableLimitReached } = options;
  const getPublishErrorMessage = usePublishErrorMessage(currentDashboard.visibility);

  return DashboardClient.usePublishDashboard({
    onSuccess: (updatedDashboard) => {
      notifySuccess(
        currentDashboard.visibility === "draft"
          ? t`Dashboard published!`
          : t`Dashboard share settings updated.`,
      );
      _recordDashboardPublished({
        previousDashboard: currentDashboard,
        updatedDashboard,
      });
      onPublished(updatedDashboard);
    },
    onError: (error: Error) => {
      console.error(error);
      // The UI gate in `DashboardShareModal` is deliberately optimistic while
      // its permission query is in flight, and the answer it caches counts the
      // whole workspace while the exemption is per dashboard, so a publish
      // elsewhere in the workspace can leave the gate stale. In that window the
      // database trigger is the only thing that stops the publish, and the
      // generic toast would tell the user to "try again" at something that can
      // never succeed on this plan.
      //
      // The upgrade modal rather than a toast, because it is the SAME surface
      // the gate offers when it does manage to answer in time. The two paths
      // are the same refusal found at different moments, and answering them
      // differently would make an upgrade reachable or not depending on how
      // fast a query returned. The modal also names the plan and its limit,
      // which a toast cannot do without restating that copy a third time.
      if (isShareableDashboardLimitError(error)) {
        onShareableLimitReached();
        return;
      }
      notifyError({
        title: t`Could not publish dashboard`,
        message: getPublishErrorMessage(error),
      });
    },
  });
}

import { matchLiteral } from "@avandar/utils";
import { msg } from "@lingui/core/macro";
import { MapPublishDependenciesError } from "@/clients/dashboards/DashboardClient/MapPublishDependenciesError";
import { MapPublishInputError } from "@/clients/maps/MapSnapshot/MapPublishInputError";
import { MapSnapshotPublishError } from "@/clients/maps/MapSnapshot/MapSnapshotPublishError";
import type { I18n } from "@lingui/core";

/** Fallback message when map inputs cannot be prepared for publishing. */
export const MAP_PUBLISH_INPUTS_UNAVAILABLE = msg`A map could not be prepared for publishing. Open it in Maps to check its layers.`;

function _snapshotPublishErrorMessage(
  options: Readonly<{ error: MapSnapshotPublishError; i18n: I18n }>,
): string {
  const { error, i18n } = options;
  const { mapName } = error;
  const layerNames = error.layerNames.join(", ");
  return matchLiteral(error.reason, {
    filtersNoLongerApply: () => {
      return i18n._(
        msg`The map "${mapName}" has filters that no longer match its data. Open the map and fix them before publishing.`,
      );
    },
    cannotEditMap: () => {
      return i18n._(
        msg`Only someone who can edit the map "${mapName}" can publish it. Ask an editor of the map to publish this dashboard.`,
      );
    },
    colorsByPrivateColumn: () => {
      return i18n._(
        msg`The map "${mapName}" is colored by a column that is never published, such as an exact location or a place's ID. Before publishing, open the map and choose another color column for: ${layerNames}.`,
      );
    },
    sizesAndColorsByHiddenColumn: () => {
      return i18n._(
        msg`The map "${mapName}" uses the same column for symbol size and color, but the popup leaves that column out, so publishing would reveal its values. Before publishing, open the map and use different columns for size and color, or include the column in the popup if its values can be public. Layers to change: ${layerNames}.`,
      );
    },
  });
}

/** Translates known map publish errors for preview and notifications. */
export function mapPublishErrorMessage(
  error: unknown,
  i18n: I18n,
): string | undefined {
  if (error instanceof MapPublishInputError) {
    const { mapName } = error;
    return mapName === undefined
      ? i18n._(MAP_PUBLISH_INPUTS_UNAVAILABLE)
      : i18n._(
          msg`We couldn't load what the map "${mapName}" needs to publish. Open it in Maps to check its layers.`,
        );
  }
  if (error instanceof MapPublishDependenciesError) {
    const { mapName } = error;
    const layerNames = error.layerNames.join(", ");
    return i18n._(
      msg`The map "${mapName}" can't be published because we can't check which data it uses. Open the map, then choose different data for these layers or remove them, even if they are hidden: ${layerNames}.`,
    );
  }
  if (!(error instanceof MapSnapshotPublishError)) {
    return undefined;
  }
  return _snapshotPublishErrorMessage({ error, i18n });
}

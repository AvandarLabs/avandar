import { useLingui } from "@lingui/react/macro";
import type { GeocodeChainsRefusal } from "$/utils/geocoding/getRefusalFromGeocodeChains/getRefusalFromGeocodeChains";
import type { RunStartFailure } from "@/views/DataManagerApp/FindLocationsModal/RunStep/useStartLocationsRun";

/** The failures whose words depend on nothing but their kind. */
type PlainFailureKind = Exclude<
  RunStartFailure["kind"],
  GeocodeChainsRefusal | "allowance_exceeded" | "unknown"
>;

/**
 * What to say for each failure that always reads the same, for
 * `RunFailureCallout`. In every one of them no run is going on because of
 * this press.
 *
 * @param startLabel The text of the button that starts the run, to name it.
 */
export function useRunFailureMessages(
  startLabel: string,
): Record<PlainFailureKind, { title: string; message: string }> {
  const { t } = useLingui();
  return {
    dataset_editor_required: {
      title: t`You can no longer edit this dataset`,
      message: t`Only someone who can edit it can find its locations. Ask a workspace admin for edit access, then start again.`,
    },
    no_binding: {
      title: t`The address settings are missing`,
      message: t`They were removed after you agreed. Go back, check your choices, and agree again.`,
    },
    already_running: {
      title: t`Already finding locations`,
      message: t`Another run is finding locations for this dataset. When it finishes, open this window again to find any that are still missing.`,
    },
    geocoding_settings_changed: {
      title: t`The address settings changed`,
      message: t`The settings or the address columns changed after you agreed. Go back, check your choices, and agree again.`,
    },
    geocoding_reconciliation_required: {
      title: t`An earlier run is still being checked`,
      message: t`We are still confirming what an earlier run for this dataset sent, so a new one cannot start yet. Try again later, and contact support if this keeps happening.`,
    },
    session_refreshed: {
      title: t`The run did not start`,
      message: t`Your session was renewed at that moment, and no lookups were used. Select ${startLabel} again.`,
    },
    not_set_up: {
      title: t`Finding locations is not set up on this server`,
      message: t`The run was cancelled. Ask the person who runs this server to set it up, then start again.`,
    },
    column_removed: {
      title: t`The dataset changed`,
      message: t`One of the address columns is no longer in this dataset. Go back and choose the columns again.`,
    },
    columns_unread: {
      title: t`The run did not start`,
      message: t`We could not check that the address columns are still in this dataset. Check your internet connection, then select ${startLabel} again.`,
    },
  };
}

import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { CatalogReads } from "@/clients/qetl/QueryMediator/CatalogReads/CatalogReads";
import { useIsOnline } from "@/lib/hooks/browser/useIsOnline/useIsOnline";
import { isLocationAccessRefusal } from "@/lib/datasetLocations/isLocationAccessRefusal/isLocationAccessRefusal";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { QueryState } from "@tanstack/react-query";

/** What to show of a dataset's locations while its settings are not known. */
type StatusWithoutSettings = "hidden" | "loading" | "unavailable";

/** A failed read of the settings, and whether the person was told of it. */
type SettingsFailure = Readonly<{
  /** Tells one failure from the next. */
  failureCount: number;
  isShown: boolean;
}>;

/** What became of the last read of the settings, if it was answered. */
function _getOutcome(
  state: QueryState | undefined,
): "answered" | "failed" | undefined {
  if (state === undefined || state.status === "pending") {
    return undefined;
  }
  // A refusal is an answer: the person may not read the dataset.
  return state.status === "error" && !isLocationAccessRefusal(state.error)
    ? "failed"
    : "answered";
}

/**
 * Decides what `useDatasetLocationsData` reports while it has no settings.
 *
 * Most datasets were never set up, and offline nothing can tell which. So a
 * read that fails offline is not mentioned, unless this page already showed
 * the dataset's locations or an earlier failure. That is decided once for each
 * failure, because the connection can be back before the settings are read
 * again. Once a failure was shown, reading again shows too.
 */
export function useStatusWithoutSettings(
  options: Readonly<{ datasetId: Dataset.Id; hasSettings: boolean }>,
): StatusWithoutSettings {
  const { datasetId, hasSettings } = options;
  const { queryKey } = CatalogReads.getGeocodingBindingQuery(datasetId);
  const state = useQueryClient().getQueryState(queryKey);
  const isOnline = useIsOnline();
  const [hadSettings, setHadSettings] = useState(hasSettings);
  const [lastFailure, setLastFailure] = useState<SettingsFailure>();
  const outcome = _getOutcome(state);
  const failureCount = state?.errorUpdateCount ?? 0;
  const isNewFailure =
    outcome === "failed" && lastFailure?.failureCount !== failureCount;
  const failure = isNewFailure
    ? {
        failureCount,
        isShown: isOnline || hadSettings || lastFailure?.isShown === true,
      }
    : lastFailure;
  if (hasSettings && !hadSettings) {
    setHadSettings(true);
  }
  if (isNewFailure) {
    setLastFailure(failure);
  }
  if (outcome === "answered" && lastFailure !== undefined) {
    setLastFailure(undefined);
  }
  // Losing access clears the failed read without starting another one.
  const isCleared = outcome === undefined && state?.fetchStatus === "idle";
  if (outcome === "answered" || isCleared || failure?.isShown !== true) {
    return "hidden";
  }
  // A read that waits for a connection may not answer for long.
  return state?.fetchStatus === "fetching" ? "loading" : "unavailable";
}

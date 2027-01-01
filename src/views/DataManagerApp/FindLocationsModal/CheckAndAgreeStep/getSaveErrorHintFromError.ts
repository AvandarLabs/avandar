import type { DatasetGeocodingBinding } from "$/models/datasets/DatasetGeocodingBinding/DatasetGeocodingBinding";

const SAVE_ERROR_HINTS = {
  column_not_in_dataset: true,
  data_sources_editor_required: true,
  dataset_editor_required: true,
  dataset_source_unsupported: true,
  geocoding_settings_invalid: true,
} satisfies Record<DatasetGeocodingBinding.SaveErrorHint, true>;

/**
 * Gets why the server refused to save address settings from what the save
 * threw, so a page can explain it. Undefined for anything else, such as a
 * dropped connection, after which the settings may still have been saved.
 */
export function getSaveErrorHintFromError(
  error: unknown,
): DatasetGeocodingBinding.SaveErrorHint | undefined {
  if (typeof error !== "object" || error === null || !("hint" in error)) {
    return undefined;
  }
  const { hint } = error;
  return (
    Object.keys(SAVE_ERROR_HINTS) as DatasetGeocodingBinding.SaveErrorHint[]
  ).find((knownHint) => {
    return knownHint === hint;
  });
}

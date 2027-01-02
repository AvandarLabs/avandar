import { prop } from "@avandar/utils";
import { preselectAddressColumns } from "@/views/DataManagerApp/FindLocationsModal/addressColumnChoices/addressColumnChoiceHelpers";
import { languageFromLocale } from "@/views/DataManagerApp/FindLocationsModal/languageOptions/languageOptionHelpers";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type {
  AddressSettingsDraft,
  SavedAddressSettings,
} from "@/views/DataManagerApp/FindLocationsModal/findLocations.types";

/**
 * The draft the flow opens with. Saved settings come back as saved, minus
 * any address column the dataset no longer has. With nothing saved, the
 * address-like columns are preselected by name, no country is chosen, and
 * the language follows the app's language.
 *
 * @param options.saved The saved settings, or `undefined` when none are
 *   saved. Do not pass `undefined` while they are still loading: wait for
 *   them, or the draft replaces choices the person already made.
 */
export function makeInitialDraftFromChoicesAndSettings(options: {
  choices: readonly DatasetColumn.T[];
  saved: SavedAddressSettings | undefined;
  uiLocale: string;
}): AddressSettingsDraft {
  const { choices, saved } = options;
  if (saved === undefined) {
    return {
      addressColumnIds: preselectAddressColumns(choices).map(prop("id")),
      countryCode: undefined,
      language: languageFromLocale(options.uiLocale),
    };
  }
  const choiceIds = new Set<string>(choices.map(prop("id")));
  return {
    addressColumnIds: saved.addressColumnIds.filter((columnId) => {
      return choiceIds.has(columnId);
    }),
    countryCode: saved.countryCode,
    language: saved.language,
  };
}

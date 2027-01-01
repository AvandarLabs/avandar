import type {
  AddressSettingsDraft,
  SavedAddressSettings,
} from "@/views/DataManagerApp/FindLocationsModal/findLocations.types";

/**
 * True when saving `draft` discards the dataset's found locations, including
 * the ones placed by hand: the address columns, their order, or the country
 * differ from the saved ones. A new language keeps them, because the
 * addresses still name the same places.
 *
 * Use it to warn before agreeing, and to count and collect every address
 * instead of only the ones not located yet.
 *
 * @param options.saved The saved settings, or undefined after a read
 *   confirms there are none.
 */
export function isChangingAddressSettings(
  options: Readonly<{
    draft: AddressSettingsDraft;
    saved:
      | Readonly<Pick<SavedAddressSettings, "addressColumnIds" | "countryCode">>
      | undefined;
  }>,
): boolean {
  const { draft, saved } = options;
  if (saved === undefined) {
    return false;
  }
  const isSameColumns =
    draft.addressColumnIds.length === saved.addressColumnIds.length &&
    draft.addressColumnIds.every((columnId, index) => {
      return saved.addressColumnIds[index] === columnId;
    });
  return !isSameColumns || draft.countryCode !== saved.countryCode;
}

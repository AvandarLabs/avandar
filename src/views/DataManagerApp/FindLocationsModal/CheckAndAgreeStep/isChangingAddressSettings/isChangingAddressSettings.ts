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
 * @param options.saved The saved settings, or `null` when none are saved.
 *   Settings that are still loading are not `null`: wait for them.
 */
export function isChangingAddressSettings(
  options: Readonly<{
    draft: AddressSettingsDraft;
    saved: Readonly<
      Pick<SavedAddressSettings, "addressColumnIds" | "countryCode">
    > | null;
  }>,
): boolean {
  const { draft, saved } = options;
  if (saved === null) {
    return false;
  }
  const isSameColumns =
    draft.addressColumnIds.length === saved.addressColumnIds.length &&
    draft.addressColumnIds.every((columnId, index) => {
      return saved.addressColumnIds[index] === columnId;
    });
  return !isSameColumns || draft.countryCode !== saved.countryCode;
}

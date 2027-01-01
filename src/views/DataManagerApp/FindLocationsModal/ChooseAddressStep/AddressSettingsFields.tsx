import { CountryAndLanguageFields } from "@/views/DataManagerApp/FindLocationsModal/ChooseAddressStep/CountryAndLanguageFields";
import { OrderedColumnPicker } from "@/views/DataManagerApp/FindLocationsModal/ChooseAddressStep/OrderedColumnPicker/OrderedColumnPicker";
import { useFindLocationsContext } from "@/views/DataManagerApp/FindLocationsModal/FindLocationsFlow/FindLocationsContext";
import type { AddressSettingsDraft } from "@/views/DataManagerApp/FindLocationsModal/findLocations.types";

type Props = Readonly<{
  draft: AddressSettingsDraft;
  onDraftChange: (draft: AddressSettingsDraft) => void;
}>;

/** The address columns, most specific first, and where and how to match. */
export function AddressSettingsFields({
  draft,
  onDraftChange,
}: Props): JSX.Element {
  const { choices } = useFindLocationsContext();
  return (
    <>
      <OrderedColumnPicker
        choices={choices}
        selectedColumnIds={draft.addressColumnIds}
        onChange={(addressColumnIds) => {
          onDraftChange({ ...draft, addressColumnIds });
        }}
      />
      <CountryAndLanguageFields
        countryCode={draft.countryCode}
        language={draft.language}
        onCountryChange={(countryCode) => {
          onDraftChange({ ...draft, countryCode });
        }}
        onLanguageChange={(language) => {
          onDraftChange({ ...draft, language });
        }}
      />
    </>
  );
}
